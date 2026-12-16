import { useEffect, useId, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import type { ReportedForm } from "../../data/api-schema";
import { paperNamesOf } from "../../model/schemaDiagram";

const count = (cells: number) =>
  `${cells.toLocaleString("en-US")} ${cells === 1 ? "cell" : "cells"}`;

/** How long the popover waits to close once the pointer or focus has left. */
const CLOSE_DELAY_MS = 140;

/**
 * A label's reported forms: each printed spelling with its cell count and its
 * papers, a paper's title inline for one and a popover for several, opened by
 * hover or focus and held open by a click.
 */
export function ReportedForms({
  forms,
  paperTitles,
}: {
  forms: ReportedForm[] | undefined;
  paperTitles: Map<string, string>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // One popover is open at a time, so one heading id names it.
  const headingId = useId();
  const pinned = useRef<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(closeTimer.current ?? undefined), []);

  const show = (printed: string) => {
    clearTimeout(closeTimer.current ?? undefined);
    if (pinned.current !== printed) pinned.current = null;
    setOpen(printed);
  };
  const hideSoon = (printed: string) => {
    if (pinned.current === printed) return;
    clearTimeout(closeTimer.current ?? undefined);
    closeTimer.current = setTimeout(() => setOpen(null), CLOSE_DELAY_MS);
  };
  const pin = (printed: string) => {
    show(printed);
    pinned.current = printed;
  };
  const hide = () => {
    pinned.current = null;
    setOpen(null);
  };

  return (
    <div className="mt-3" data-testid="reported-forms">
      <h4 className="text-xs font-bold uppercase text-muted-foreground">
        Reported forms
      </h4>
      {forms === undefined ? (
        <p className="mt-1 text-sm text-muted-foreground">
          No cell of the results read carries this label.
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {forms.map((form) => {
            const papers = paperNamesOf(form.paperIds, paperTitles);
            const popoverOpen = open === form.printed;
            return (
              <li
                className="flex items-baseline gap-3 text-sm"
                data-form={form.printed}
                key={form.printed}
              >
                {form.printed === "" ? (
                  <span className="min-w-0 flex-1 text-muted-foreground">
                    printed form not recorded
                  </span>
                ) : (
                  <span className="min-w-0 flex-1 font-mono text-foreground [overflow-wrap:anywhere]">
                    {form.printed}
                  </span>
                )}
                {papers.length === 1 ? (
                  <span
                    className="max-w-[44%] shrink-0 truncate text-xs text-muted-foreground"
                    title={papers[0].title}
                  >
                    {papers[0].title}
                  </span>
                ) : (
                  <Popover.Root
                    open={popoverOpen}
                    onOpenChange={(next) => {
                      if (!next) hide();
                    }}
                  >
                    <Popover.Anchor asChild>
                      <button
                        aria-expanded={popoverOpen}
                        aria-haspopup="dialog"
                        className="shrink-0 cursor-pointer border-b border-dotted border-mc-ink-secondary bg-transparent p-0 text-xs text-foreground transition-colors hover:border-mc-blue-mid hover:text-mc-tint-blue-ink focus-visible:rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                        data-papers={form.printed}
                        type="button"
                        onBlur={() => hideSoon(form.printed)}
                        onClick={() => pin(form.printed)}
                        onFocus={() => show(form.printed)}
                        onMouseEnter={() => show(form.printed)}
                        onMouseLeave={() => hideSoon(form.printed)}
                      >
                        {`${papers.length} papers`}
                      </button>
                    </Popover.Anchor>
                    <Popover.Portal>
                      <Popover.Content
                        align="start"
                        aria-labelledby={headingId}
                        className="z-50 flex max-h-[var(--radix-popper-available-height)] w-[min(390px,calc(100vw-2rem))] flex-col rounded-lg border border-border bg-white p-4 text-left shadow-md outline-hidden"
                        collisionPadding={{ top: 72, right: 16, bottom: 96, left: 16 }}
                        side="bottom"
                        sideOffset={8}
                        onEscapeKeyDown={(event) => {
                          event.stopPropagation();
                          hide();
                        }}
                        onMouseEnter={() => show(form.printed)}
                        onMouseLeave={() => hideSoon(form.printed)}
                        onOpenAutoFocus={(event) => event.preventDefault()}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-mc-tint-blue-ink" id={headingId}>
                          Reported in {papers.length} papers
                        </p>
                        <ul className="mt-2 min-h-0 space-y-1 overflow-y-auto" data-testid="form-papers">
                          {papers.map((paper) => (
                            <li className="text-xs text-foreground" data-paper-id={paper.id} key={paper.id}>
                              {paper.title}
                            </li>
                          ))}
                        </ul>
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                )}
                <span className="shrink-0 text-xs text-muted-foreground">
                  {count(form.cells)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
