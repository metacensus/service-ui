import { useCanSign } from "@/hooks/useCanSign";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { ApiError } from "@metacensus/library-api";
import { Notice } from "@metacensus/library-ui";

/**
 * The notice beside a signed write's passkey prompt. Each record is its own
 * signature, so while one is up `signing` names the record it signs, as "the
 * topic"; a device that can't sign says so instead.
 */
export const SignPrompt = ({
  signing,
}: {
  signing?: string;
}) => {
  const canSign = useCanSign();
  const text = !canSign ? passkeyReasons.unset : signing && `Signing ${signing}.`;
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {text}
    </p>
  );
};

/**
 * Mounted once in the authenticated layout: on a device that can't sign, what
 * holds and the way out. It is the not-set-up state of library-ui#590's key
 * control, which takes its place.
 */
export const SigningUnsetNotice = () =>
  useCanSign() ? null : (
    <Notice title={passkeyReasons.unset}>
      This browser holds no passkey for your account. Log in again and choose Use a passkey, or use the browser you
      signed up in or one your passkey synced to.
    </Notice>
  );

export function signedWriteError(error: unknown): string {
  if (error instanceof PasskeyError) return passkeyReasons[error.reason];
  if (error instanceof ApiError) {
    return "We couldn't save this. Check your details and try again.";
  }
  return error instanceof Error
    ? error.message
    : "There was a problem with your request.";
}
