/** Signatures after which a once-asked press stops saying what the device will ask. */
export const HINT_SIGNATURES = 3;

const SIGNATURES = "mc.signing.signatures";
const EXPLAINED = "mc.signing.explained";

/** What this page load holds of what the browser's storage would not take, so a press still works and says each thing once per load. */
const held = { signatures: 0, explained: false };

/** The browser's storage, or nothing where it is absent or blocked. */
function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function read(key: string): string | undefined {
  try {
    return storage()?.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Whether the storage took the value. */
function write(key: string, value: string): boolean {
  try {
    storage()!.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** How many signatures this device has made for the member. Held in the browser, never on the server. */
export function signatureCount(): number {
  const stored = Number(read(SIGNATURES));
  return Math.max(held.signatures, Number.isInteger(stored) && stored > 0 ? stored : 0);
}

export function noteSignature(): void {
  const next = signatureCount() + 1;
  if (!write(SIGNATURES, String(next))) held.signatures = next;
}

/** Whether the member has been shown what a first signing press does. */
export function explained(): boolean {
  return held.explained || read(EXPLAINED) === "1";
}

export function markExplained(): void {
  if (!write(EXPLAINED, "1")) held.explained = true;
}
