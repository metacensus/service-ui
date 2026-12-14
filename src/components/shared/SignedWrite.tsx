import { canSignQuery } from "@/hooks/useCanSign";
import queryClient from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";
import { KeyControl } from "@metacensus/library-ui";
import { useEffect, type MouseEvent } from "react";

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

const KEY_STRIP = "3.5rem";

/**
 * Where this device's signing stands, mounted once in the authenticated
 * layout. Unset, it names the way out: recovering a synced passkey at log-in.
 * The pill sits in a solid strip along the bottom of the viewport, so it never
 * covers a row or a control; the page keeps the strip's height free at its end
 * so the footer's last link clears it, and a focused control scrolls clear too.
 */
export function KeyStatus() {
  // Not useCanSign, whose optimistic true would claim a key before the read lands.
  const { data: canSign } = useQuery(canSignQuery, queryClient);
  const shown = canSign !== undefined;
  useEffect(() => {
    if (!shown) return;
    const root = document.documentElement;
    root.style.scrollPaddingBottom = KEY_STRIP;
    document.body.style.paddingBottom = KEY_STRIP;
    return () => {
      root.style.removeProperty("scroll-padding-bottom");
      document.body.style.removeProperty("padding-bottom");
    };
  }, [shown]);
  if (!shown) return null;
  return (
    <>
      <div
        data-key-strip
        aria-hidden
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background"
        style={{ height: KEY_STRIP }}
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
