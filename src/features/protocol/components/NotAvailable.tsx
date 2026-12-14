import { ErrorState } from "@metacensus/library-ui";

/** What a protocol read shows on a 503: the API serves no protocols yet, or
 *  its store is down for now. */
export const NotAvailable = ({ onRetry }: { onRetry: () => void }) => (
  <ErrorState onRetry={onRetry}>Protocols are not available yet.</ErrorState>
);
