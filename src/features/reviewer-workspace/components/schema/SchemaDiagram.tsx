"use client";

import { useEffect, useRef, useState } from "react";
import useIsomorphicLayoutEffect from "@/hooks/useIsomorphicLayoutEffect";
import { cn } from "@/lib/utils";
import {
  buildDiagramSections,
  buildFieldStatsView,
  type SchemaDiagramNode,
} from "../../model/schemaDiagram";
import {
  spaceSchemaFieldName,
  type SchemaExplorerModel,
} from "../../model/schemaView";
import type { SchemaGroup } from "../../types";
import type { ReportedForm } from "../../data/api-schema";
import { ReportedForms } from "./ReportedForms";

type SchemaDiagramProps = {
  groups: SchemaGroup[];
  /** The group open at first, by name. */
  initialGroup?: string | null;
  /** Each label's reported forms, by label key, over the results read so far. */
  forms?: Map<string, ReportedForm[]>;
  model: SchemaExplorerModel;
  /** Each paper's title, by paper id. */
  paperTitles: Map<string, string>;
  runId: string | null;
  topicId: string;
  /** Whether the run's vocabularies could not be read. */
  vocabulariesFailed?: boolean;
};

export function SchemaDiagram({ runId, ...props }: SchemaDiagramProps) {
  if (!runId) return null;
  return <SchemaDiagramBody key={runId} runId={runId} {...props} />;
}

