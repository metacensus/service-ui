import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AnalysisSandbox_Kind, type AnalysisSpec } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { Chat } from "../chat/Chat";
import { specMessages, type Messages } from "../chat/seam";
import { ChatThread } from "../chat/thread";
import { startTarget, type Sandbox } from "../entry/model";
import { analysesQuery } from "../entry/useExplorations";
import { useProposals } from "../proposals/useProposals";
import { useSpec, type SpecSource } from "../spec/useSpec";
import Canvas from "./Canvas";
import { ROLES } from "./roles";
import { kindOf, sandboxInView } from "./sandbox";
import type { SectionChat } from "./section";
import SandboxChip from "./SandboxChip";

/** An exploration's address: its spec's id once created, its sandbox until its first run. */
export const specTarget = (topicId: string, analysisSpecId: string, sandbox: Sandbox | undefined) =>
  ({
    to: "/topics/$topicId/topic-workbench/$analysisSpecId",
    params: { topicId, analysisSpecId },
    search: { sandbox },
  }) as const;

export type WorkbenchProps = { topicId: string; sandbox?: Sandbox } & (
  | { analysisSpecId: string }
  | { runId: string }
);

/** `messages` whose send first waits on `before`. */
const sendingAfter = (messages: Messages, before: () => Promise<unknown>): Messages => ({
  ...messages,
  send: async (message) => {
    await before();
    return messages.send(message);
  },
});

/** The Workbench: the chat with the agent on the left, open until the member
 *  folds it, and the member's canvas on the right. */
const Workbench = ({ topicId, sandbox: address, ...at }: WorkbenchProps) => {
  const navigate = useNavigate();
  const specId = "analysisSpecId" in at ? at.analysisSpecId : undefined;
  // The agent's session opens in the spec's sandbox, so a spec naming none takes the one in view before its first send.
  const nameSandbox = useRef<() => Promise<unknown>>(async () => {});
  const [chat] = useState(
    () =>
      new ChatThread(
        specId === undefined ? undefined : sendingAfter(specMessages(apiClient.unsigned, topicId, specId), () => nameSandbox.current()),
      ),
  );
  useEffect(() => {
    chat.open();
    return chat.close;
  }, [chat]);
  const [folded, setFolded] = useState(false);
  const source: SpecSource =
    "analysisSpecId" in at
      ? { topicId, analysisSpecId: at.analysisSpecId }
      : {
          topicId,
          runId: at.runId,
          sandbox: kindOf(address),
          onCreated: (spec: AnalysisSpec) => void navigate({ ...specTarget(topicId, spec.id, address), replace: true }),
        };
  const spec = useSpec(source);
  const proposals = useProposals(chat, spec);
  const analyses = useQuery(analysesQuery(topicId));
  const sandbox = sandboxInView(spec.latest?.sandbox, analyses.data ?? [], specId, address);
  /** Writes `chosen` into a spec that names no sandbox yet, held or saved. */
  const name = async (chosen: Sandbox | undefined) => {
    if (chosen && spec.content?.sandbox === AnalysisSandbox_Kind.Unspecified) await spec.write({ sandbox: kindOf(chosen) });
  };
  useEffect(() => {
    nameSandbox.current = () => name(sandbox);
  });

  const sectionChat: SectionChat = {
    fill: (text) => {
      setFolded(false);
      chat.fill(text);
    },
    explain: (quote) => {
      setFolded(false);
      void chat.explain(quote);
    },
  };

  const choose = (chosen: Sandbox) => {
    // A write that fails here is made again before the first send.
    name(chosen).catch(() => undefined);
    void navigate({
      ...("analysisSpecId" in at ? specTarget(topicId, at.analysisSpecId, chosen) : startTarget(topicId, at.runId, chosen)),
      replace: true,
    });
  };

  return (
    <div style={ROLES} className="flex h-[calc(100dvh-4rem)] min-h-[600px] border-y border-(--mc-hairline)">
      <Chat
        chat={chat}
        header={<SandboxChip sandbox={sandbox} onChoose={choose} />}
        folded={folded}
        onFoldedChange={setFolded}
        proposal={proposals.block}
      />
      <Canvas topicId={topicId} spec={spec} chat={sectionChat} chatFolded={folded} marks={proposals.marks} />
    </div>
  );
};

export default Workbench;
