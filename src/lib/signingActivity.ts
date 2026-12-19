import { useSyncExternalStore } from "react";

/** What the signer is doing: `waiting` for the device's answer, `signed` once it answered, `idle` otherwise. */
export type SigningPhase = "idle" | "waiting" | "signed";

let phase: SigningPhase = "idle";
const listeners = new Set<() => void>();

export function setSigningPhase(next: SigningPhase): void {
  if (next === phase) return;
  phase = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The one signing in flight: a press signs at a time. */
export const useSigningPhase = (): SigningPhase =>
  useSyncExternalStore(subscribe, () => phase, () => phase);
