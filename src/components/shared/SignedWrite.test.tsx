import { ApiError, Vote_Position, type VoteRecord } from "@metacensus/library-api";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CreateMetaAnalysisQuestion from "@/components/forms/CreateMetaAnalysisQuestion/CreateMetaAnalysisQuestion";
import { ProposeStatementDialog } from "@/features/consensus-statements/ProposeStatementDialog";
import { VoteDialog } from "@/features/consensus-statements/VoteDialog";
import { ProtocolEditor } from "@/features/protocol/components/ProtocolEditor";
import { newProtocol } from "@/features/protocol/model/protocol";
import { CreateTopicDialog } from "@/features/topics/components/CreateTopicDialog";
import { canSignQuery } from "@/hooks/useCanSign";
import { PasskeyError, passkeyReasons } from "@/lib/passkey";
import queryClient from "@/lib/queryClient";
import type { Prop } from "../../../types/Prop";
import { SignPrompt, SigningUnsetNotice, signedWriteError } from "./SignedWrite";

/** As the markup escapes it. */
const READ_ONLY = "Signing isn&#x27;t set up on this device.";

/** Renders `node` once the device's signing has been read as `canSign`, or while it is still loading. */
function renderOn(canSign: boolean | undefined, node: ReactNode): string {
  queryClient.clear();
  if (canSign !== undefined) queryClient.setQueryData(canSignQuery.queryKey, canSign);
  return renderToStaticMarkup(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

const submitDisabled = (html: string) => /<button[^>]*type="submit"[^>]*disabled=""/.test(html);

describe("SignPrompt", () => {
  it.each([
    ["can sign", true],
    ["is still being read", undefined],
  ])("names the record its prompt signs when the device %s", (_, canSign) => {
    const html = renderOn(canSign, <SignPrompt signing="the topic" />);
    expect(html).toContain("Signing the topic.");
    expect(html).not.toContain(READ_ONLY);
  });

  it("says nothing while no prompt is up", () => {
    expect(renderOn(true, <SignPrompt />)).toMatch(/^<p role="status"[^>]*><\/p>$/);
  });

  it("says signing isn't set up when the device can't sign", () => {
    const html = renderOn(false, <SignPrompt signing="the topic" />);
    expect(html).toContain(READ_ONLY);
    expect(html).not.toContain("Signing the topic");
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
    ["save a protocol", <ProtocolEditor topicId="t" initial={newProtocol("t")} exists={false} onDone={noop} />],
  ])("%s is disabled only on a device that can't sign", (_, control) => {
    expect(submitDisabled(renderOn(false, control))).toBe(true);
    expect(submitDisabled(renderOn(true, control))).toBe(false);
    expect(submitDisabled(renderOn(undefined, control))).toBe(false);
  });
});

describe("SigningUnsetNotice", () => {
  it("says signing isn't set up, and the way out, when the device can't sign", () => {
    const html = renderOn(false, <SigningUnsetNotice />);
    expect(html).toContain(READ_ONLY);
    expect(html).toContain("Use a passkey");
  });

  it.each([
    ["can sign", true],
    ["is still being read", undefined],
  ])("renders nothing when the device %s", (_, canSign) => {
    expect(renderOn(canSign, <SigningUnsetNotice />)).toBe("");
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
