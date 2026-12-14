import type { Analysis } from "@metacensus/library-api";
import { SANDBOXES, type Sandbox } from "../entry/model";

/** The exploration's sandbox: its latest analysis's once it has run, else the
 *  address's; undefined when neither holds one, and the member chooses. */
export const sandboxInView = (
  analyses: readonly Analysis[],
  specId: string | undefined,
  address: Sandbox | undefined,
): Sandbox | undefined => {
  const ran = specId === undefined ? undefined : analyses.filter((a) => a.analysisSpecId === specId).at(-1);
  return ran ? SANDBOXES.find((s) => s.kind === ran.sandbox)?.value : address;
};
