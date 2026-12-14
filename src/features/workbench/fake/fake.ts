import {
  Analysis_Status,
  apiPrefix,
  type Analysis,
  type AnalysisCreateRequest,
  type AnalysisSpec,
  type AnalysisSpecCreateRequest,
  type AnalysisSpecUpdateRequest,
} from "@metacensus/library-api";
import { latestSpecs, outcome, sampleFixture, TOPIC, type AnalysisOptions, type AnalysisState, type Fixture } from "./fixtures";
import { previewOf } from "./preview";

export type FakeResponse = { status: number; body: unknown };

export type Fake = {
  /** The response for a request to the API, or undefined for a URL it holds
   *  no route for. The URL's path carries the API prefix. */
  handle(method: string, url: string, body?: unknown): FakeResponse | undefined;
  state(): Fixture;
  /** Ends an analysis still `Running` in `state`, as its worker would post it:
   *  the one `id` names, else the latest. A `Complete` one pools its revision's
   *  studies unless `options` names the papers. */
  finish(state: Exclude<AnalysisState, "Running">, options?: AnalysisOptions & { id?: string }): Analysis;
};

export type FakeOptions = {
  fixture?: Fixture;
  /** Every route answers 501 `unimplemented`, as staging does until the routes are served. */
  unavailable?: boolean;
};

const ok = (body: unknown): FakeResponse => ({ status: 200, body });
const fail = (status: number, code: string, error = code): FakeResponse => ({ status, body: { error, code } });
const stale = () => fail(409, "stale_revision", "The spec has a newer revision.");

const ROUTE = new RegExp(
  `^${apiPrefix}/topic/([^/]+)/(analysis-spec|analysis)(?:/([^/]+))?(/confirmation)?$`,
);
const RUN_ROUTE = new RegExp(
  `^${apiPrefix}/topic/([^/]+)/run(?:/([^/]+)(?:/(result|vocabulary)(?:/([^/]+))?)?)?$`,
);

/** A fake of the Analysis and Run routes, holding what its fixture says and
 *  keeping the rules the contract states: a write at a stale revision is a 409
 *  `stale_revision`, an analysis from an unconfirmed revision a 409
 *  `unconfirmed`, and an update replaces the spec whole as a new revision.
 *  The run routes are reads. */
