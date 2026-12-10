import { PasskeyError } from "@/lib/passkey";
import { ApiError } from "@metacensus/api";

/** Every write is signed, so each is its own passkey prompt. */
export const SignPrompt = ({ action }: { action: string }) => (
  <p className="text-xs text-muted-foreground">
    {action} asks your device for Face ID, Touch ID or your PIN.
  </p>
);

export function signedWriteNotice(error: unknown, action: "register" | "save") {
  const registering = action === "register";
  if (error instanceof PasskeyError) {
    if (error.reason === "cancelled") {
      const retry = registering ? "Select Register to try again." : "Try again.";
      return { text: `The passkey prompt didn't finish. ${retry}`, isError: false };
    }
    if (error.reason === "unsupported") {
      const verb = registering ? "create" : "use";
      return {
        text: `This browser can't ${verb} a passkey. Update it to Safari 18.2 or Chrome 140 or later, or use another browser.`,
        isError: true,
      };
    }
    return {
      text: registering ? "Your device couldn't create or use a passkey." : "Your device couldn't use its passkey.",
      isError: true,
    };
  }
  if (error instanceof ApiError) {
    const task = registering ? "create your account" : "save this";
    return { text: `We couldn't ${task}. Check your details and try again.`, isError: true };
  }
  return {
    text: error instanceof Error ? error.message : "There was a problem with your request.",
    isError: true,
  };
}

export function signedWriteError(error: unknown): string {
  return signedWriteNotice(error, "save").text;
}
