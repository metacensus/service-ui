import { apiClient } from "@/lib/apiClient";
import { PasskeyError, registerPasskey } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import { LOGIN_PATH } from "@/lib/session";
import { ApiError } from "@metacensus/api";
import {
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Label,
  Notice,
  Select,
  StatusLine,
} from "@metacensus/library-ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLoaderData } from "@tanstack/react-router";
import { useRouter } from "@/lib/next-navigation-compat";
import owasp from "owasp-password-strength-test";
import { useRef, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";
import { z } from "zod";
import { countryOptions, isCountryCode } from "@/lib/countries";
import { AuthShell, authLink, fieldError } from "../AuthShell";

/** Names a missing field, leaving zod's own message for any other invalid input. */
const required = (message: string) => ({
  error: (issue: { input: unknown }) => (issue.input === undefined ? message : undefined),
});

export const SignUpFormSchema = z
  .object({
    name: z.string(required("Name is required")).min(2, { error: "Name is too short" }),
    email: z.string(required("Email is required")).email({ error: "Invalid email" }),
    // The ISO 3166-1 alpha-2 code, not the name — see `@/lib/countries`.
    country: z
      .string(required("Country is required"))
      .refine(isCountryCode, { error: "Country is required" }),
    password: z
      .string(required("Password is required"))
      .min(10, { error: "Password is too short" })
      .max(72, { error: "Password is too long" }),
    passwordConfirmation: z.string(required("Password confirmation is required")),
    verify: z.boolean(required("You must verify the information")),
  })
  .refine((data) => data.passwordConfirmation === data.password, {
    error: "Passwords do not match",
    path: ["passwordConfirmation"],
  })
  .superRefine(({ password }, ctx) => {
    const passwordStrengthResult = owasp.test(password);
    if (passwordStrengthResult.errors.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: passwordStrengthResult.errors.join("||"),
        path: ["password"],
      });
    }
  });

type SignUpFormInputs = z.infer<typeof SignUpFormSchema>;

// Built once at module load: the list is 250 entries and does not vary.
const countryList = countryOptions();

/** A second registration replaces the stored passkey, so only the first submit registers. */
export async function submitSignUp(
  registered: { current: boolean },
  { name, email, country, password }: SignUpFormInputs
): Promise<void> {
  if (!registered.current) {
    await registerPasskey({ name, email });
    registered.current = true;
  }
  await apiClient.signUp({ content: { name, email, country }, password });
}

export function signUpNotice(error: unknown): { text: string; isError: boolean } {
  if (error instanceof PasskeyError) {
    if (error.reason === "cancelled") {
      return { text: "The passkey prompt didn't finish. Select Register to try again.", isError: false };
    }
    if (error.reason === "unsupported") {
      return {
        text: "This browser can't create a passkey. Update it to Safari 18.2 or Chrome 140 or later, or use another browser.",
        isError: true,
      };
    }
    return { text: "Your device couldn't create or use a passkey.", isError: true };
  }
  if (error instanceof ApiError) {
    return { text: "We couldn't create your account. Check your details and try again.", isError: true };
  }
  return {
    text: error instanceof Error ? error.message : "There was a problem with your request.",
    isError: true,
  };
}

export default function SignUp() {
  const router = useRouter();
  const passkey = useLoaderData({ from: "/sign-up" });
  const registered = useRef(false);
  const [notice, setNotice] = useState<ReturnType<typeof signUpNotice>>();

  const form = useForm<SignUpFormInputs>({
    resolver: zodResolver(SignUpFormSchema),
    defaultValues: {
      name: "",
      email: "",
      country: "",
      password: "",
      passwordConfirmation: "",
      verify: false,
    },
  });

  const {
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit: SubmitHandler<SignUpFormInputs> = async (data) => {
    setNotice(undefined);
    try {
      await submitSignUp(registered, data);
    } catch (error) {
      setNotice(signUpNotice(error));
      return;
    }
    queryClient.clear();
    router.push("/dashboard");
  };

  return (
    <AuthShell title="Get started.">
              <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5">
          <Field error={fieldError(errors.name)}>
            <Label>Name</Label>
            <Input
              type="text"
              autoComplete="name"
              placeholder="Jane Smith"
              {...form.register("name", { required: true })}
            />
          </Field>

          <Field error={fieldError(errors.email)}>
            <Label>Email</Label>
            <Input
              type="email"
              autoComplete="email"
              placeholder="you@organization.org"
              {...form.register("email", { required: true })}
            />
            {passkey && (
              <p className="text-sm" role="status">
                This device already has a passkey, and registering replaces it. If you have an account,{" "}
                <Link to={LOGIN_PATH} className={authLink}>
                  log in
                </Link>{" "}
                instead.
              </p>
            )}
          </Field>

          <Field error={fieldError(errors.country)}>
            <Label>Country</Label>
            <Select
              autoComplete="country"
              className="h-[42px]"
              {...form.register("country", { required: true })}
            >
              <option value="">Select a country</option>
              {countryList.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            error={errors.password?.message?.split("||").map((message) => (
              <span className="block" role="alert" key={message}>
                {message}
              </span>
            ))}
          >
            <Label>Password</Label>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="Your password"
              {...form.register("password", { required: true })}
            />
          </Field>

          <Field error={fieldError(errors.passwordConfirmation)}>
            <Label>Re-enter password</Label>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              {...form.register("passwordConfirmation", { required: true })}
            />
          </Field>

          <Card title="Create a passkey" level={2} as="section">
            <p className="text-sm">
              Registering asks your device twice: once to create the passkey,
              then once to sign with it.
            </p>
            <p className="mt-4 text-sm leading-relaxed">
              MetaCensus creates a passkey for each contributor, used to
              attribute the data you contribute. It is stored on this device,
              not on our servers, so we cannot help you recover it if it is lost.
            </p>
            <p className="mt-4 text-sm font-medium">
              Before proceeding, please verify the following:
            </p>
            <ul className="mt-2 list-disc pl-5 text-sm">
              <li>I am using a secure computer that is not shared with others</li>
              <li>I am not using incognito or private mode in my browser</li>
            </ul>

            <Notice className="mt-6">
              I am responsible for keeping my passkey safe. If I lose it, I will
              not be able to contribute from this account, and the passkey
              cannot be recovered.
            </Notice>
            <Checkbox
              className="mt-4"
              label="I confirm that I have read and understood the information."
              disabled={!form.watch("email")}
              {...form.register("verify")}
            />
          </Card>

          <Button type="submit" disabled={isSubmitting || !form.watch("verify")}>
            Register
          </Button>

          <StatusLine
            state={isSubmitting ? "busy" : notice?.isError ? "failed" : "idle"}
          >
            {isSubmitting ? "Registering…" : notice?.text}
          </StatusLine>
        </form>
    </AuthShell>
  );
}
