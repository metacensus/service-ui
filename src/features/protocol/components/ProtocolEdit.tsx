import { EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";

import { useProtocol } from "../data/queries";
import { ProtocolEditor } from "./ProtocolEditor";

/** Edits `topicId`'s protocol, keeping every id it read. */
export function ProtocolEdit({ topicId, onDone }: { topicId: string; onDone: () => void }) {
  const { data, isPending, isError, refetch } = useProtocol(topicId);
  if (isPending) return <LoadingState label="Loading the protocol" />;
  if (isError)
    return (
      <ErrorState onRetry={() => void refetch()}>The protocol could not be loaded.</ErrorState>
    );
  if (data === null)
    return <EmptyState title="No protocol yet">This topic has no protocol to edit.</EmptyState>;
  const { recorded: _, ...protocol } = data;
  return <ProtocolEditor topicId={topicId} initial={protocol} exists onDone={onDone} />;
}
