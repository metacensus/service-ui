import { canSignQuery, useCanSign } from "@/hooks/useCanSign";
import queryClient from "@/lib/queryClient";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getPasskey, PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";
import { ConfirmDialog, KeyControl } from "@metacensus/library-ui";
import { useSyncExternalStore, type MouseEvent } from "react";
import { setSigningPhase, useSigningPhase } from "@/lib/signingActivity";
import { explained, HINT_SIGNATURES, markExplained, signatureCount } from "@/lib/signingMemory";
import { routes } from "@/lib/routes";

/** The record a first signing press explains, and the press to repeat once the member goes on. */
type Explaining = { signing: string; press: HTMLButtonElement } | undefined;

let explaining: Explaining;
const watchers = new Set<() => void>();

function explain(next: Explaining): void {
  explaining = next;
  watchers.forEach((watcher) => watcher());
}

const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};

/** What a signing press's mutation reports to its button and its line: `busy` while it runs, `signing` the record it signs, as "the vote". */
type SignsOptions = { busy?: boolean; signing?: string };

/**
 * Spread on a `signs` Button. Without the key it stays focusable, so the key
 * control lights for a keyboard user, and `signsLabel` says why it does nothing,
 * which holds where an open Drawer hides the key control.
 * Pass the press handler here, so a keyless press never runs it.
 * While `busy` the button keeps its colour and label and ignores the press.
 * A member's first press that names a `signing` record opens its explanation
 * before the device asks, and goes on when the member does.
 */
export function signsProps(canSign: boolean, onClick?: () => void, { busy, signing }: SignsOptions = {}) {
  if (!canSign) {
    return {
      "aria-disabled": true as const,
      signsLabel: passkeyReasons.unset,
      onClick: (event: MouseEvent) => event.preventDefault(),
    };
  }
  return {
    "aria-busy": busy || undefined,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (busy) return event.preventDefault();
      if (signing && !explained()) {
        event.preventDefault();
        markExplained();
        explain({ signing, press: event.currentTarget });
        return;
      }
      setSigningPhase("idle");
      onClick?.();
    },
  };
}

/** Opens before the device asks on a member's first press that signs a record; mounted once in the authenticated layout. */
export function SigningExplanation() {
  const current = useSyncExternalStore(watch, () => explaining, () => undefined);
  const close = () => explain(undefined);
  return (
    <ConfirmDialog
      open={!!current}
      title="Your signature"
      confirmLabel="Continue"
      onConfirm={() => {
        const press = current?.press;
        close();
        // The press repeats now that the explanation has been shown, so it goes on to the device.
        if (press?.isConnected) {
          if (press.type === "submit" && press.form) press.form.requestSubmit(press);
          else press.click();
        }
      }}
      onCancel={close}
    >
      Your device will ask for your fingerprint, face or PIN. That signs {current?.signing}, so anyone can check it came from you and was not changed.
    </ConfirmDialog>
  );
}

/** Words for how many prompts a press asks. */
const times = (count: number) => (count === 2 ? "twice" : `${count} times`);

/** The prompts a press asks: each named, or a count of equal ones, as `{ count: 5, each: "paper" }`. */
export type Asks = string[] | { count: number; each: string };

/** What the line beside a signing button says before the device asks. */
export function askingLine(asks: Asks | undefined, signatures: number): string | undefined {
  const count = Array.isArray(asks) ? asks.length : (asks?.count ?? 1);
  if (count > 1) {
    const each = Array.isArray(asks) ? asks.map((record) => `once for ${record}`).join(", ") : `once for each ${asks!.each}`;
    return signatures < HINT_SIGNATURES
      ? `Your device will ask for your fingerprint, face or PIN ${times(count)}: ${each}.`
      : `Asks for your passkey ${times(count)}.`;
  }
  return signatures < HINT_SIGNATURES ? "Your device will ask for your fingerprint, face or PIN." : undefined;
}

/** A passkey prompt the member dismissed or let time out, which the browser reports alike: their choice, not a failure. */
export const isChoice = (error: unknown): boolean => error instanceof PasskeyError && error.reason === "cancelled";

/** The classes of the row holding a signing button and its line: on a phone the line sits above the button, where the device's own sheet leaves it in view. */
export const signRow = "flex flex-col-reverse gap-2 sm:flex-col";

/**
 * The line beside a signing button, one live region through its whole press.
 * `signing` names the record, as "the statement"; `asks` names each prompt of a
 * press that asks more than once; `choice` replaces the line after a cancel.
 */
export function SignPrompt({
  signing,
  pending,
  error,
  asks,
  choice = "Not signed. Nothing was saved, and your text is kept.",
}: {
  signing: string;
  pending?: boolean;
  error?: unknown;
  asks?: Asks;
  choice?: string;
}) {
  const phase = useSigningPhase();
  const canSign = useCanSign();
  const text = pending
    ? phase === "signed"
      ? `Signed. Saving ${signing}…`
      : "Waiting for your passkey: confirm on this device."
    : isChoice(error)
      ? choice
      : canSign
        ? askingLine(asks, signatureCount())
        : undefined;
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {text}
    </p>
  );
}

/** The key the session signs with, read for whether another device holds it; log-in and sign-up store it, then clear the cache. */
const sessionKeyQuery = queryOptions({
  queryKey: ["session-key"],
  queryFn: async () => (await getPasskey()) ?? null,
  staleTime: Infinity,
});

/** A key to sign with can approve another device, so the control's explanation ends in the way to it. */
const approve = { href: routes.app.approveDevice, linkLabel: "Approve a device" };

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

/**
 * What a failed signed write says when the member did not choose it: either the
 * device never signed, or the signature was made and the save failed. `what` is
 * the record, as "the vote"; `kept` is what stays in the form.
 */
export function saveFailure(error: unknown, what: string, kept = "your text"): string {
  const sentence = capital(what);
  if (error instanceof PasskeyError) return `${sentence} was not saved: ${passkeyReasons[error.reason]} ${capital(kept)} is kept.`;
  const detail = error instanceof ApiError ? "Check your details and try again." : signedWriteError(error);
  return `Your signature was made, but ${what} was not saved. ${capital(kept)} is kept. ${detail}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
