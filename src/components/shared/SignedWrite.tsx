import { canSignQuery } from "@/hooks/useCanSign";
import queryClient from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";
import { KeyControl } from "@metacensus/library-ui";
import type { MouseEvent } from "react";

/**
 * The notice beside a signed write's passkey prompt. Each record is its own
 * signature, so while one is up `signing` names the record it signs, as "the
 * topic". Whether the device can sign at all is `KeyStatus`'s to say.
 */
export const SignPrompt = ({ signing }: { signing?: string }) => (
  <p role="status" className="text-xs text-muted-foreground">
    {signing && `Signing ${signing}.`}
  </p>
);

/**
 * The props of a `signs` Button on a device that can or can't sign. Without the
 * key the button stays focusable, so a keyboard user reaches it and the key
 * control lights: `aria-disabled` stands in for `disabled`, the press does
 * nothing, and `signsLabel` says why. Spread it on the Button, and pass the
 * press handler here so a keyless press never runs it.
 */
export function signsProps(canSign: boolean, onClick?: () => void) {
  if (canSign) return onClick ? { onClick } : {};
  return {
    "aria-disabled": true as const,
    signsLabel: `${passkeyReasons.unset} The key control at the bottom of the page explains.`,
    onClick: (event: MouseEvent) => event.preventDefault(),
  };
}

/**
 * Where this device's signing stands, mounted once in the authenticated
 * layout. Unset, it names the way out: recovering a synced passkey at log-in.
 */
export function KeyStatus() {
  // Not useCanSign, whose optimistic true would claim a key before the read lands.
  const { data: canSign } = useQuery(canSignQuery, queryClient);
  if (canSign === undefined) return null;
  return canSign ? (
    <KeyControl state="ready" />
  ) : (
    <KeyControl state="unset">
      <p>
        {passkeyReasons.unset} This browser holds no passkey for your account, so a button marked with a key
        can&apos;t sign here. Log in again and choose Use a passkey, or use the browser you signed up in or one your
        passkey synced to.
      </p>
    </KeyControl>
  );
}

export function signedWriteError(error: unknown): string {
  if (error instanceof PasskeyError) return passkeyReasons[error.reason];
  if (error instanceof ApiError) {
    return "We couldn't save this. Check your details and try again.";
  }
  return error instanceof Error
    ? error.message
    : "There was a problem with your request.";
}
