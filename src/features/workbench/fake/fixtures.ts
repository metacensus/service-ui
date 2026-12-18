import {
  AnalysisCaution_Kind,
  AnalysisFilter_Operator,
  AnalysisFinding_Kind,
  AnalysisMeasure_Kind,
  AnalysisNotPoolable_Reason,
  AnalysisSandbox_Kind,
  AnalysisMessage_Role,
  AnalysisTable_Column_Role,
  Analysis_Status,
  RunPaper_Outcome,
  VocabularyEntry_Status,
  Value_Kind,
  type Analysis,
  type AnalysisFinding,
  type AnalysisMessage,
  type AnalysisMessage_Proposal,
  type AnalysisSpec,
  type Result,
  type Run,
  type Vocabulary,
} from "@metacensus/library-api";
import { applyPatch, contentOf, type SpecPatch } from "../spec/model";

/** How an analysis ends, or whether it has. `NotPoolable` is a `Complete`
 *  analysis whose only findings say why the studies do not pool. */
export type AnalysisState = "Running" | "Complete" | "Failed" | "NotPoolable";

export type SpecOptions = {
  owner?: string;
  question?: string;
  runId?: string;
  /** The latest revision; each earlier one is held too. 1 by default. */
  revision?: number;
  /** Whether a member has confirmed the latest revision. */
  confirmed?: boolean;
  recorded?: string;
  /** The sandbox its revisions name; `Unspecified` by default. */
  sandbox?: AnalysisSandbox_Kind;
};

export type AnalysisOptions = {
  owner?: string;
  sandbox?: AnalysisSandbox_Kind;
  /** The spec revision it ran from; the spec's latest by default. */
  specRevision?: number;
  recorded?: string;
  error?: string;
  /** The studies a `Complete` analysis pools, each a paper and its row; `POOLED_PAPERS`' first rows by default. */
  studies?: readonly { paperId: string; rowId: string }[];
};

export const RECORDED = "2026-01-01T12:00:00Z";
export const TOPIC = "t1";
export const RUN = "run-1";

const filter = (field: string, values: string[]) => ({
  field,
  operator: AnalysisFilter_Operator.In,
  values,
  acts: [],
});

const specAt = (id: string, revision: number, options: SpecOptions, confirmed: ReadonlySet<number>): AnalysisSpec => ({
  id,
  recorded: options.recorded ?? RECORDED,
  topicId: TOPIC,
  revision,
  userId: options.owner ?? "u1",
  question: options.question ?? `Exploration ${id}`,
  selection: {
    runId: options.runId ?? RUN,
    schemaVersion: "v1",
    outcome: filter("outcome", ["toxicity"]),
    exposure: filter("exposure", ["variant"]),
    comparator: filter("comparator", ["wild type"]),
    measure: AnalysisMeasure_Kind.OddsRatio,
    includeDerived: false,
    filters: [],
  },
  comparability: { variants: [], studies: [], overlaps: [], exclusions: [] },
  plan: [{ step: "s1", call: "pool", params: [{ name: "model", value: "random_effects" }], why: "" }],
  sandbox: options.sandbox ?? AnalysisSandbox_Kind.Unspecified,
  preview: {
    inclusion: { papers: 4, candidates: 9, studies: 4, dropped: [] },
    notPoolable: [],
  },
  changes: [],
  confirmation: confirmed.has(revision)
    ? {
        recorded: options.recorded ?? RECORDED,
        topicId: TOPIC,
        analysisSpecId: id,
        revision,
        userId: options.owner ?? "u1",
      }
    : undefined,
});

/** The papers a `Complete` analysis pools unless its options name others. */
export const POOLED_PAPERS = ["paper-1", "paper-2", "paper-3"];

/** Each study's estimate, interval and weight, in the order the papers are named; a fourth and later study repeats them. */
const STUDY_VALUES = [
  ["1.8", "1.1", "2.9", "0.41"],
  ["2.1", "1.2", "3.7", "0.33"],
  ["1.5", "1.1", "2.0", "0.26"],
] as const;

const value = (ref: string, value: string) => ({ ref, value });

const receipt = (specRevision: number, values: { ref: string; value: string }[]) => ({
  manifest: "sha256:00",
  library: "stats-0.1.0",
  fits: [{ specRevision, time: RECORDED, afterResultSeen: false }],
  values,
});

/** A `Complete` analysis's receipt and findings over `studies`: the pooled
 *  estimate with a row per study, the heterogeneity, a leave-one-out table and
 *  the narrative, each caution as the server's rules would set it. */
