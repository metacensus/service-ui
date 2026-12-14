// The server mints every id a protocol holds. A section or element added since
// the read carries a draft key instead, which the builder keys and edits it by
// and `toSections` posts as an empty id.

const DRAFT = "draft:";

export const draftKey = (): string => DRAFT + crypto.randomUUID();

export const isDraft = (id: string) => id.startsWith(DRAFT);
