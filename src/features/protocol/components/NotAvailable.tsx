import { ErrorState } from "@metacensus/library-ui";

/** `subject` is what is not served yet, plural: "Protocols". */
export const NotAvailable = ({
  subject = "Protocols",
  onRetry,
}: {
  subject?: string;
  onRetry: () => void;
}) => <ErrorState onRetry={onRetry}>{subject} are not available yet.</ErrorState>;
