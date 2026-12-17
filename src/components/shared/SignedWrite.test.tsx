import { ApiError, Vote_Position, type VoteRecord } from "@metacensus/library-api";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CreateMetaAnalysisQuestion from "@/components/forms/CreateMetaAnalysisQuestion/CreateMetaAnalysisQuestion";
import { ProposeStatementDialog } from "@/features/consensus-statements/ProposeStatementDialog";
import { VoteDialog } from "@/features/consensus-statements/VoteDialog";
import { CreateTopicDialog } from "@/features/topics/components/CreateTopicDialog";
import { canSignQuery } from "@/hooks/useCanSign";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import type { Prop } from "../../../types/Prop";
import { KeyStatus, SignPrompt, signedWriteError } from "./SignedWrite";

/** Renders `node` once the device's signing has been read as `canSign`, or while it is still loading. */
function renderOn(canSign: boolean | undefined, node: ReactNode): string {
  queryClient.clear();
  if (canSign !== undefined) queryClient.setQueryData(canSignQuery.queryKey, canSign);
  return renderToStaticMarkup(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

const submitDisabled = (html: string) => /<button[^>]*type="submit"[^>]*aria-disabled="true"/.test(html);

describe("SignPrompt", () => {
  it("names the record its prompt signs", () => {
    expect(renderToStaticMarkup(<SignPrompt signing="the topic" />)).toContain("Signing the topic.");
  });

  it("says nothing while no prompt is up", () => {
    expect(renderToStaticMarkup(<SignPrompt />)).toMatch(/^<p role="status"[^>]*><\/p>$/);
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