export function createFake({ fixture = sampleFixture(), unavailable = false }: FakeOptions = {}): Fake {
  const specs = [...fixture.specs];
  const analyses = [...fixture.analyses];
  let minted = 0;

  const revisions = (id: string) => specs.filter((s) => s.id === id);
  const latest = (id: string): AnalysisSpec | undefined => revisions(id).at(-1);

  const writeSpec = (id: string, revision: number, user: string, content: Omit<AnalysisSpecCreateRequest, "topicId">) => {
    const spec: AnalysisSpec = {
      id,
      recorded: new Date().toISOString(),
      topicId: TOPIC,
      revision,
      userId: user,
      question: content.question,
      selection: content.selection,
      comparability: content.comparability,
      plan: content.plan,
      changes: [],
      preview: previewOf(content, fixture.runs, fixture.results),
    };
    specs.push(spec);
    return spec;
  };

  const handleRun = (method: string, url: URL, match: RegExpExecArray): FakeResponse => {
    const [, topicId, runId, part, resultId] = match;
    if (decodeURIComponent(topicId!) !== TOPIC) return fail(404, "not_found");
    if (method !== "GET") return fail(405, "method_not_allowed");
    if (!runId) return ok({ items: fixture.runs });
    const id = decodeURIComponent(runId);
    const run = fixture.runs.find((r) => r.id === id);
    if (!run) return fail(404, "not_found");
    if (!part) return ok(run);
    if (part === "vocabulary") {
      const name = url.searchParams.get("name");
      return ok({ items: fixture.vocabularies.filter((v) => v.runId === id && (!name || v.name === name)) });
    }
    const results = fixture.results.filter((r) => r.runId === id);
    if (resultId) {
      const result = results.find((r) => r.id === decodeURIComponent(resultId));
      return result ? ok(result) : fail(404, "not_found");
    }
    const paperId = url.searchParams.get("paperId");
    return ok({
      items: results
        .filter((r) => !paperId || r.paperId === paperId)
        .map(({ id, recorded, paperId, schemaVersion, rows }) => ({ id, recorded, paperId, schemaVersion, rows: rows.length })),
    });
  };

  const handle: Fake["handle"] = (method, address, body) => {
    const url = new URL(address, "http://fake");
    const run = RUN_ROUTE.exec(url.pathname);
    const match = run ? null : ROUTE.exec(url.pathname);
    if (!run && !match) return undefined;
    if (unavailable) return fail(501, "unimplemented", "Not served yet.");
    if (run) return handleRun(method, url, run);
    if (!match) return undefined;
    const [, topicId, kind, rawId, confirmation] = match;
    const id = rawId && decodeURIComponent(rawId);
    if (decodeURIComponent(topicId!) !== TOPIC) return fail(404, "not_found");

    if (kind === "analysis-spec") {
      if (!id) {
        if (method === "GET") return ok({ items: latestSpecs({ specs }) });
        const req = body as AnalysisSpecCreateRequest;
        const created = writeSpec(`as-new-${++minted}`, 1, "u1", req);
        return ok(created);
      }
      const spec = latest(id);
      if (!spec) return fail(404, "not_found");
      if (confirmation) {
        const req = body as { revision: number };
        if (req.revision !== spec.revision) return stale();
        const confirmed = { recorded: new Date().toISOString(), topicId: TOPIC, analysisSpecId: id, revision: req.revision, userId: "u1" };
        specs[specs.lastIndexOf(spec)] = { ...spec, confirmation: confirmed };
        return ok(confirmed);
      }
      if (method === "GET") {
        const wanted = Number(url.searchParams.get("revision") ?? 0);
        const found = wanted ? revisions(id).find((s) => s.revision === wanted) : spec;
        return found ? ok(found) : fail(404, "not_found");
      }
      const req = body as AnalysisSpecUpdateRequest;
      if (req.expectedRevision !== spec.revision) return stale();
      return ok(writeSpec(id, spec.revision + 1, "u1", req));
    }

    if (!id) {
      if (method === "GET") return ok({ items: analyses });
      const req = body as AnalysisCreateRequest;
      const spec = revisions(req.analysisSpecId).find((s) => s.revision === req.specRevision);
      if (!spec) return fail(404, "not_found");
      if (!spec.confirmation) return fail(409, "unconfirmed", "No member has confirmed this revision.");
      const created: Analysis = {
        id: `an-new-${++minted}`,
        recorded: new Date().toISOString(),
        topicId: TOPIC,
        analysisSpecId: spec.id,
        specRevision: spec.revision,
        userId: "u1",
        sandbox: req.sandbox,
        status: Analysis_Status.Running,
        error: "",
        findings: [],
      };
      analyses.push(created);
      return ok(created);
    }
    if (method !== "GET") return fail(403, "not_runner");
    const analysis = analyses.find((a) => a.id === id);
    return analysis ? ok(analysis) : fail(404, "not_found");
  };

  const finish: Fake["finish"] = (state, { id, ...options } = {}) => {
    const running = analyses.filter((a) => a.status === Analysis_Status.Running && (!id || a.id === id)).at(-1);
    if (!running) throw new Error(`no analysis${id ? ` ${id}` : ""} is running`);
    const spec = revisions(running.analysisSpecId).find((s) => s.revision === running.specRevision);
    const left = new Set(spec?.comparability?.exclusions.map((e) => e.paperId));
    const studies = spec?.comparability?.studies.map((s) => s.paperId).filter((paperId) => !left.has(paperId));
    const papers = options.papers ?? (studies?.length ? studies : undefined);
    const finished: Analysis = {
      ...running,
      recorded: new Date().toISOString(),
      ...outcome(state, { ...options, papers, specRevision: running.specRevision }),
    };
    analyses[analyses.indexOf(running)] = finished;
    return finished;
  };

  return { handle, finish, state: () => ({ ...fixture, specs: [...specs], analyses: [...analyses] }) };
}
