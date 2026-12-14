import { useQuery } from "@tanstack/react-query";
import { Analysis_Status, type Analysis, type AnalysisSpec, type AnalysisStudyEstimate } from "@metacensus/library-api";
import { DataTable, Notice, Prose, StatusChip, Tabs, type DataTableColumn } from "@metacensus/library-ui";
import { apiClient } from "@/lib/apiClient";
import { papersQuery } from "@/features/papers/data/papers";
import { useUsers } from "@/features/members";
import { retryUnlessRefused } from "../entry/useDataSets";
import { Section, type SectionProps } from "../shell/section";
import type { ShelfState } from "../shelf/useShelf";
import { ForestPlot, forestScale, type ForestEstimate, type ForestRow } from "./ForestPlot";
import { Headline } from "./Headline";
import {
  AFTER_RESULT_SEEN,
  CAUTIONS,
  MEASURES,
  NOT_POOLABLE,
  cellText,
  findingsOf,
  formatNumber,
  modelOf,
  reading,
  resolve,
  tabsOf,
  valuesOf,
  type ResultTab,
  type Values,
} from "./model";

export type ResultViewProps = {
  analysis: Analysis | undefined;
  /** Its place on the shelf, from 1. */
  number: number;
  /** The revision it ran from, once read: its plan names the model, and its exclusions the studies left out. */
  revision: AnalysisSpec | undefined;
  member: string;
  name: (paperId: string) => string;
};

const number = (values: Values, ref: string) => Number(values.get(ref));

const studyRows = (rows: readonly AnalysisStudyEstimate[], values: Values, name: ResultViewProps["name"]): ForestRow[] =>
  rows.map((row) => ({
    key: row.paperId,
    label: name(row.paperId),
    estimate: number(values, row.estimate),
    lower: number(values, row.ci95Lower),
    upper: number(values, row.ci95Upper),
    weight: row.weight ? number(values, row.weight) : undefined,
  }));

type DataRow = { key: string; study: string; estimate: string; lower: string; upper: string; weight: string };

const Panel = ({ tab, values, view }: { tab: ResultTab; values: Values; view: ResultViewProps }) => {
  switch (tab.kind) {
    case "forest": {
      const measure = MEASURES[tab.pooled.measure];
      const pooled: ForestEstimate = {
        label: "Pooled",
        estimate: number(values, tab.pooled.estimate),
        lower: number(values, tab.pooled.ci95Lower),
        upper: number(values, tab.pooled.ci95Upper),
      };
      const pooledPapers = new Set(tab.pooled.rows.map((r) => r.paperId));
      const rows: ForestRow[] = [
        ...studyRows(tab.pooled.rows, values, view.name),
        ...(view.revision?.comparability?.exclusions ?? [])
          .filter((e) => !pooledPapers.has(e.paperId))
          .map((e): ForestRow => ({ key: e.paperId, label: view.name(e.paperId), leftOut: true })),
      ];
      return (
        <ForestPlot
          label="Forest plot"
          measure={measure.name}
          rows={rows}
          pooled={pooled}
          scale={forestScale(rows, pooled, measure.log ? "log" : "linear", measure.none)}
          format={formatNumber}
        />
      );
    }
    case "heterogeneity":
      return (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm tabular-nums">
          <dt className="font-medium">I²</dt>
          <dd>{resolve(values, tab.heterogeneity.iSquared)}%</dd>
          <dt className="font-medium">τ²</dt>
          <dd>{resolve(values, tab.heterogeneity.tauSquared)}</dd>
          <dt className="font-medium">Cochran's Q, p</dt>
          <dd>{resolve(values, tab.heterogeneity.pValue)}</dd>
        </dl>
      );
    case "table": {
      const { table } = tab;
      const rows = table.rows.map((row, i) => ({ key: i, cells: table.columns.map((_, c) => cellText(table, row, c, values)) }));
      const columns: DataTableColumn<(typeof rows)[number]>[] = table.columns.map((column, c) => ({
        key: column.key,
        header: column.label,
        value: (row) => row.cells[c] ?? "",
      }));
      return <DataTable label={table.title} rows={rows} columns={columns} rowKey={(row) => row.key} filterLabel="" />;
    }
    case "data": {
      const rows: DataRow[] = tab.pooled.rows.map((row) => ({
        key: row.paperId,
        study: view.name(row.paperId),
        estimate: resolve(values, row.estimate),
        lower: resolve(values, row.ci95Lower),
        upper: resolve(values, row.ci95Upper),
        weight: row.weight ? resolve(values, row.weight) : "—",
      }));
      const columns: DataTableColumn<DataRow>[] = [
        { key: "study", header: "Study" },
        { key: "estimate", header: MEASURES[tab.pooled.measure].name },
        { key: "lower", header: "Lower" },
        { key: "upper", header: "Upper" },
        { key: "weight", header: "Weight" },
      ];
      return <DataTable label="Pooled studies" rows={rows} columns={columns} rowKey={(row) => row.key} filterLabel="" />;
    }
  }
};