const complete = (studies: NonNullable<AnalysisOptions["studies"]>, specRevision: number): Pick<Analysis, "receipt" | "findings"> => {
  const rows = studies.map(({ paperId, rowId }, i) => {
    const [estimate, lower, upper, weight] = STUDY_VALUES[i % STUDY_VALUES.length]!;
    return { paperId, rowId, estimate, lower, upper, weight };
  });
  const values = [
    value("s1/estimate", "1.8"),
    value("s1/ci95_lower", "1.3"),
    value("s1/ci95_upper", "2.4"),
    value("s1/i_squared", "12.5"),
    value("s1/tau_squared", "0.01"),
    value("s1/p_value", "0.32"),
    ...rows.flatMap((row) => [
      value(`s1/estimate/${row.rowId}`, row.estimate),
      value(`s1/ci95_lower/${row.rowId}`, row.lower),
      value(`s1/ci95_upper/${row.rowId}`, row.upper),
      value(`s1/weight/${row.rowId}`, row.weight),
      value(`s1/loo_estimate/${row.rowId}`, "1.7"),
      value(`s1/loo_ci95_lower/${row.rowId}`, "1.1"),
      value(`s1/loo_ci95_upper/${row.rowId}`, "2.6"),
    ]),
  ];
  const cautions = studies.length < 5 ? [AnalysisCaution_Kind.FewerThanFiveStudies] : [];
  return {
    receipt: receipt(specRevision, values),
    findings: [
      {
        kind: AnalysisFinding_Kind.PooledEstimate,
        cautions,
        pooledEstimate: {
          step: "s1",
          measure: AnalysisMeasure_Kind.OddsRatio,
          estimate: "s1/estimate",
          ci95Lower: "s1/ci95_lower",
          ci95Upper: "s1/ci95_upper",
          rows: rows.map(({ paperId, rowId }) => ({
            paperId,
            rowId,
            estimate: `s1/estimate/${rowId}`,
            ci95Lower: `s1/ci95_lower/${rowId}`,
            ci95Upper: `s1/ci95_upper/${rowId}`,
            weight: `s1/weight/${rowId}`,
            from: [],
            exposedRowId: "",
            comparatorRowId: "",
          })),
        },
      },
      {
        kind: AnalysisFinding_Kind.Heterogeneity,
        cautions: [AnalysisCaution_Kind.HeterogeneityUnreliable],
        heterogeneity: { step: "s1", iSquared: "s1/i_squared", tauSquared: "s1/tau_squared", pValue: "s1/p_value" },
      },
      {
        kind: AnalysisFinding_Kind.Table,
        cautions: [],
        table: {
          step: "s1",
          title: "Leave one out",
          columns: [
            { key: "left_out", label: "Left out", role: AnalysisTable_Column_Role.Label },
            { key: "estimate", label: "Estimate", role: AnalysisTable_Column_Role.Estimate },
            { key: "lower", label: "Lower", role: AnalysisTable_Column_Role.Lower },
            { key: "upper", label: "Upper", role: AnalysisTable_Column_Role.Upper },
          ],
          rows: rows.map(({ paperId, rowId }) => ({
            cells: [
              { text: `Without ${paperId}`, value: "" },
              { text: "", value: `s1/loo_estimate/${rowId}` },
              { text: "", value: `s1/loo_ci95_lower/${rowId}` },
              { text: "", value: `s1/loo_ci95_upper/${rowId}` },
            ],
          })),
        },
      },
      {
        kind: AnalysisFinding_Kind.Narrative,
        cautions: [],
        narrative: {
          text: "Carriers had higher odds of toxicity, {s1/estimate} times those of non-carriers (95% CI {s1/ci95_lower} to {s1/ci95_upper}). The studies disagree little (I² {s1/i_squared}%).",
        },
      },
    ],
  };
};

const notPoolable: AnalysisFinding = {
  kind: AnalysisFinding_Kind.NotPoolable,
  cautions: [],
  notPoolable: {
    reasons: [AnalysisNotPoolable_Reason.FewerThanTwoStudies],
    studies: [],
    unblock: "Include a second study.",
  },
};

