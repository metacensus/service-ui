import { useSyncExternalStore } from "react";
import { PasskeyError } from "@/lib/passkey";

/** What the signer is doing: `waiting` for the device's answer, `signed` once it answered, `idle` otherwise. */
export type SigningPhase = "idle" | "waiting" | "signed";

let phase: SigningPhase = "idle";
let explaining: { signing: string; settle: (go: boolean) => void } | undefined;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setSigningPhase(next: SigningPhase): void {
  if (next === phase) return;
  phase = next;
  notify();
}

/** The phase of the signing in flight; a press signs at a time. */
export const useSigningPhase = (): SigningPhase => useSyncExternalStore(subscribe, () => phase, () => phase);

/** How long after a press the signer still takes it for the cause of a signature, when no write has shown itself in flight yet. */
const PRESS_WINDOW_MS = 2000;

let press: { explains: string | false; at: number } | undefined;
let flights = 0;
/** Whether the write now running, or the last to run, got its signature. */
let signed = false;

/**
 * A signing button's press, taken when it is made: the signer asks for a signature before any render has run.
 * `explains` names the record the press signs, and is false for a press that signs none, like approving a device.
 */
export function beginPress(explains: string | false): void {
  press = { explains, at: Date.now() };
  // Enrolling a key or an earlier press may have left the phase at signed, which this press has not earned.
  nextWrite();
}

/** The next write of a press is about to start, and has no signature yet: the line goes back to waiting for its prompt. */
export function nextWrite(): void {
  signed = false;
  setSigningPhase("idle");
}

/** The signer got a signature from the device. */
export function markSigned(): void {
  signed = true;
}

/** Whether the write that failed had its signature, as one that failed before it, like looking a publication up, did not. */
export const signatureMade = (): boolean => signed;

/** Marks a write a press started as in flight for as long as its line says it is pending; the returned end clears the phase and the press once none is left. */
export function startFlight(): () => void {
  flights++;
  return () => {
    flights--;
    if (flights > 0) return;
    press = undefined;
    setSigningPhase("idle");
  };
}

/** Whether a write a signing button started is in flight, so another press waits for it. */
export const inFlight = (): boolean => flights > 0;

/**
 * The record the signature being asked for signs, from the press that started it, or nothing for a signature no press asked for:
 * enrolling a key signs no record, so it neither counts nor explains.
 */
export function recordSigned(): string | undefined {
  if (!press || press.explains === false) return undefined;
  return flights > 0 || Date.now() - press.at < PRESS_WINDOW_MS ? press.explains : undefined;
}

/** What the first press that signs a record explains, while the member reads it. */
export const useExplaining = (): string | undefined =>
  useSyncExternalStore(subscribe, () => explaining?.signing, () => undefined);

/** Opens the explanation of `signing` and resolves when the member goes on; a cancel is the member's choice, as a dismissed prompt is. */
export function explain(signingRecord: string): Promise<void> {
  return new Promise((resolve, reject) => {
    explaining = {
      signing: signingRecord,
      settle: (go) => {
        explaining = undefined;
        notify();
        if (go) resolve();
        else reject(new PasskeyError("cancelled"));
      },
    };
    notify();
  });
}

/** The member's answer to the open explanation; nothing when none is open. */
export const answerExplanation = (go: boolean): void => explaining?.settle(go);