function SchemaDiagramBody({
  groups,
  initialGroup = null,
  forms,
  model,
  paperTitles,
  runId,
  topicId,
  vocabulariesFailed = false,
}: Omit<SchemaDiagramProps, "runId"> & { runId: string }) {
  const [groupName, setGroupName] = useState<string | null>(initialGroup);
  const group = groups.find((entry) => entry.name === groupName) ?? null;
  const [nodeKey, setNodeKey] = useState<string | null>(null);
  const [top, setTop] = useState<number | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const diagramRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const sections = group ? buildDiagramSections(model, group, vocabulariesFailed) : [];
  const nodes = sections.flatMap((section) => section.nodes);
  const node = nodes.find((entry) => entry.key === nodeKey) ?? null;
  const labelNode = node?.kind === "label" ? node : null;
  const fieldView = node?.kind === "field" ? node.view : null;
  const fieldStats = fieldView
    ? buildFieldStatsView(fieldView, model.totals.papers)
    : null;

  const pickGroup = (next: string) => {
    setGroupName(next === groupName ? null : next);
    setNodeKey(null);
  };

  const pickNode = (next: SchemaDiagramNode) =>
    setNodeKey(next.key === nodeKey ? null : next.key);

  useIsomorphicLayoutEffect(() => {
    const measure = () => {
      const el = sectionRef.current;
      if (!el) return;
      setTop(Math.round(el.getBoundingClientRect().top + window.scrollY));
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => {
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const target = detailRef.current;
    if (!target) return;
    if (window.matchMedia("(min-width: 768px)").matches) return;
    target.scrollIntoView({ block: "nearest" });
  }, [nodeKey]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setNodeKey(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const redraw = () =>
      drawDiagramLinks(diagramRef.current, svgRef.current);
    redraw();
    window.addEventListener("resize", redraw);
    return () => window.removeEventListener("resize", redraw);
  });

  return (
    <section
      aria-label="Schema diagram"
      className="mt-6 flex flex-col rounded-[10px] border border-border bg-white shadow-sm"
      data-testid="schema-diagram"
      ref={sectionRef}
      style={
        top === null ? undefined : { minHeight: `calc(100dvh - ${top}px)` }
      }
    >
      <div
        className="relative isolate grid flex-1 content-start grid-cols-1 items-start gap-4 px-[18px] py-5 md:grid-cols-[minmax(0,140px)_minmax(0,320px)_minmax(0,1fr)] md:gap-[26px] md:p-6 min-[1051px]:grid-cols-[minmax(0,154px)_minmax(0,390px)_minmax(0,1fr)] min-[1051px]:gap-[50px] min-[1051px]:py-[35px] min-[1051px]:pl-[34px] min-[1051px]:pr-[30px]"
        data-testid="schema-diagram-grid"
        ref={diagramRef}
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
          data-testid="normalization-links"
          ref={svgRef}
        />
        <div className="relative z-10 flex flex-row flex-wrap gap-2.5 md:flex-col md:gap-[13px] md:pt-1.5">
          {groups.map(({ name, title, depth }) => (
            <button
              aria-pressed={groupName === name}
              className={cn(
                "flex min-h-[60px] items-center justify-center rounded-[10px] border px-2 py-2.5 text-center text-sm font-semibold leading-[1.5] text-foreground shadow-sm transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:px-4 md:py-3",
                groupName === name
                  ? "border-current bg-mc-tint-blue-fill text-mc-tint-blue-ink"
                  : "border-border bg-white hover:border-mc-blue-mid"
              )}
              data-group={name}
              key={name}
              style={{ marginLeft: `${depth}rem` }}
              type="button"
              onClick={() => pickGroup(name)}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="relative z-10 md:pt-1.5">
          {!group ? null : (
            <>
              {sections.map((section, sectionIndex) => (
              <div key={section.title}>
                <h3
                  className={cn(
                    "text-[11px] font-semibold uppercase leading-[1.2] tracking-[0.06em] text-muted-foreground",
                    sectionIndex === 0 ? "mt-0" : "mt-[15px] md:mt-5"
                  )}
                >
                  {section.title}
                </h3>
                {(section.parts ?? [{ title: null, nodes: section.nodes }]).map(
                  (part) => (
                    <div key={part.title ?? section.title}>
                      {part.title !== null && (
                        <h4 className="relative mt-3 w-fit bg-white pr-2 text-xs font-semibold text-foreground md:mt-4">
                          {part.title}
                        </h4>
                      )}
                      {part.nodes.length > 0 && (
                      <div className="mt-[5px] grid grid-cols-2 gap-2 md:mt-2.5 md:gap-[13px]">
                        {part.nodes.map((entry) =>
                          entry.kind === "label" ? (
                            <button
                              aria-pressed={entry.key === nodeKey}
                              className={cn(
                                "flex min-h-[60px] w-full items-center justify-center rounded-[10px] border px-2 py-2.5 text-center font-mono text-[13px] font-semibold leading-[1.5] shadow-sm transition-colors [overflow-wrap:anywhere] focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:px-4 md:py-3",
                                entry.key === nodeKey
                                  ? "border-current bg-mc-tint-blue-fill text-mc-tint-blue-ink"
                                  : "border-border bg-white text-foreground hover:border-mc-blue-mid"
                              )}
                              data-label={entry.key}
                              key={entry.key}
                              type="button"
                              onClick={() => pickNode(entry)}
                            >
                              {entry.label}
                            </button>
                          ) : (
                            <button
                              aria-label={spaceSchemaFieldName(entry.view.name)}
                              aria-pressed={entry.key === nodeKey}
                              className={cn(
                                "flex min-h-[60px] w-full items-center justify-center rounded-[10px] border px-2 py-2.5 text-center font-mono text-[11px] font-medium leading-[1.35] shadow-sm transition-colors [overflow-wrap:normal] focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring md:px-4 md:py-3",
                                entry.key === nodeKey
                                  ? "border-current bg-mc-tint-blue-fill text-mc-tint-blue-ink"
                                  : "border-border bg-white text-foreground hover:border-mc-blue-mid"
                              )}
                              data-field={entry.view.name}
                              key={entry.key}
                              type="button"
                              onClick={() => pickNode(entry)}
                            >
                              {spaceSchemaFieldName(entry.view.name)}
                            </button>
                          )
                        )}
                      </div>
                      )}
                    </div>
                  )
                )}
              </div>
              ))}
            </>
          )}
        </div>
        <div className="relative z-10 scroll-mb-32 md:pl-1.5" ref={detailRef}>
          {labelNode && (
            <div
              className="max-w-[600px] rounded-[10px] border border-border bg-white px-5 py-[17px] shadow-sm"
              data-detail
              data-testid="schema-label-detail"
            >
              <p className="text-[11px] font-normal uppercase tracking-[0.06em] text-muted-foreground">
                {`Standardized label · ${labelNode.vocabulary}`}
              </p>
              <p className="mt-2 font-mono text-[15px] font-bold text-foreground [overflow-wrap:anywhere]">
                {labelNode.label}
              </p>
              <dl className="mt-3 text-sm">
                <dt className="text-xs font-bold uppercase text-muted-foreground">
                  Id
                </dt>
                <dd className="font-mono text-foreground [overflow-wrap:anywhere]">
                  {labelNode.id}
                </dd>
              </dl>
              <ReportedForms
                forms={forms?.get(labelNode.key)}
                key={labelNode.key}
                label={labelNode}
                paperTitles={paperTitles}
                runId={runId}
                topicId={topicId}
              />
            </div>
          )}
          {fieldStats && (
            <div
              className="max-w-[600px] rounded-[10px] border border-border bg-white px-5 py-[17px] shadow-sm"
              data-detail
              data-testid="schema-field-stats"
            >
              <p className="text-[11px] font-normal uppercase tracking-[0.06em] text-muted-foreground">
                {`Schema field · ${fieldStats.type}`}
              </p>
              <p className="mt-2 font-mono text-[15px] font-bold text-foreground [overflow-wrap:anywhere]">
                {fieldView ? spaceSchemaFieldName(fieldView.name) : null}
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                {([
                  ["Fill rate", fieldStats.fillRate],
                  ["Papers populating", fieldStats.papersPopulating],
                  ["Distinct values", fieldStats.distinctValues],
                ] as const).map(([term, value]) => (
                  <div key={term}>
                    <dt className="text-xs font-bold uppercase text-muted-foreground">
                      {term}
                    </dt>
                    <dd className="text-foreground">{value}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-xs font-bold uppercase text-muted-foreground">
                    Top values
                  </dt>
                  <dd>
                    <ul className="mt-1 space-y-1">
                      {fieldStats.topValues.map(
                        (value) => (
                          <li
                            className="flex items-baseline justify-between gap-2 text-xs"
                            key={value.value}
                          >
                            <span className="truncate font-mono text-foreground" title={value.value}>
                              {value.value}
                            </span>
                            <span className="shrink-0 text-muted-foreground">
                              {value.formattedCount}
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function drawDiagramLinks(
  diagram: HTMLDivElement | null,
  svg: SVGSVGElement | null
): void {
  if (!diagram || !svg) return;
  svg.replaceChildren();
  const box = diagram.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  svg.setAttribute("width", String(box.width));
  svg.setAttribute("height", String(box.height));
  const groupButton = diagram.querySelector(
    'button[data-group][aria-pressed="true"]'
  );
  if (!groupButton) return;
  const paths: SVGPathElement[] = [];
  const link = (
    from: Element,
    to: { left: number; top: number; height: number },
    state: LinkState
  ) => paths.push(makePath(box, from.getBoundingClientRect(), to, state));

  const selectedNode = diagram.querySelector(
    'button[data-label][aria-pressed="true"], button[data-field][aria-pressed="true"]'
  );
  const nodes = diagram.querySelectorAll<HTMLElement>(
    "button[data-label], button[data-field]"
  );
  for (const node of nodes) {
    if (node.offsetParent === null) continue;
    link(
      groupButton,
      node.getBoundingClientRect(),
      linkState(node, selectedNode)
    );
  }
  const detail = diagram.querySelector("[data-detail]");
  if (selectedNode && detail) {
    const card = detail.getBoundingClientRect();
    const title = detail.querySelector("p")?.getBoundingClientRect() ?? card;
    link(
      selectedNode,
      { left: card.left, top: title.top, height: title.height },
      "active"
    );
  }
  paths.sort(
    (a, b) =>
      Number(a.hasAttribute("data-active")) -
      Number(b.hasAttribute("data-active"))
  );
  svg.append(...paths);
}

type LinkState = "active" | "dimmed" | "idle";
const LINK_STROKE = {
  active: ["var(--mc-blue-bold)", 2],
  dimmed: ["var(--mc-blue-tint)", 1.2],
  idle: ["var(--mc-blue-mid)", 1.2],
} as const;
const linkState = (el: Element, selected: Element | null): LinkState =>
  el === selected ? "active" : selected ? "dimmed" : "idle";

function makePath(
  box: DOMRect,
  from: DOMRect,
  to: { left: number; top: number; height: number },
  state: LinkState
): SVGPathElement {
  const x1 = from.right - box.left;
  const y1 = from.top - box.top + from.height / 2;
  const x2 = to.left - box.left;
  const y2 = to.top - box.top + to.height / 2;
  const [stroke, width] = LINK_STROKE[state];
  const dx = Math.max(28, (x2 - x1) * 0.45);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
  );
  path.style.stroke = stroke;
  path.setAttribute("stroke-width", String(width));
  path.setAttribute("fill", "none");
  if (state === "active") path.setAttribute("data-active", "true");
  return path;
}
