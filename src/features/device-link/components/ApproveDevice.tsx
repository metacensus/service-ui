import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError, DeviceLink_State, type DeviceLink } from "@metacensus/library-api";
import { Button, Field, Input, Label, Notice, StatusLine } from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { signsProps } from "@/components/shared/SignedWrite";
import { useCanSign } from "@/hooks/useCanSign";
import { useSelf } from "@/hooks/useGetUserId";
import { apiClient, rateLimitMessage } from "@/lib/apiClient";
import { formatDateTime } from "@/lib/date";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import { deviceLinkQuery, lookupQuery } from "../data/deviceLink";
import { CODE_LENGTH, codeFromHash, formatCode, normaliseCode } from "../model/code";
import { approveDevice } from "../model/flow";

const CodeSchema = z.object({
  code: z.string().refine((text) => normaliseCode(text).length === CODE_LENGTH, { error: "The code is 8 letters" }),
});

/** What a failed step says: a passkey's own reason, the rate limit, a code no link holds, or that the account could not take the key. */
export function approveError(error: unknown): string {
  if (error instanceof PasskeyError) return passkeyReasons[error.reason];
  const limited = rateLimitMessage(error, "look up a device");
  if (limited) return limited;
  if (error instanceof ApiError && error.status === 404) return "No device is waiting under that code. It may have expired.";
  if (error instanceof ApiError && error.status === 409) return "Another device already claimed that code.";
  return "We couldn't add that device. Try again.";
}

/** "Approve a device": a device holding a key claims a new device's link, then signs its key into the account. */
export default function ApproveDevice() {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const canSign = useCanSign();
  const { data: self } = useSelf();
  const [code, setCode] = useState(codeFromHash(hash));
  const [claimed, setClaimed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<string>();
  const form = useForm<z.infer<typeof CodeSchema>>({
    resolver: zodResolver(CodeSchema),
    defaultValues: { code: formatCode(code) },
  });

  const lookup = useQuery({ ...lookupQuery(code), enabled: code.length === CODE_LENGTH && !done }, queryClient);
  const found = lookup.data;
  const mine = claimed || (!!self && found?.claim?.userId === self.id);
  const poll = useQuery({ ...deviceLinkQuery(found?.id ?? ""), enabled: !!found && mine && !done }, queryClient);
  const link: DeviceLink | undefined = poll.data ?? found;

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setFailed(undefined);
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setFailed(approveError(error));
    } finally {
      setBusy(false);
    }
  };

  const claim = () => run(async () => {
    if (!found) return;
    await apiClient.unsigned.createDeviceLinkClaim({ deviceLinkId: found.id });
    setClaimed(true);
  });

  const approve = () => run(async () => {
    if (!link) return;
    await approveDevice(link);
    setDone(true);
  });

  const unread = lookup.error ? approveError(lookup.error) : undefined;
  const proven = link?.state === DeviceLink_State.Proven || link?.state === DeviceLink_State.Approved;

  return (
    <main className="mx-auto w-full max-w-lg">
      <h1 className="text-4xl font-medium sm:text-5xl">Approve a device.</h1>
      {done ? (
        <p className="mt-8" role="status">
          Added. {link?.deviceLabel} can now sign in to your account.
        </p>
      ) : (
        <>
          {!found && (
            <form
              className="mt-8 flex flex-col gap-5"
              onSubmit={form.handleSubmit(({ code: typed }) => {
                setFailed(undefined);
                setCode(normaliseCode(typed));
              })}
            >
              <p>Enter the code shown on the device under &ldquo;Add this device&rdquo;, or scan its QR code.</p>
              <Field error={form.formState.errors.code && <span role="alert">{form.formState.errors.code.message}</span>}>
                <Label>Code</Label>
                <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} {...form.register("code")} />
              </Field>
              <Button type="submit" aria-busy={lookup.isFetching}>
                {lookup.isFetching ? "Looking up…" : "Look up"}
              </Button>
            </form>
          )}
          {unread && (
            <Notice role="alert" className="mt-6">
              {unread}
            </Notice>
          )}
          {found && link && (
            <section className="mt-8">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt>Device</dt>
                <dd>{link.deviceLabel}</dd>
                <dt>Asked</dt>
                <dd>{link.recorded ? formatDateTime(link.recorded) : ""}</dd>
                <dt>Code</dt>
                <dd className="font-mono">{formatCode(link.code)}</dd>
              </dl>
              <Notice className="mt-6">
                Only approve a device you are holding. MetaCensus never asks you to approve a device for anyone.
              </Notice>
              {!mine && (
                <Button className="mt-6" onClick={claim} disabled={busy} aria-busy={busy}>
                  {busy ? "Claiming…" : "This is my device"}
                </Button>
              )}
              {mine && !proven && <p className="mt-6">Waiting for the device to prove it holds its key. Keep both open.</p>}
              {mine && proven && (
                <Button signs className="mt-6" disabled={busy} aria-busy={busy} {...signsProps(canSign, () => void approve())}>
                  {busy ? "Approving…" : "Add this device to my account"}
                </Button>
              )}
            </section>
          )}
        </>
      )}
      <StatusLine state={busy ? "busy" : failed ? "failed" : "idle"}>{failed}</StatusLine>
    </main>
  );
}