/** What an analysis reads as in `state`: its status, error, receipt and findings. */
export const outcome = (state: AnalysisState, options: AnalysisOptions): Pick<Analysis, "status" | "error" | "receipt" | "findings"> => {
  const specRevision = options.specRevision ?? 1;
  switch (state) {
    case "Running":
      return { status: Analysis_Status.Running, error: "", findings: [] };
    case "Failed":
      return { status: Analysis_Status.Failed, error: options.error ?? "The fit did not converge.", findings: [] };
    case "NotPoolable":
      return { status: Analysis_Status.Complete, error: "", receipt: receipt(specRevision, []), findings: [notPoolable] };
    case "Complete":
      return { status: Analysis_Status.Complete, error: "", ...complete(options.studies ?? POOLED_PAPERS.map((paperId) => ({ paperId, rowId: `${paperId}-0` })), specRevision) };
  }
};

/** What a fake starts from. */
export type Fixture = {
  /** Every revision of every spec, oldest first. */
  specs: AnalysisSpec[];
  analyses: Analysis[];
  runs: Run[];
  results: Result[];
  vocabularies: Vocabulary[];
};

export type RunOptions = {
  name?: string;
  /** Each paper the run extracted, with the rows of its result. */
  papers?: Record<string, number>;
  /** The fields of the run's one entity. */
  fields?: string[];
  /** Papers the run read and the engine's gate refused. */
  failed?: string[];
};

const text = (value: string) => ({ kind: Value_Kind.Text, text: value, number: "", flag: false, missing: "" });

const runOf = (id: string, { name = id, papers = {}, fields = [], failed = [] }: RunOptions): { run: Run; results: Result[] } => ({
  run: {
    id,
    recorded: RECORDED,
    topicId: TOPIC,
    userId: "u1",
    name,
    engine: { name: "comparanda-dev", version: "1", sourceSha256: "", modified: false },
    roles: [],
    papers: [
      ...Object.keys(papers).map((paperId) => ({
        paperId,
        publicationFileId: "",
        inputSha256: "sha256:00",
        outcome: RunPaper_Outcome.Extracted,
        reason: "",
        pins: [],
      })),
      ...failed.map((paperId) => ({
        paperId,
        publicationFileId: "",
        inputSha256: "sha256:00",
        outcome: RunPaper_Outcome.Failed,
        reason: "The paper failed the engine's gate.",
        pins: [],
      })),
    ],
    pins: [],
    frames: [
      {
        version: "s001",
        sha256: "sha256:00",
        entities: [
          {
            name: "finding",
            parent: "",
            key: ["id"],
            fields: fields.map((field) => ({
              name: field,
              type: "string",
              description: "",
              mode: "stated",
              required: false,
              vocabulary: "",
              printedField: "",
              missingReasons: [],
            })),
          },
        ],
      },
    ],
  },
  results: Object.entries(papers).map(([paperId, rows]) => ({
    id: `${id}-${paperId}`,
    recorded: RECORDED,
    topicId: TOPIC,
    runId: id,
    paperId,
    schemaVersion: "s001",
    evidence: [],
    rows: Array.from({ length: rows }, (_, i) => ({
      entity: "finding",
      key: `${paperId}-${i}`,
      parentKey: "",
      cells: fields.map((field) => ({ field, values: [text(`${field} ${i}`)], evidenceKeys: [] })),
    })),
  })),
});

/** Builds a fixture. A spec is added at its latest revision with each earlier
 *  one held beneath it, so a stale `expected_revision` can be provoked; an
 *  analysis is added in the state it should read as, and confirms the
 *  revision it names, since the contract starts an analysis from no other. */
export class FixtureBuilder {
  readonly #specs = new Map<string, SpecOptions>();
  readonly #confirmed = new Map<string, Set<number>>();
  readonly #analyses: Analysis[] = [];
  readonly #runs: { run: Run; results: Result[] }[] = [];
  readonly #vocabularies: Vocabulary[] = [];

  spec(id: string, options: SpecOptions = {}): this {
    this.#specs.set(id, options);
    if (options.confirmed) this.#confirm(id, options.revision ?? 1);
    return this;
  }

