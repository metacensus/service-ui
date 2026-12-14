import { useCanSign } from "@/hooks/useCanSign";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";

/** Every write is signed, so each is its own passkey prompt; a device that can't sign says so instead. */
export const SignPrompt = ({ action }: { action: string }) => {
  const canSign = useCanSign();
  return (
    <p className="text-xs text-muted-foreground">
      {canSign ? `${action} asks your device for Face ID, Touch ID or your PIN.` : passkeyReasons.unset}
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
