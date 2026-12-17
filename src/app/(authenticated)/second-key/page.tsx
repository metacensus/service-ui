import { ApiError, encodeBase64 } from "@metacensus/library-api";
import { Button, StatusLine } from "@metacensus/library-ui";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { apiClient } from "@/lib/apiClient";
import { type Passkey, PasskeyError, passkeyReasons, registerPasskey } from "@/lib/passkey";
import { signWith } from "@/lib/passkeySigner";
import queryClient from "@/lib/queryClient";
import { routes } from "@/lib/routes";
import { useRouter } from "@/lib/next-navigation-compat";

/**
 * The keys the account holds besides the one it signed up with, which `ListKeys`
 * does not list: an empty list is an account with one key.
 */
export const keysQuery = queryOptions({
  queryKey: ["keys"],
  queryFn: () => apiClient.listKeys({}),
});

const selfQuery = queryOptions({
  queryKey: ["second-key", "self"],
  queryFn: () => apiClient.getSelf({}),
});

/**
 * The authenticated layout's gate: an account with no listed key reaches only
 * this step, and one with a key leaves it. The list is read once per session
 * and read again after `enrolSecondKey`.
 */
export async function gateKeys(pathname: string): Promise<void> {
  const holdsSecond = (await queryClient.ensureQueryData(keysQuery)).length > 0;
  const onStep = pathname === routes.app.secondKey;
  if (!holdsSecond && !onStep) throw redirect({ to: routes.app.secondKey });
  if (holdsSecond && onStep) throw redirect({ to: "/dashboard" });
}

/** The prompt in flight, and so the device it asks. */
export type Stage = "create" | "possession" | "confirm";

const asking: Record<Stage, string> = {
  create: "Create the passkey on your phone or security key: choose it in your browser's prompt.",
  possession: "Approve on your phone or security key: it proves it holds the new passkey.",
  confirm: "Approve on this device: its passkey adds the new key to your account.",
};

const device: Record<Stage, string> = {
  create: "your phone or security key",
  possession: "your phone or security key",
  confirm: "this device",
};

/**
 * Creates a passkey on another device, has it sign possession of itself, and
 * has this device's key sign CreateKey over the same content. The new passkey
 * is held in `pending` for a retry and never stored: this device keeps signing
 * with its own.
 */
export async function enrolSecondKey(
  pending: { current?: Passkey },
  self: { id: string; name: string; email: string },
  at: (stage: Stage) => void
): Promise<void> {
  at("create");
  pending.current ??= await registerPasskey({ name: self.name, email: self.email }, "cross-platform");
  const { publicKey, credentialId } = pending.current;
  const content = { publicKey, credentialId: encodeBase64(new Uint8Array(credentialId), true), userId: self.id };
  at("possession");
  const { signature: possession } = await signWith(pending.current)(content, "metacensus.v1.Key");
  at("confirm");
  await apiClient.createKey({ content, possession });
  await queryClient.invalidateQueries({ queryKey: keysQuery.queryKey, refetchType: "all" });
}

/** What a failed prompt or write says, naming the device it was asking. */
export function secondKeyNotice(error: unknown, stage: Stage): string {
  if (error instanceof PasskeyError) return `${passkeyReasons[error.reason]} Asked: ${device[stage]}.`;
  if (error instanceof ApiError) return "Your account couldn't add that key. Try again.";
  return "We couldn't add that key. Try again.";
}

export default function SecondKey() {
  const router = useRouter();
  const { data: self, isError } = useQuery(selfQuery, queryClient);
  const pending = useRef<Passkey>(undefined);
  const [stage, setStage] = useState<Stage>();
  const [failed, setFailed] = useState<string>();

  const add = async () => {
    if (!self || stage) return;
    setFailed(undefined);
    let at: Stage = "create";
    try {
      await enrolSecondKey(pending, self, (next) => setStage((at = next)));
    } catch (error) {
      setFailed(secondKeyNotice(error, at));
      setStage(undefined);
      return;
    }
    router.push("/dashboard");
  };

  return (
    <main className="mx-auto w-full max-w-lg">
      <h1 className="text-4xl font-medium sm:text-5xl">Add a second key.</h1>
      <p className="mt-8">
        Your account holds one key, on this device. If this device is lost, so is the account. Add a second key on
        another device: your browser will offer a phone, by a code to scan, or a security key.
      </p>
      <p className="mt-4">
        Three prompts follow. Two ask your phone or security key, to create the passkey and to approve it. The last
        asks this device.
      </p>
      <Button className="mt-6" onClick={add} disabled={!self || !!stage} aria-busy={!!stage}>
        {stage ? "Adding…" : failed ? "Try again" : "Add a key on another device"}
      </Button>
      <StatusLine state={stage ? "busy" : failed || isError ? "failed" : "idle"}>
        {stage ? asking[stage] : failed ?? (isError ? "We couldn't load your account. Reload to try again." : undefined)}
      </StatusLine>
    </main>
  );
}
