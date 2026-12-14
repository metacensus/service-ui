import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { sandboxOf, type Sandbox } from "../entry/model";
import { analysesQuery } from "../entry/useExplorations";
import { sandboxInView } from "../shell/sandbox";

/** The exploration's sandbox as the chat's chip shows it: its latest
 *  analysis's, else the address's. Outside a router it is the latest
 *  analysis's alone. */
export function useSandbox(topicId: string, analysisSpecId: string): Sandbox | undefined {
  const router = useRouter({ warn: false });
  const analyses = useQuery(analysesQuery(topicId));
  const address = sandboxOf((router?.state.location.search as { sandbox?: unknown } | undefined)?.sandbox);
  return sandboxInView(analyses.data ?? [], analysisSpecId, address);
}
