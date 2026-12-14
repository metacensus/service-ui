import { ApiError } from "@metacensus/library-api";
import { Button, Field, Input, Label, Notice } from "@metacensus/library-ui";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";

import { canSignQuery } from "@/hooks/useCanSign";
import { apiClient, rateLimitMessage } from "@/lib/apiClient";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import { recoverPasskey } from "@/lib/passkeyRecovery";
import { publicUrl } from "@/lib/publicUrl";
import queryClient from "@/lib/queryClient";
import { useRouter } from "@/lib/next-navigation-compat";
import { AuthShell, authLink, fieldError } from "../AuthShell";

type LogInFormInputs = {
  email: string;
  password: string;
};

/**
 * Between the password and the dashboard on a browser without the account's
 * passkey: recover it, go on read-only, or log out.
 */
function NoPasskeyStep({ onDone, onLoggedOut }: { onDone: () => void; onLoggedOut: () => void }) {
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Runs `action` with the buttons held, and says `failure(error)` if it throws. */
  const run = async (action: () => Promise<void>, failure: (error: unknown) => string) => {
    setSaid(null);
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setSaid(failure(error));
    } finally {
      setBusy(false);
    }
  };

  // recoverPasskey asks for the passkey before anything here awaits, so the press's gesture holds.
  const recover = () =>
    run(
      async () => {
        await recoverPasskey();
        // Recovery has proved it, and the dashboard's first render reads this.
        queryClient.setQueryData(canSignQuery.queryKey, true);
        onDone();
      },
      // Anything else is the account's read: an API error, a timeout, the network.
      (error) =>
        error instanceof PasskeyError ? passkeyReasons[error.reason] : "We couldn't check your account. Try again."
    );

  const logOut = () =>
    run(
      async () => {
        await apiClient.logout();
        queryClient.clear();
        onLoggedOut();
      },
      () => "We couldn't log you out. Try again."
    );

  return (
    <AuthShell title="No passkey in this browser.">
      <p>
        This browser holds no passkey for your account, so signing in here is read-only: you can read, but not sign.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={recover} disabled={busy}>
          Use a passkey
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={busy}>
          Continue read-only
        </Button>
        <Button variant="text" onClick={logOut} disabled={busy}>
          Log out
        </Button>
      </div>
      {said && (
        <Notice role="alert" className="mt-6">
          {said}
        </Notice>
      )}
    </AuthShell>
  );
}

export default function LogIn() {
  const router = useRouter();
  const [loginError, setLoginError] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);

  const form = useForm<LogInFormInputs>();
  const {
    formState: { errors, isSubmitting },
    register,
    handleSubmit,
    watch,
  } = form;

  const onSubmit: SubmitHandler<LogInFormInputs> = async (data) => {
    setLoginError(null);
    try {
      await apiClient.login(data);
      queryClient.clear();
      // A failed read goes on, as useCanSign does.
      const canSign = await queryClient.fetchQuery(canSignQuery).catch(() => true);
      if (canSign) router.push("/dashboard");
      else setReadOnly(true);
    } catch (error) {
      const limited = rateLimitMessage(error, "sign in");
      if (limited) {
        setLoginError(limited);
        return;
      }
      if (error instanceof ApiError) {
        setLoginError(
          "We couldn't sign you in with those details. Check your email and password and try again."
        );
        return;
      }
      setLoginError(
        error instanceof Error ? error.message : "Invalid login credentials."
      );
    }
  };

  if (readOnly)
    return (
      <NoPasskeyStep
        onDone={() => router.push("/dashboard")}
        onLoggedOut={() => {
          form.reset();
          setReadOnly(false);
        }}
      />
    );

  return (
    <AuthShell title="Log in.">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
        <Field error={fieldError(errors.email)}>
          <Label>Email</Label>
          <Input
            type="email"
            autoComplete="email"
            placeholder="you@organization.org"
            {...register("email", { required: "Email is required" })}
          />
        </Field>

        <Field error={fieldError(errors.password)}>
          <Label>Password</Label>
          <Input
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            {...register("password", { required: "Password is required" })}
          />
        </Field>

        {loginError && <Notice role="alert">{loginError}</Notice>}

        <Button
          type="submit"
          disabled={!watch("email") || !watch("password") || isSubmitting}
        >
          {isSubmitting ? "Signing in…" : "Log in"}
        </Button>
      </form>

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
