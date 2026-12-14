import { useState, type ReactNode } from "react";
import type { SpecView } from "../spec/model";
import { ChatBlock, ChatMessage, ChatPane } from "../shell/ChatPane";
import type { Agent } from "./seam";
import { SUGGESTIONS, withReplies, type Entry } from "./thread";

export const AGENT_NAME = "Stats agent";

const NO_ANSWER = "The agent could not answer. Send your message again.";

const EntryView = ({ entry }: { entry: Entry }) => {
  if (entry.from === "member") return <ChatMessage from="member">{entry.text}</ChatMessage>;
  const { reply } = entry;
  switch (reply.kind) {
    case "text":
      return <ChatMessage from="agent">{reply.text}</ChatMessage>;
    case "proposal":
      return (
        <ChatBlock edge="agent" label="Proposal">
          <p className="font-semibold">Proposal</p>
          <p>{reply.effect}</p>
        </ChatBlock>
      );
    case "explanation":
      return (
        <ChatMessage from="agent">
          <blockquote className="mb-2 border-l-2 border-(--mc-hairline) pl-2">
            <span className="sr-only">{reply.quote.element}: </span>
            {reply.quote.text}
          </blockquote>
          {reply.text}
        </ChatMessage>
      );
  }
};

/** The chat with the agent, over the seam: the thread starts empty and the agent answers only what the member sends. */
export function Chat({
  agent,
  spec,
  header,
  folded,
  onFoldedChange,
}: {
  agent: Agent;
  spec: SpecView | undefined;
  header: ReactNode;
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
}) {
  const [thread, setThread] = useState<Entry[]>([]);
  const [composer, setComposer] = useState("");

  const send = async (message: string) => {
    const text = message.trim();
    if (!text) return;
    setComposer("");
    setThread((entries) => [...entries, { from: "member", text }]);
    const replies = await agent.reply({ text }, { spec }).catch(() => [{ kind: "text", text: NO_ANSWER } as const]);
    const { fill } = withReplies([], replies);
    setThread((entries) => withReplies(entries, replies).thread);
    if (fill !== undefined) setComposer(fill);
  };

  return (
    <ChatPane
      title={AGENT_NAME}
      header={header}
      folded={folded}
      onFoldedChange={onFoldedChange}
      suggestions={thread.length === 0 ? SUGGESTIONS : []}
      onSuggestion={(text) => void send(text)}
      composer={{ label: "Message the agent", value: composer, onChange: setComposer, onSend: () => void send(composer) }}
    >
      {thread.map((entry, i) => (
        <EntryView key={i} entry={entry} />
      ))}
    </ChatPane>
  );
}
