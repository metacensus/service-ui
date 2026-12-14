import "@/features/pdf-reader";
import "@metacensus/library-ui/pdf.css";
import { Button, Excerpt, SplitView, StickyBar } from "@metacensus/library-ui";
import { PdfReader, type PdfAnchor, type PdfMark, type PdfSource } from "@metacensus/library-ui/pdf";
import { useMemo, useState } from "react";
import { ElementInput } from "./ElementInput";
import {
  citationId,
  cite,
  missing,
  quoteOf,
  setValues,
  uncite,
  valueOf,
  type ExtractionValue,
  type Protocol,
} from "./model";

type Props = {
  protocol: Protocol;
  /** The paper's uploaded PDF file. */
  source: PdfSource;
  values: ExtractionValue[];
  onChange: (values: ExtractionValue[]) => void;
  /** Who cites: the member, as each citation's producer. */
  producer: string;
  /** Sizes the workspace, whose panes scroll inside it. */
  className?: string;
};

/** A protocol's fields beside the paper's PDF. Selecting a passage offers to
 *  cite it for the field last focused; each citation is a mark in the PDF and
 *  an Excerpt under its field. */
export function ExtractionWorkspace({ protocol, source, values, onChange, producer, className }: Props) {
  const [focused, setFocused] = useState<string>();
  const [selection, setSelection] = useState<PdfAnchor | null>(null);
  const [current, setCurrent] = useState<string>();
  const [jump, setJump] = useState(0);

  const elements = useMemo(
    () => protocol.sections.flatMap((section) => section.elements),
    [protocol],
  );
  const field = elements.find((element) => element.elementId === focused);
  const unfilled = missing(protocol, values);

  // Each citation's mark, and the element it cites for.
  const [marks, citing] = useMemo(() => {
    const label = new Map(elements.map((element) => [element.elementId, element.label]));
    const citing = new Map<string, string>();
    const marks = values.flatMap(({ elementId, evidence }) =>
      evidence.map((anchor): PdfMark => {
        const id = citationId(elementId, anchor);
        citing.set(id, elementId);
        return { id, anchor, label: `${label.get(elementId)}: ${quoteOf(anchor) ?? ""}` };
      }),
    );
    return [marks, citing] as const;
  }, [values, elements]);

  const show = (mark: string) => {
    setCurrent(mark);
    setJump((n) => n + 1);
  };

  const citeSelection = () => {
    if (!selection || !field) return;
    onChange(
      cite(values, field.elementId, {
        ...selection,
        body: { producer, method: "select", time: new Date().toISOString() },
      }),
    );
    getSelection()?.removeAllRanges();
  };

  const form = (
    <form className="flex flex-col gap-8 p-4" onSubmit={(event) => event.preventDefault()}>
      {protocol.sections.map((section) => (
        <section key={section.sectionId} className="flex flex-col gap-6">
          <h2 className="text-lg font-bold">{section.title}</h2>
          {section.elements.map((element) => {
            const { elementId } = element;
            const value = valueOf(values, elementId);
            return (
              <div key={elementId} className="flex flex-col gap-3" onFocus={() => setFocused(elementId)}>
                <ElementInput
                  element={element}
                  values={value.values}
                  onChange={(strings) => onChange(setValues(values, elementId, strings))}
                />
                {value.evidence.map((anchor, index) => {
                  const id = citationId(elementId, anchor);
                  return (
                    <Excerpt key={id} place={{ id, source: anchor.target.source.sha256, anchor }}>
                      <div className="flex gap-2">
                        <Button type="button" variant="text" onClick={() => show(id)}>
                          Show in the PDF
                        </Button>
                        <Button
                          type="button"
                          variant="text"
                          onClick={() => onChange(uncite(values, elementId, index))}
                        >
                          Remove
                        </Button>
                      </div>
                    </Excerpt>
                  );
                })}
              </div>
            );
          })}
        </section>
      ))}
      <StickyBar side="bottom" className="flex flex-col gap-2">
        {selection && (
          <div className="flex flex-wrap items-center gap-3">
            {/* Pressing the button would otherwise clear the selection it cites. */}
            <Button
              type="button"
              disabled={!field}
              onMouseDown={(event) => event.preventDefault()}
              onClick={citeSelection}
            >
              Cite this passage
            </Button>
            <span>{field ? `for ${field.label}` : "Choose a field, then select the passage that supports it."}</span>
          </div>
        )}
        <p>
          {unfilled.length === 0
            ? "Every required field has a value."
            : `Required, with no value: ${unfilled.map((element) => element.label).join(", ")}.`}
        </p>
      </StickyBar>
    </form>
  );

  return (
    <SplitView
      className={className}
      start={form}
      end={
        <PdfReader
          source={source}
          marks={marks}
          current={current}
          target={current ? { mark: current } : undefined}
          jump={jump}
          onMarkActivate={(mark) => {
            setFocused(citing.get(mark));
            show(mark);
          }}
          onSelect={setSelection}
          className="h-full"
        />
      }
      startLabel="Protocol"
      endLabel="Paper"
      storageKey="extraction"
    />
  );
}
