import { useCanSign } from "@/hooks/useCanSign";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";

/**
 * The notice beside a signed write's passkey prompt. Each record is its own
 * signature, so while one is up `signing` names the record it signs, as "the
 * topic"; a device that can't sign says so instead.
 */
export const SignPrompt = ({
  signing,
}: {
  signing?: string;
  /** Read by nothing: `VoteDialog` and `ProposeStatementDialog` drop it as they pass `signing` (#105). */
  action?: string;
}) => {
  const canSign = useCanSign();
  const text = !canSign ? passkeyReasons.unset : signing && `Signing ${signing}.`;
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {text}
    </p>
  );
};

export function signedWriteError(error: unknown): string {
  if (error instanceof PasskeyError) return passkeyReasons[error.reason];
  if (error instanceof ApiError) {
    return "We couldn't save this. Check your details and try again.";
  }
  return error instanceof Error
    ? error.message
    : "There was a problem with your request.";
}
