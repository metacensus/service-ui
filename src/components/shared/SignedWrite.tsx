import { canSignQuery } from "@/hooks/useCanSign";
import queryClient from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";
import { KeyControl } from "@metacensus/library-ui";
import type { MouseEvent } from "react";

/** The notice beside a signed write's passkey prompt; `signing` names the record it signs, as "the topic". */
export const SignPrompt = ({ signing }: { signing?: string }) => (
  <p role="status" className="text-xs text-muted-foreground">
    {signing && `Signing ${signing}.`}
  </p>
);

/**
 * Spread on a `signs` Button. Without the key it stays focusable, so the key
 * control lights for a keyboard user, and `signsLabel` says why it does nothing.
 * Pass the press handler here, so a keyless press never runs it.
 */
export function signsProps(canSign: boolean, onClick?: () => void) {
  if (canSign) return { onClick };
  return {
    "aria-disabled": true as const,
    signsLabel: `${passkeyReasons.unset} The key control explains.`,
    onClick: (event: MouseEvent) => event.preventDefault(),
  };
}

/**
 * Where this device's signing stands, mounted once in the authenticated
 * layout, in a solid strip along the viewport's bottom that globals.css keeps
 * clear at the page's end.
 */
export function KeyStatus() {
  // Not useCanSign, whose optimistic true would claim a key before the read lands.
  const { data: canSign } = useQuery(canSignQuery, queryClient);
  if (canSign === undefined) return null;
  return (
    <>
      <div
        data-key-strip
        className="fixed inset-x-0 bottom-0 z-30 h-(--key-strip) border-t border-border bg-background"
      />
      {canSign ? (
        <KeyControl state="ready" />
      ) : (
        <KeyControl state="unset">
          <p>
            {passkeyReasons.unset} This browser holds no passkey for your
            account, so a button marked with a key can&apos;t sign here. Log in
            again and choose Use a passkey, or use the browser you signed up in
            or one your passkey synced to.
          </p>
        </KeyControl>
      )}
    </>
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
