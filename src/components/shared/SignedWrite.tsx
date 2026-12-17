import { canSignQuery } from "@/hooks/useCanSign";
import queryClient from "@/lib/queryClient";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getPasskey, PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";
import { KeyControl } from "@metacensus/library-ui";
import type { MouseEvent } from "react";
import { APPROVE_PATH } from "@/features/device-link";

/** The notice beside a signed write's passkey prompt; `signing` names the record it signs, as "the topic". */
export const SignPrompt = ({ signing }: { signing?: string }) => (
  <p role="status" className="text-xs text-muted-foreground">
    {signing && `Signing ${signing}.`}
  </p>
);

/**
 * Spread on a `signs` Button. Without the key it stays focusable, so the key
 * control lights for a keyboard user, and `signsLabel` says why it does nothing,
 * which holds where an open Drawer hides the key control.
 * Pass the press handler here, so a keyless press never runs it.
 */
export function signsProps(canSign: boolean, onClick?: () => void) {
  if (canSign) return { onClick };
  return {
    "aria-disabled": true as const,
    signsLabel: passkeyReasons.unset,
    onClick: (event: MouseEvent) => event.preventDefault(),
  };
}

/** The key the session signs with, read for whether another device holds it; log-in and sign-up store it, then clear the cache. */
const sessionKeyQuery = queryOptions({
  queryKey: ["session-key"],
  queryFn: async () => (await getPasskey()) ?? null,
  staleTime: Infinity,
});

/** A key to sign with can approve another device, so the control's explanation ends in the way to it. */
const approve = { href: APPROVE_PATH, linkLabel: "Approve a device" };

/** Where this session's signing stands, mounted once in the authenticated layout. */
export function KeyStatus() {
  // Not useCanSign, whose optimistic true would claim a key before the read lands.
  const { data: canSign } = useQuery(canSignQuery, queryClient);
  const { data: key } = useQuery(sessionKeyQuery, queryClient);
  if (canSign === undefined) return null;
  return (
    <>
      <div
        data-key-strip
        className="fixed inset-x-0 bottom-0 z-30 h-(--key-strip) border-t border-border bg-background"
      />
      {!canSign ? (
        <KeyControl state="unset">
          <p>
            {passkeyReasons.unset} Sign in again with your passkey or your
            phone.
          </p>
        </KeyControl>
      ) : key?.otherDevice ? (
        <KeyControl state="ready" readyLabel="Signing with another device" {...approve}>
          <p>
            Another device, your phone or a security key, holds the key this
            session signs with, so each button marked with a key asks it.
          </p>
        </KeyControl>
      ) : (
        <KeyControl state="ready" {...approve} />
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
