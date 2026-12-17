import { ApiError } from "@metacensus/library-api";
import { Button, Notice } from "@metacensus/library-ui";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { canSignQuery } from "@/hooks/useCanSign";
import { rateLimitMessage } from "@/lib/apiClient";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { logInWithPasskey } from "@/lib/passkeyRecovery";
import { publicUrl } from "@/lib/publicUrl";
import queryClient from "@/lib/queryClient";
import { useRouter } from "@/lib/next-navigation-compat";
import { AuthShell, authLink } from "../AuthShell";

/** What a failed log-in says: a passkey's own reason, the rate limit, or that no account holds the passkey. */
export function logInError(error: unknown): string {
  if (error instanceof PasskeyError) return passkeyReasons[error.reason];
  const limited = rateLimitMessage(error, "sign in");
  if (limited) return limited;
  if (error instanceof ApiError && error.status === 401)
    return "No MetaCensus account holds that passkey. Choose another, or get started.";
  return "We couldn't sign you in. Try again.";
}

export default function LogIn() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const logIn = async () => {
    setSaid(null);
    setBusy(true);
    try {
      await logInWithPasskey();
    } catch (error) {
      setSaid(logInError(error));
      setBusy(false);
      return;
    }
    queryClient.clear();
    // The login stored the key the account signed up with, and the dashboard's first render reads this.
    queryClient.setQueryData(canSignQuery.queryKey, true);
    router.push("/dashboard");
  };

  return (
    <AuthShell title="Log in.">
      <p>
        A phone holding your passkey can sign you in here too: choose it in your browser&apos;s prompt and scan the
        code. This device then keeps no key, and each signature asks your phone.
      </p>
      <Button className="mt-6" onClick={logIn} disabled={busy}>
        {busy ? "Signing in…" : "Sign in with a passkey"}
      </Button>
      {said && (
        <Notice role="alert" className="mt-6">
          {said}
        </Notice>
      )}

      <p className="mt-8 text-sm">
        New to MetaCensus?{" "}
        <Link to="/sign-up" className={authLink}>
          Get started
        </Link>
      </p>
      <p className="mt-2 text-sm">
        Not sure MetaCensus is for you yet?{" "}
        <a href={publicUrl("/partner")} className={authLink}>
          Talk to us
        </a>
      </p>
    </AuthShell>
  );
}
