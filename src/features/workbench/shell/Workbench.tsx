import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { AnalysisSpec } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import { Chat } from "../chat/Chat";
import { specMessages } from "../chat/seam";
import { ChatThread } from "../chat/thread";
import { startTarget, type Sandbox } from "../entry/model";
import { analysesQuery } from "../entry/useExplorations";
import { useProposals } from "../proposals/useProposals";
import { useShelf } from "../shelf/useShelf";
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

export type WorkbenchProps = { topicId: string; sandbox?: Sandbox } & (
  | { analysisSpecId: string }
  | { runId: string }
);

/** The Workbench: the chat with the agent on the left, open until the member
 *  folds it, and the member's canvas on the right. */
const Workbench = ({ topicId, sandbox: address, ...at }: WorkbenchProps) => {
  const navigate = useNavigate();
  const specId = "analysisSpecId" in at ? at.analysisSpecId : undefined;
  const [chat] = useState(() => new ChatThread(specId === undefined ? undefined : specMessages(apiClient.unsigned, topicId, specId)));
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
          onCreated: (spec: AnalysisSpec) => void navigate({ ...specTarget(topicId, spec.id, address), replace: true }),
        };
  const spec = useSpec(source);
  const analyses = useQuery(analysesQuery(topicId));
  const sandbox = sandboxInView(analyses.data ?? [], specId, address);
  // Two results are compared at once, or three while the chat is folded.
  const shelf = useShelf(topicId, spec.latest?.id, folded ? 3 : 2);
  const proposals = useProposals(chat, spec, { sandbox, onStarted: shelf.add });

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
      <Canvas topicId={topicId} spec={spec} chat={sectionChat} shelf={shelf} marks={proposals.marks} />
    </div>
  );
};

export default Workbench;
