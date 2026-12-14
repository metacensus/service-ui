import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { AnalysisSpec } from "@metacensus/library-api";
import { Chat } from "../chat/Chat";
import { appAgent, type Agent } from "../chat/seam";
import { ChatThread } from "../chat/thread";
import { startTarget, type Sandbox } from "../entry/model";
import { analysesQuery } from "../entry/useExplorations";
import { useProposals } from "../proposals/useProposals";
import { useSpec, type SpecSource } from "../spec/useSpec";
import Canvas from "./Canvas";
import { ROLES } from "./roles";
import { sandboxInView } from "./sandbox";
import type { SectionChat } from "./section";
import SandboxChip from "./SandboxChip";

/** An exploration's address: its spec's id once created, its sandbox until its first run. */
export const specTarget = (topicId: string, analysisSpecId: string, sandbox: Sandbox | undefined) =>
  ({
    to: "/topics/$topicId/topic-workbench/$analysisSpecId",
    params: { topicId, analysisSpecId },
    search: { sandbox },
  }) as const;

export type WorkbenchProps = { topicId: string; sandbox?: Sandbox; agent?: Agent } & (
  | { analysisSpecId: string }
  | { runId: string }
);

/** The Workbench: the chat with the agent on the left, open until the member
 *  folds it, and the member's canvas on the right. */
const Workbench = ({ topicId, sandbox: address, agent: given, ...at }: WorkbenchProps) => {
  const navigate = useNavigate();
  const [chat] = useState(() => new ChatThread(given ?? appAgent()));
  const [folded, setFolded] = useState(false);
  const source: SpecSource =
    "analysisSpecId" in at
      ? { topicId, analysisSpecId: at.analysisSpecId }
      : {
          topicId,
          runId: at.runId,
          onCreated: (spec: AnalysisSpec) => void navigate({ ...specTarget(topicId, spec.id, address), replace: true }),
        };
  const spec = useSpec(source);
  const proposals = useProposals(chat, spec);
  const analyses = useQuery(analysesQuery(topicId));
  const specId = "analysisSpecId" in at ? at.analysisSpecId : undefined;
  const sandbox = sandboxInView(analyses.data ?? [], specId, address);

  chat.spec = spec.view;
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

  const choose = (chosen: Sandbox) =>
    void navigate({
      ...("analysisSpecId" in at ? specTarget(topicId, at.analysisSpecId, chosen) : startTarget(topicId, at.runId, chosen)),
      replace: true,
    });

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
