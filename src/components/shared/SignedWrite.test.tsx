import { ApiError, Vote_Position, type VoteRecord } from "@metacensus/library-api";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CreateMetaAnalysisQuestion from "@/components/forms/CreateMetaAnalysisQuestion/CreateMetaAnalysisQuestion";
import { ProposeStatementDialog } from "@/features/consensus-statements/ProposeStatementDialog";
import { VoteDialog } from "@/features/consensus-statements/VoteDialog";
import { CreateTopicDialog } from "@/features/topics/components/CreateTopicDialog";
import { canSignQuery } from "@/hooks/useCanSign";
import { PasskeyError, passkeyCeremony, passkeyReasons } from "@/lib/passkey";
import { setSigningPhase, type SigningPhase } from "@/lib/signingActivity";
import { explained, HINT_SIGNATURES, noteSignature } from "@/lib/signingMemory";
import queryClient from "@/lib/queryClient";
import type { Prop } from "../../../types/Prop";
import { askingLine, isChoice, KeyStatus, saveFailure, SignPrompt, signedWriteError, signsProps } from "./SignedWrite";

/** Renders `node` once the device's signing has been read as `canSign`, or while it is still loading. */
function renderOn(canSign: boolean | undefined, node: ReactNode): string {
  queryClient.clear();
  if (canSign !== undefined) queryClient.setQueryData(canSignQuery.queryKey, canSign);
  return renderToStaticMarkup(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

const fakeStorage = (): Storage => {
  const items = new Map<string, string>();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) } as Storage;
};

const submitDisabled = (html: string) => /<button[^>]*type="submit"[^>]*aria-disabled="true"/.test(html);

/** Renders the line with the device's signing read as able, and the signing in `phase`. */
function line(props: Partial<ComponentProps<typeof SignPrompt>>, phase: SigningPhase = "idle"): string {
  setSigningPhase(phase);
  return renderOn(true, <SignPrompt signing="the statement" {...props} />);
}

/** A press of a `signs` button, as far as signsProps reads it. */
function press(onClick: () => void, options: Parameters<typeof signsProps>[2]) {
  const prevented = vi.fn();
  const submit = vi.fn();
  const target = { type: "submit", form: { requestSubmit: submit }, isConnected: true };
  signsProps(true, onClick, options).onClick({ preventDefault: prevented, currentTarget: target } as never);
  return { prevented, submit };
}

describe("SignPrompt", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: fakeStorage() });
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setSigningPhase("idle");
  });

  it("says what to do while the device asks", () => {
    expect(line({ pending: true }, "waiting")).toContain("Waiting for your passkey: confirm on this device.");
  });

  it("says the signature was made while the save runs", () => {
    expect(line({ pending: true }, "signed")).toContain("Signed. Saving the statement…");
  });

  it("reads a cancel as the member's choice, not an error", () => {
    const html = line({ error: new PasskeyError("cancelled") });
    expect(html).toContain("Not signed. Nothing was saved, and your text is kept.");
    expect(isChoice(new PasskeyError("cancelled"))).toBe(true);
    expect(isChoice(new PasskeyError("failed"))).toBe(false);
  });

  it("reads a timeout the way it reads a cancel, as the browser reports both alike", async () => {
    vi.stubGlobal("navigator", { credentials: {} });
    const timeout = await passkeyCeremony(() => Promise.reject(new DOMException("timed out", "NotAllowedError"))).catch(
      (error: unknown) => error
    );
    expect(isChoice(timeout)).toBe(true);
    expect(line({ error: timeout })).toContain("Not signed. Nothing was saved, and your text is kept.");
  });

  it("does not call a failure the member's choice", () => {
    expect(line({ error: new PasskeyError("failed") })).not.toContain("Not signed");
  });

  it("hints what the device will ask for a member's first three signatures, then goes quiet", () => {
    expect(line({})).toContain("Your device will ask for your fingerprint, face or PIN.");
    for (let i = 0; i < HINT_SIGNATURES; i++) noteSignature();
    expect(line({})).not.toContain("fingerprint");
    expect(line({})).toMatch(/<p role="status"[^>]*><\/p>/);
  });

  it("says every time that a press asks the device more than once", () => {
    const asks = ["the topic", "its question"];
    expect(line({ asks })).toContain(
      "Your device will ask for your fingerprint, face or PIN twice: once for the topic, once for its question."
    );
    for (let i = 0; i < HINT_SIGNATURES; i++) noteSignature();
    expect(line({ asks })).toContain("Asks for your passkey twice.");
  });

  it("counts a press of equal parts", () => {
    expect(askingLine({ count: 3, each: "paper" }, 5)).toBe("Asks for your passkey 3 times.");
  });

  it("says nothing of the prompt on a device that can't sign", () => {
    setSigningPhase("idle");
    expect(renderOn(false, <SignPrompt signing="the statement" asks={["a", "b"]} />)).toMatch(/<p[^>]*><\/p>/);
  });
});

