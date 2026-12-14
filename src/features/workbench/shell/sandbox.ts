import { AnalysisSandbox_Kind, type Analysis } from "@metacensus/library-api";
import { SANDBOXES, type Sandbox } from "../entry/model";

/** The exploration's sandbox: the one its spec names, else its latest
 *  analysis's once it has run, else the address's; undefined when none holds
 *  one, and the member chooses. */
export const sandboxInView = (
  named: AnalysisSandbox_Kind | undefined,
  analyses: readonly Analysis[],
  specId: string | undefined,
  address: Sandbox | undefined,
): Sandbox | undefined => {
  const ran = specId === undefined ? undefined : analyses.filter((a) => a.analysisSpecId === specId).at(-1)?.sandbox;
  const kind = [named, ran].find((k) => k !== undefined && k !== AnalysisSandbox_Kind.Unspecified);
  return kind ? SANDBOXES.find((s) => s.kind === kind)?.value : address;
};

/** The kind a sandbox in view is written as. */
export const kindOf = (sandbox: Sandbox | undefined): AnalysisSandbox_Kind =>
  SANDBOXES.find((s) => s.value === sandbox)?.kind ?? AnalysisSandbox_Kind.Unspecified;
