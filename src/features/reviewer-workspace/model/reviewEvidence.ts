import type { Evidence, Place, Source } from "@metacensus/library-ui";
import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import { useQueries, useQuery, type QueryObserverResult } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import "@/features/pdf-reader";
import { fetchPdfFile, type PdfFile } from "../data/pdfFile";
import type { ReviewSource, ReviewTaskDetail, ReviewTasksDocument } from "../data/reviewIndex";
import { fetchManifest, pdfUrl } from "../data/snapshot";
import { reviewerWorkspaceQueryKeys } from "../hooks/useRunSnapshot";
import { displayValue } from "./display";
import { citedAnchor, citedPage, declaredResolution } from "./pdfEvidence";

/** The subject a task's question `i` is. */
export const questionSubject = (i: number) => `q-${i}`;

/** The question a subject is, or null for one that is not a question's. */
export const subjectQuestion = (subject: string | undefined) => {
  const i = Number(subject?.match(/^q-(\d+)$/)?.[1] ?? NaN);
  return Number.isInteger(i) ? i : null;
};

const sourcePlace = (i: number) => `src-${i}`;

/** The export's source a place is, or null. */
export function placeSource(doc: ReviewTasksDocument, place: string | undefined): ReviewSource | null {
  const i = Number(place?.match(/^src-(\d+)$/)?.[1] ?? NaN);
  return (Number.isInteger(i) && doc.evidence.sources[i]) || null;
}

/** The `evidence.sources` indexes a question cites, once each, in its order. */
const questionSources = (detail: ReviewTaskDetail, i: number) => [
  ...new Set(detail.questions[i].values.flatMap((value) => value.sources)),
];

/** The `evidence.sources` indexes the task cites, once each. */
const taskSources = (detail: ReviewTaskDetail) => [
  ...new Set(detail.questions.flatMap((_, i) => questionSources(detail, i))),
];

type ReviewEvidenceInputs = {
  /** The PDF files fetched so far, by the export's `pdf` path. */
  files: Readonly<Record<string, PdfFile>>;
  /** Each cited source's anchor on its file, by `evidence.sources` index. */
  anchors: Readonly<Record<number, PdfAnchor>>;
  /** The paper's title, from the run manifest. */
  title: string;
  /** The paper's short form, the task's `paperLabel`. */
  cite: string;
};

/**
 * A review task's evidence as `ReviewLayout` reads it: a Source per PDF the
 * task cites, keyed by its file's sha256 once fetched and by its `pdf` path
 * until then; a Place per cited source; a Subject per question, linked to its
 * places in the question's order.
 */
export function reviewEvidence(
  doc: ReviewTasksDocument,
  detail: ReviewTaskDetail,
  { files, anchors, title, cite }: ReviewEvidenceInputs
): Evidence {
  const cited = taskSources(detail);
  const keyOf = (path: string) => files[path]?.sha256 ?? path;
  const paths = [...new Set(cited.flatMap((i) => doc.evidence.sources[i].pdf ?? []))];
  const sources = paths.map(
    (path): Source => ({
      sha256: keyOf(path),
      title,
      cite,
      ...(files[path] ? { pdf: files[path] } : {}),
    })
  );
  const places = cited.map((i): Place => {
    const source = doc.evidence.sources[i];
    const page = citedPage(source);
    const anchor = anchors[i];
    return {
      id: sourcePlace(i),
      source: keyOf(source.pdf ?? ""),
      page,
      quote: source.quote,
      ...(anchor
        ? { anchor, resolution: declaredResolution(source) }
        : { resolution: page === undefined ? "missing" : "page" }),
    };
  });
  return {
    sources,
    places,
    subjects: detail.questions.map((question, i) => ({
      id: questionSubject(i),
      text: displayValue(question.values[0]?.value),
      label: question.field,
    })),
    links: detail.questions.flatMap((_, i) =>
      questionSources(detail, i).map((s) => ({ subject: questionSubject(i), place: sourcePlace(s) }))
    ),
  };
}

type FileState = PdfFile | "loading" | "missing" | "failed";

const fileStates = (results: QueryObserverResult<PdfFile | null>[]): FileState[] =>
  results.map((r) => (r.isPending ? "loading" : r.isError ? "failed" : (r.data ?? "missing")));

/**
 * The task's evidence, built as its PDF files arrive and each cited source's
 * anchor is measured on its file. `paper` says whether the files are still
 * loading, known missing, or failed to load.
 */
export function useReviewEvidence(
  runId: string,
  doc: ReviewTasksDocument,
  detail: ReviewTaskDetail,
  cite: string
): { evidence: Evidence; paper: "loading" | "missing" | "failed" | "ready" } {
  const paths = useMemo(
    () => [
      ...new Set(taskSources(detail).flatMap((i) => doc.evidence.sources[i].pdf ?? [])),
    ],
    [doc, detail]
  );
  const states = useQueries({
    queries: paths.map((path) => ({
      queryKey: [...reviewerWorkspaceQueryKeys.run(runId), "pdf-file", path],
      queryFn: () => fetchPdfFile(pdfUrl(runId, path)),
      staleTime: Infinity,
    })),
    combine: fileStates,
  });
  const files = useMemo(
    () =>
      Object.fromEntries(
        paths.flatMap((path, k) => (typeof states[k] === "string" ? [] : [[path, states[k]]]))
      ) as Record<string, PdfFile>,
    [paths, states]
  );

  // A measurement counts only for the source and file it was taken on.
  const [measured, setMeasured] = useState<
    { index: number; source: ReviewSource; file: PdfFile; anchor: PdfAnchor | undefined }[]
  >([]);
  useEffect(() => {
    let alive = true;
    const jobs = taskSources(detail).flatMap((index) => {
      const source = doc.evidence.sources[index];
      const file = source.pdf ? files[source.pdf] : undefined;
      return file ? [{ index, source, file }] : [];
    });
    void Promise.all(
      jobs.map(async (job) => ({ ...job, anchor: await citedAnchor(job.source, job.file) }))
    ).then((done) => alive && setMeasured(done));
    return () => {
      alive = false;
    };
  }, [doc, detail, files]);
  const anchors = useMemo(
    () =>
      Object.fromEntries(
        measured.flatMap(({ index, source, file, anchor }) =>
          anchor && doc.evidence.sources[index] === source && source.pdf && files[source.pdf] === file
            ? [[index, anchor]]
            : []
        )
      ) as Record<number, PdfAnchor>,
    [measured, doc, files]
  );

  const manifest = useQuery({
    queryKey: reviewerWorkspaceQueryKeys.manifest(runId),
    queryFn: () => fetchManifest(runId),
  });
  const title = manifest.data?.papers.find((p) => p.paper_id === doc.paper_id)?.title ?? "";

  const evidence = useMemo(
    () => reviewEvidence(doc, detail, { files, anchors, title, cite }),
    [doc, detail, files, anchors, title, cite]
  );
  const paper = states.includes("loading")
    ? "loading"
    : states.some((s) => typeof s !== "string")
      ? "ready"
      : states.includes("failed")
        ? "failed"
        : "missing";
  return { evidence, paper };
}
