import {
  AnalysisDrop_Reason,
  Provenance_Act,
  ResultEvidence_Kind,
  Value_Kind,
  type AnalysisSpec,
  type Provenance,
  type Result,
  type ResultRow,
} from "@metacensus/library-api";
import { FixtureBuilder, RECORDED, RUN, type Fixture } from "../fake/fixtures";

export const SPEC = "as-studies";

/** The papers of the fixture, each with the title the papers read gives it. */
export const TITLES: Record<string, string> = {
  p1: "Nadir toxicity after fluorouracil",
  p2: "Dose-limiting events in a cohort",
  p3: "A second report of one cohort",
  p4: "A trial without an effect",
  p5: "Registry follow-up",
};

const act = (producer: Provenance["producer"]): Provenance => ({ producer, act: Provenance_Act.Produced, method: "", note: "", time: RECORDED });
export const MEMBER = act({ userId: "u1", runId: "", role: "", tool: "" });
export const AGENT = act({
  userId: "u1",
  runId: "",
  role: "",
  tool: "",
  model: { provider: "anthropic", name: "claude-sonnet-5-5", effort: "medium" },
});

const number = (value: string) => ({ kind: Value_Kind.Number, text: "", number: value, flag: false, missing: "" });
const cell = (field: string, value: string, evidenceKeys: string[] = []) => ({ field, values: [number(value)], evidenceKeys });

const row = (key: string, cells: ResultRow["cells"]): ResultRow => ({ entity: "finding", key, parentKey: "", cells });

const result = (paperId: string, rows: ResultRow[]): Result => ({
  id: `${RUN}-${paperId}`,
  recorded: RECORDED,
  topicId: "t1",
  runId: RUN,
  paperId,
  schemaVersion: "s001",
  evidence: [
    {
      key: "q1",
      kind: ResultEvidence_Kind.Quote,
      ref: "",
      at: "Results",
      text: "The odds ratio was 1.8 (95% CI 1.1 to 2.9) among 120 patients.",
    },
  ],
  rows,
});

const FIELDS = ["outcome", "estimate", "estimate_derived", "ci_lower", "ci_upper", "n", "log_ratio", "se"];

/** A topic whose spec `as-studies` keeps five papers' rows: p1's two rows with
 *  one standing for it by the agent, p2 a derived estimate chosen by the
 *  member, p3 left out by the agent, p4 with no usable effect, and p5 used. */
export const studiesFixture = (): Fixture => {
  const built = new FixtureBuilder()
    .run(RUN, { name: "PLUGS2 run 1", papers: { p1: 2, p2: 1, p3: 1, p4: 1, p5: 1 }, fields: FIELDS })
    .spec(SPEC, { question: "Does the variant raise toxicity?" })
    .build();
  const results = [
    result("p1", [
      row("p1-0", [cell("estimate", "1.8", ["q1"]), cell("ci_lower", "1.1"), cell("ci_upper", "2.9"), cell("n", "120")]),
      row("p1-1", [cell("estimate", "1.2"), cell("ci_lower", "0.7"), cell("ci_upper", "2.0"), cell("n", "40")]),
    ]),
    result("p2", [
      row("p2-0", [
        cell("estimate_derived", "2.1"),
        cell("ci_lower", "1.2"),
        cell("ci_upper", "3.7"),
        cell("n", "85"),
        cell("log_ratio", "0.742"),
        cell("se", "0.288"),
      ]),
    ]),
    result("p3", [row("p3-0", [cell("estimate", "1.9"), cell("ci_lower", "1.0"), cell("ci_upper", "3.5"), cell("n", "118")])]),
    result("p4", [row("p4-0", [cell("outcome", "0")])]),
    result("p5", [row("p5-0", [cell("estimate", "1.5"), cell("ci_lower", "1.1"), cell("ci_upper", "2.0"), cell("n", "310")])]),
  ];
  const [base] = built.specs as [AnalysisSpec];
  const spec: AnalysisSpec = {
    ...base!,
    comparability: {
      variants: [],
      overlaps: [],
      studies: [
        { paperId: "p1", rowId: "p1-0", why: "The larger of the paper's two rows.", acts: [AGENT] },
        { paperId: "p2", rowId: "p2-0", why: "", acts: [MEMBER] },
        { paperId: "p3", rowId: "p3-0", why: "", acts: [MEMBER] },
        { paperId: "p5", rowId: "p5-0", why: "", acts: [MEMBER] },
      ],
      exclusions: [{ paperId: "p3", why: "Reports the same patients as the second study.", acts: [AGENT] }],
    },
    preview: {
      inclusion: {
        papers: 5,
        candidates: 6,
        studies: 3,
        dropped: [
          { paperId: "p1", rowId: "p1-1", reason: AnalysisDrop_Reason.NotPicked },
          { paperId: "p3", rowId: "p3-0", reason: AnalysisDrop_Reason.Excluded },
          { paperId: "p4", rowId: "p4-0", reason: AnalysisDrop_Reason.NoEffect },
        ],
      },
      notPoolable: [],
    },
  };
  const modes: Record<string, string> = { estimate_derived: "computed" };
  const runs = built.runs.map((run) => ({
    ...run,
    frames: run.frames.map((frame) => ({
      ...frame,
      entities: frame.entities.map((entity) => ({
        ...entity,
        fields: entity.fields.map((field) => ({ ...field, mode: modes[field.name] ?? "stated" })),
      })),
    })),
  }));
  return { ...built, specs: [spec], runs, results };
};