describe("signsProps", () => {
  beforeEach(() => vi.stubGlobal("window", { localStorage: fakeStorage() }));
  afterEach(() => vi.unstubAllGlobals());

  it("explains the first press that signs a record before the device asks, and only once", () => {
    const onClick = vi.fn();
    const first = press(onClick, { signing: "the vote" });
    expect(first.prevented).toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    expect(explained()).toBe(true);

    const second = press(onClick, { signing: "the vote" });
    expect(second.prevented).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does not explain a press that names no record", () => {
    const onClick = vi.fn();
    press(onClick, {});
    expect(onClick).toHaveBeenCalledOnce();
    expect(explained()).toBe(false);
  });

  it("keeps the button's colour and label while it waits, and ignores the press", () => {
    const onClick = vi.fn();
    const props = signsProps(true, onClick, { busy: true, signing: "the vote" });
    expect(props["aria-busy"]).toBe(true);
    expect(props).not.toHaveProperty("disabled");
    const prevented = vi.fn();
    props.onClick({ preventDefault: prevented } as never);
    expect(prevented).toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("works when the browser's storage is blocked", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new DOMException("denied", "SecurityError");
      },
    });
    const onClick = vi.fn();
    expect(() => press(onClick, { signing: "the vote" })).not.toThrow();
    press(onClick, { signing: "the vote" });
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("saveFailure", () => {
  it("names what was not saved and that the text is kept, when the signature was made", () => {
    const text = saveFailure(new ApiError("POST", "/topic", 400, "pq: violates constraint"), "the statement");
    expect(text).toBe(
      "Your signature was made, but the statement was not saved. Your text is kept. Check your details and try again."
    );
  });

  it("gives the device's reason when it never signed", () => {
    expect(saveFailure(new PasskeyError("failed"), "your vote", "your choice")).toBe(
      `Your vote was not saved: ${passkeyReasons.failed} Your choice is kept.`
    );
  });
});

describe("signed write controls", () => {
  const noop = () => {};
  it.each([
    ["create topic", <CreateTopicDialog open onClose={noop} />],
    ["propose a statement", <ProposeStatementDialog open onClose={noop} topicId="t" topicName="T" />],
    ["propose a question", <CreateMetaAnalysisQuestion topicId="t" setDrawerOpen={noop} />],
    [
      "cast a vote",
      <VoteDialog
        open
        onClose={noop}
        topicId="t"
        statement={{ id: "p", description: "S" } as Prop}
        userId="u"
        mine={{ position: Vote_Position.For, explanation: "" } as VoteRecord}
      />,
    ],
  ])("%s is disabled only on a device that can't sign", (_, control) => {
    expect(submitDisabled(renderOn(false, control))).toBe(true);
    expect(submitDisabled(renderOn(true, control))).toBe(false);
    expect(submitDisabled(renderOn(undefined, control))).toBe(false);
  });
});

describe("KeyStatus", () => {
  it("is unset when the device can't sign", () => {
    expect(renderOn(false, <KeyStatus />)).toContain('data-state="unset"');
  });

  it("says the key is set up when the device can sign", () => {
    const html = renderOn(true, <KeyStatus />);
    expect(html).toContain('data-state="ready"');
    expect(html).not.toContain("Signing with another device");
  });

  it("says another device signs when the session's key is another device's", () => {
    queryClient.clear();
    queryClient.setQueryData(canSignQuery.queryKey, true);
    queryClient.setQueryData(["session-key"], { credentialId: new ArrayBuffer(1), publicKey: "k", otherDevice: true });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <KeyStatus />
      </QueryClientProvider>
    );

    expect(html).toContain('data-state="ready"');
    expect(html).toContain("Signing with another device");
  });

  it("claims nothing while the device's signing is still being read", () => {
    expect(renderOn(undefined, <KeyStatus />)).toBe("");
  });
});

describe("signedWriteError", () => {
  it.each(Object.entries(passkeyReasons))("says a %s passkey in the shared words", (reason, text) => {
    expect(signedWriteError(new PasskeyError(reason as keyof typeof passkeyReasons))).toBe(text);
  });

  it("does not show the server's body", () => {
    const error = new ApiError("POST", "/topic", 400, "pq: violates constraint");
    expect(signedWriteError(error)).not.toContain("pq:");
  });
});
