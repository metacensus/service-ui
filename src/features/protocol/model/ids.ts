// The ids a protocol's content names, minted by the client.
// metacensus/service-ui-app#67 replaces this file with the contract's `newId`
// from metacensus/library-api#209.

/** The kinds of the ids a protocol's content names. */
export const ID_KINDS = {
  protocol: "prtc",
  section: "psec",
  element: "pelm",
} as const;
export type IdKind = (typeof ID_KINDS)[keyof typeof ID_KINDS];

/** A fresh `<kind>:<UUIDv7>` id, which sorts by when it was minted. */
export function newId(kind: IdKind): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let ms = Date.now();
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${kind}:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