  analysis(id: string, specId: string, state: AnalysisState, options: AnalysisOptions = {}): this {
    const spec = this.#specs.get(specId);
    if (!spec) throw new Error(`analysis ${id} names an unknown spec ${specId}`);
    const specRevision = options.specRevision ?? spec.revision ?? 1;
    this.#confirm(specId, specRevision);
    this.#analyses.push({
      id,
      recorded: options.recorded ?? RECORDED,
      topicId: TOPIC,
      analysisSpecId: specId,
      specRevision,
      userId: options.owner ?? spec.owner ?? "u1",
      sandbox: options.sandbox ?? AnalysisSandbox_Kind.StatsPython,
      ...outcome(state, { ...options, specRevision }),
    });
    return this;
  }

  run(id: string, options: RunOptions = {}): this {
    this.#runs.push(runOf(id, options));
    return this;
  }

  vocabulary(runId: string, name: string, labels: string[]): this {
    this.#vocabularies.push({
      id: `${runId}-${name}`,
      recorded: RECORDED,
      topicId: TOPIC,
      runId,
      name,
      version: "v001",
      sha256: "sha256:00",
      closed: true,
      authority: "",
      entries: labels.map((label) => ({
        id: label,
        label,
        status: VocabularyEntry_Status.Active,
        scope: "",
        excludes: "",
        aliases: [],
        broader: "",
        components: [],
        attributes: [],
      })),
      retired: [],
    });
    return this;
  }

  build(): Fixture {
    const specs = [...this.#specs].flatMap(([id, options]) =>
      Array.from({ length: options.revision ?? 1 }, (_, i) => specAt(id, i + 1, options, this.#confirmed.get(id) ?? new Set())),
    );
    return {
      specs,
      analyses: [...this.#analyses],
      runs: this.#runs.map(({ run }) => run),
      results: this.#runs.flatMap(({ results }) => results),
      vocabularies: [...this.#vocabularies],
    };
  }

  #confirm(specId: string, revision: number) {
    this.#confirmed.set(specId, (this.#confirmed.get(specId) ?? new Set()).add(revision));
  }
}

/** A topic with two runs, the first of four papers, and each state the Workbench reads: a spec at its first revision
 *  and unconfirmed; one at its third, confirmed, with a `Running`, a
 *  `Complete` and a `Failed` analysis; and one whose analysis is not poolable. */
export const sampleFixture = (): Fixture =>
  new FixtureBuilder()
    .run(RUN, {
      name: "PLUGS2 run 1",
      papers: { "paper-1": 2, "paper-2": 2, "paper-3": 3, "paper-4": 2 },
      fields: ["outcome", "exposure", "comparator"],
      failed: ["paper-5"],
    })
    .vocabulary(RUN, "finding.outcome", ["toxicity", "response"])
    .run("run-2", { name: "PLUGS2 run 2", papers: { "paper-1": 1 }, fields: ["outcome"] })
    .spec("as1", { question: "Does the variant raise toxicity?", owner: "u1", recorded: "2026-02-01T12:00:00Z" })
    .spec("as2", { question: "Risk by dose", owner: "u2", revision: 3, confirmed: true, recorded: "2026-03-01T12:00:00Z" })
    .spec("as3", { question: "One study only", owner: "u1", confirmed: true, recorded: "2026-04-01T12:00:00Z" })
    .analysis("an1", "as2", "Complete", { specRevision: 2, sandbox: AnalysisSandbox_Kind.StatsR, recorded: "2026-03-02T12:00:00Z" })
    .analysis("an2", "as2", "Failed", { recorded: "2026-03-03T12:00:00Z" })
    .analysis("an3", "as2", "Running", { recorded: "2026-03-04T12:00:00Z" })
    .analysis("an4", "as3", "NotPoolable", { recorded: "2026-04-02T12:00:00Z" })
    .build();

/** `RECORDED` and `n` minutes. */
export const minute = (n: number) => new Date(Date.parse(RECORDED) + n * 60_000).toISOString();

const message = (seq: number, role: AnalysisMessage_Role, text: string, more: Partial<AnalysisMessage> = {}): AnalysisMessage => ({
  recorded: minute(seq),
  topicId: TOPIC,
  analysisSpecId: "as1",
  seq,
  role,
  userId: role === AnalysisMessage_Role.Member ? "u1" : "",
  text,
  ...more,
});

/** A message in spec `as1`'s conversation, numbered `seq` and recorded `seq` minutes after `RECORDED`. */
export const memberMessage = (seq: number, text: string) => message(seq, AnalysisMessage_Role.Member, text);
export const agentMessage = (seq: number, text: string, more?: Partial<AnalysisMessage>) => message(seq, AnalysisMessage_Role.Agent, text, more);

/** The agent's proposal of `patch` over `spec`: the whole update it makes, at that revision. */
export const proposalOver = (spec: AnalysisSpec, patch: SpecPatch): AnalysisMessage_Proposal => ({
  baseRevision: spec.revision,
  ...applyPatch(contentOf(spec), patch),
});

/** Each spec of the fixture at its latest revision, oldest first, as `ListAnalysisSpecs` returns them. */
export const latestSpecs = ({ specs }: Pick<Fixture, "specs">): AnalysisSpec[] =>
  [...new Set(specs.map((s) => s.id))].map((id) => specs.filter((s) => s.id === id).at(-1)!);
