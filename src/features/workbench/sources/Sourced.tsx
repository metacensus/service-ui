import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Analysis } from "@metacensus/library-api";
import { Popover } from "@metacensus/library-ui";
import { pulse } from "../chat/focused";
import type { SectionChat, SourceSlot } from "../shell/section";
import { useSourceData, type SourceData } from "./data";
import { FocusMode } from "./FocusMode";
import { quoteOf, soughtOf, sourceOf, type Printed, type Source } from "./model";
import { SourceCard } from "./SourceCard";
import "./sources.css";

// stand-in: library-ui#613
/** Popover's content as its React Aria dialog calls a function child, with
 *  the close the overlay review is to give it, so an action inside can close it. */
const closing = (content: (close: () => void) => ReactNode) => (({ close }: { close: () => void }) => content(close)) as unknown as ReactNode;

type SourcedProps = {
  source: Source | undefined;
  data: SourceData;
  chat: SectionChat;
  /** Called as the member reaches the value, by pointer or focus, so its source is read before it opens. */
  onReach: () => void;
  children: ReactNode;
};

/** A sourced value: a trigger, the value as its section draws it, that opens
 *  its source anchored to it, and its passage in focus mode, which sits in
 *  the body since a section may draw the value inside a paragraph. Until the
 *  source is read, the trigger names no quote and the popover says it is reading. */
function Sourced({ source, data, chat, onReach, children }: SourcedProps) {
  const element = useRef<HTMLSpanElement>(null);
  const [passage, setPassage] = useState<Printed>();
  const [open, setOpen] = useState(false);
  const quote = source && quoteOf(source, data.name);
  // The passage opens from the popover, which is gone once it closes, so focus returns to the value.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) element.current?.querySelector("button")?.focus();
    wasOpen.current = open;
  }, [open]);
  return (
    <span
      ref={element}
      data-wb-source=""
      data-wb-element={quote?.element}
      data-wb-text={quote?.text}
      onPointerEnter={onReach}
      onFocus={onReach}
    >
      <Popover trigger={children} variant="text" className="max-w-[min(26rem,100vw-2rem)]">
        {closing((close) =>
          !source || !quote ? (
            <p className="p-3 text-sm">Reading where this value comes from.</p>
          ) : (
            <SourceCard
              source={source}
              name={data.name}
              onOpenPassage={(printed) => {
                close();
                setPassage(printed);
                setOpen(true);
              }}
              onExplain={() => {
                close();
                if (element.current) pulse(element.current);
                chat.explain(quote);
              }}
            />
          ),
        )}
      </Popover>
      {passage &&
        source &&
        createPortal(
          <FocusMode
            open={open}
            onClose={() => setOpen(false)}
            printed={passage}
            study={data.name(passage.paperId)}
            file={data.fileOf(passage.paperId)}
            sought={soughtOf(source, passage)}
          />,
          document.body,
        )}
    </span>
  );
}

/** The canvas's source slot: each value a section draws through it opens its
 *  source. What sources resolve against is read once the member first
 *  reaches one, so a canvas never opened to its sources reads nothing more. */
export function useSources(topicId: string, runId: string | undefined, schemaVersion: string | undefined, analysis: Analysis | undefined, chat: SectionChat): SourceSlot {
  const [wanted, setWanted] = useState(false);
  const data = useSourceData(topicId, runId, schemaVersion, analysis, wanted);
  return ({ reference, children }) => (
    <Sourced source={sourceOf(reference, data)} data={data} chat={chat} onReach={() => setWanted(true)}>
      {children}
    </Sourced>
  );
}
