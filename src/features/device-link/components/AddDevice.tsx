import { ApiError, type DeviceLink } from "@metacensus/library-api";
import { Button, Notice, StatusLine } from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { AuthShell } from "@/app/(marketing)/AuthShell";
import { rateLimitMessage } from "@/lib/apiClient";
import { type Passkey, PasskeyError, passkeyReasons } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import { useRouter } from "@/lib/next-navigation-compat";
import { deviceLinkQuery } from "../data/deviceLink";
import { approveLink, deviceLabel, formatCode } from "../model/code";
import { openDeviceLink, proveDevice, signInWithNewKey } from "../model/flow";
import { joinStep } from "../model/step";
import { QrCode } from "./QrCode";

/** What a failed step says: a passkey's own reason, the rate limit, or that the account could not take the device. */
export function addDeviceError(error: unknown): string {
  if (error instanceof PasskeyError) return passkeyReasons[error.reason];
  return rateLimitMessage(error, "add a device") ?? "We couldn't add this device. Try again.";
}

/** "Add this device": a device with no key of the account asks a device with one to approve it. */
export default function AddDevice() {
  const router = useRouter();
  const pending = useRef<Passkey>(undefined);
  const [created, setCreated] = useState<DeviceLink>();
  const [proved, setProved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const signing = useRef(false);

  const read = useQuery({ ...deviceLinkQuery(created?.id ?? ""), enabled: !!created }, queryClient);
  const link = read.data ?? created;
  const step = joinStep(read.error instanceof ApiError ? read.error : link, proved);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setFailed(undefined);
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setFailed(addDeviceError(error));
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async () => {
      setCreated(await openDeviceLink(pending, deviceLabel(navigator.userAgent)));
      setProved(false);
    });

  const join = () => run(async () => {
    if (!pending.current || !link) return;
    await proveDevice(pending.current, link);
    setProved(true);
  });

  const signIn = () =>
    run(async () => {
      await signInWithNewKey();
      router.push("/dashboard");
    });

  // Once approved, the new key signs in without a press; a prompt the browser refuses leaves the button.
  useEffect(() => {
    if (step !== "signIn" || signing.current) return;
    signing.current = true;
    void signIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const name = link?.claim?.userName;

  return (
    <AuthShell title="Add this device.">
      {step === "start" && (
        <>
          <p>
            Add this device to your account from a device that already holds a key. Your browser will create a passkey:
            this device, a phone or a security key can hold it.
          </p>
          <Button className="mt-6" onClick={start} disabled={busy} aria-busy={busy}>
            {busy ? "Creating a passkey…" : "Create a passkey for this device"}
          </Button>
        </>
      )}
      {step === "show" && link && (
        <>
          <p>
            On a device signed in to your account, open <strong>Approve a device</strong> and enter this code, or scan
            this code with its camera.
          </p>
          <p className="mt-6 font-mono text-4xl tracking-widest" aria-label="Your code">
            {formatCode(link.code)}
          </p>
          <div className="mt-6">
            <QrCode value={approveLink(origin, link.code)} label="QR code to approve this device" />
          </div>
          <p className="mt-6 text-sm">The code works for 10 minutes.</p>
        </>
      )}
      {step === "ask" && (
        <>
          <h2 className="text-2xl font-medium">Join {name}&apos;s account?</h2>
          <p className="mt-4">
            {name} is approving {link?.deviceLabel}. Only say yes if that is you.
          </p>
          <Button className="mt-6" onClick={join} disabled={busy} aria-busy={busy}>
            {busy ? "Proving…" : "Yes, join"}
          </Button>
        </>
      )}
      {step === "wait" && <p>Waiting for the approving device. Keep this page open.</p>}
      {step === "signIn" && <p>Approved. Signing you in with the new key.</p>}
      {step === "expired" && (
        <>
          <p>The code expired before it was approved.</p>
          <Button className="mt-6" onClick={() => { setCreated(undefined); setFailed(undefined); }}>
            Start again
          </Button>
        </>
      )}
      {step === "signIn" && failed && (
        <Button className="mt-6" onClick={signIn} disabled={busy}>
          Sign in
        </Button>
      )}
      <StatusLine state={busy ? "busy" : failed ? "failed" : "idle"}>{failed}</StatusLine>
      {read.isError && step === "wait" && (
        <Notice role="alert" className="mt-6">
          We couldn&apos;t check the link. Trying again.
        </Notice>
      )}
    </AuthShell>
  );
}
