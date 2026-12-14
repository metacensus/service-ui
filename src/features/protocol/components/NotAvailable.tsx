import { ErrorState } from "@metacensus/library-ui";

export const NotAvailable = ({ onRetry }: { onRetry: () => void }) => (
  <ErrorState onRetry={onRetry}>Protocols are not available yet.</ErrorState>
);
