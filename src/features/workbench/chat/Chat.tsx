import { useSyncExternalStore, type ReactNode } from "react";
import { ChatBlock, ChatMessage, ChatPane } from "../shell/ChatPane";
import { SUGGESTIONS, type ChatThread, type Entry } from "./thread";

export const AGENT_NAME = "Stats agent";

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
  chat,
  header,
  folded,
  onFoldedChange,
}: {
  chat: ChatThread;
  header: ReactNode;
  folded: boolean;
  onFoldedChange: (folded: boolean) => void;
}) {
  const { thread, composer } = useSyncExternalStore(chat.subscribe, chat.getState);
  return (
    <ChatPane
      title={AGENT_NAME}
      header={header}
      folded={folded}
      onFoldedChange={onFoldedChange}
      suggestions={thread.length === 0 ? SUGGESTIONS : []}
      onSuggestion={(text) => void chat.send(text)}
      composer={{ label: "Message the agent", value: composer, onChange: chat.fill, onSend: () => void chat.send(composer) }}
    >
      {thread.map((entry, i) => (
        <EntryView key={i} entry={entry} />
      ))}
    </ChatPane>
  );
}