const Finished = ({ analysis, view }: { analysis: Analysis; view: ResultViewProps }) => {
  const values = valuesOf(analysis);
  const findings = findingsOf(analysis.findings);
  const { pooled, notPoolable, narrative, cautions } = findings;
  const model = modelOf(view.revision?.plan, pooled?.step);
  const title = [
    `Result ${view.number}`,
    model,
    pooled && `k = ${pooled.rows.length}`,
    `rev ${analysis.specRevision}`,
    view.member,
  ].filter(Boolean);
  const tabs = tabsOf(findings);
  const warnings = [
    ...cautions.map((caution) => CAUTIONS[caution]),
    ...(analysis.receipt?.fits.at(-1)?.afterResultSeen ? [AFTER_RESULT_SEEN] : []),
  ];
  return (
    <>
      <p className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">{title.join(" · ")}</span>
        <StatusChip tone="positive">Gates passed</StatusChip>
      </p>
      {notPoolable ? (
        <div className="flex flex-col gap-2">
          <p className="text-2xl font-semibold">Not poolable</p>
          <ul className="list-disc pl-5 text-sm">
            {notPoolable.reasons.map((reason) => (
              <li key={reason}>{NOT_POOLABLE[reason]}</li>
            ))}
          </ul>
          {notPoolable.unblock && <p className="text-sm">To pool them: {notPoolable.unblock}</p>}
        </div>
      ) : (
        pooled && (
          <Headline
            countKey={analysis.id}
            measure={MEASURES[pooled.measure].name}
            estimate={resolve(values, pooled.estimate)}
            lower={resolve(values, pooled.ci95Lower)}
            upper={resolve(values, pooled.ci95Upper)}
          />
        )
      )}
      {narrative && (
        <Prose size="compact">
          <p>{reading(narrative, values)}</p>
        </Prose>
      )}
      {warnings.length > 0 && (
        <Notice tone="alert" title="Cautions">
          <ul>
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Notice>
      )}
      {tabs.length > 0 && (
        <Tabs
          label={`Result ${view.number}'s findings`}
          panels={tabs.map((tab) => ({ value: tab.value, label: tab.label, panel: <Panel tab={tab} values={values} view={view} /> }))}
        />
      )}
    </>
  );
};

/** The result in view, under a rule: its title line and gates, the pooled estimate as its headline, the narrative, the server's cautions, and a tab per finding. */
export function ResultView(view: ResultViewProps) {
  const { analysis } = view;
  return (
    <div className="border-t border-(--mc-hairline) pt-6">
      <Section title="Result">
        {!analysis ? (
          <p className="text-sm">No result yet. Confirm the studies and run them to see one here.</p>
        ) : analysis.status === Analysis_Status.Running ? (
          <p className="text-sm">Result {view.number} is running. It shows here once it ends.</p>
        ) : analysis.status === Analysis_Status.Failed ? (
          <Notice tone="alert">
            Result {view.number} failed: {analysis.error}
          </Notice>
        ) : (
          <Finished analysis={analysis} view={view} />
        )}
      </Section>
    </div>
  );
}

/** The analysis in view on the shelf, with the revision it ran from, the member who ran it and the papers' titles. */
const Result = ({ topicId, shelf }: SectionProps & { shelf: ShelfState }) => {
  const analysis = shelf.selected;
  const revision = useQuery({
    queryKey: ["analysis-spec-revision", topicId, analysis?.analysisSpecId, analysis?.specRevision],
    queryFn: () =>
      apiClient.unsigned.getAnalysisSpec({ topicId, analysisSpecId: analysis!.analysisSpecId, revision: analysis!.specRevision }),
    enabled: analysis !== undefined,
    retry: retryUnlessRefused,
  });
  const pooled = analysis !== undefined && findingsOf(analysis.findings).pooled !== undefined;
  const papers = useQuery({ ...papersQuery(topicId), enabled: pooled });
  const users = useUsers();
  const titles = new Map((papers.data ?? []).map((paper) => [paper.id, paper.publication.title]));
  const member = analysis && (users.data?.find((user) => user.id === analysis.userId)?.name || analysis.userId);
  return (
    <ResultView
      analysis={analysis}
      number={analysis ? shelf.analyses.indexOf(analysis) + 1 : 0}
      revision={revision.data}
      member={member ?? ""}
      name={(paperId) => titles.get(paperId) ?? paperId}
    />
  );
};

export default Result;
