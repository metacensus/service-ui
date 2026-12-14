import { EmptyState } from "@metacensus/library-ui";

/** What a protocol read shows while the API serves no protocols. */
export const NotAvailable = () => (
  <EmptyState title="Not available yet">Protocols are not served yet.</EmptyState>
);
