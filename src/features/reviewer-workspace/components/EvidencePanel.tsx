"use client";

import { MatchBadge } from "@metacensus/library-ui";
import { PdfReader, type PdfAnchor } from "@metacensus/library-ui/pdf";
import { useEffect, useMemo, useState } from "react";
import "@/features/pdf-reader";
import { fetchPdfFile, type PdfFile } from "../data/pdfFile";
import {
  citedAnchor,
  citedPage,
  declaredResolution,
  pdfEvidence,
} from "../model/pdfEvidence";
import type { ProvSource } from "../types";
import SourceText from "./SourceText";

type EvidencePanelProps = {
  runId: string;
  paperId: string;
  pdfUrl: string;
  source: ProvSource | null;
  pdfAvailable?: boolean;
};

type Tab = "pdf" | "source";

// The provenance side of the two-pane review: the PDF with the cited region
// highlighted, and the extracted source file (section text or table) with the
// quote or cited cell marked. Every value under review keeps this one click
// away — the reviewer decides while looking at the evidence.
const EvidencePanel = ({
  runId,
  paperId,
  pdfUrl,
  source,
  pdfAvailable,
}: EvidencePanelProps) => {
  const [tab, setTab] = useState<Tab>("pdf");
  const [pdf, setPdf] = useState<PdfFile | "checking" | "missing">(
    pdfAvailable === false ? "missing" : "checking"
  );
  // The reader opens at the cited page at once; the anchor, measured on the
  // file's own pages, follows and moves it to the passage. A measurement
  // counts only for the source and file it was taken on.
  const [measurement, setMeasurement] = useState<{
    source: ProvSource | null;
    file: PdfFile;
    anchor: PdfAnchor | undefined;
  } | null>(null);
  const measured =
    typeof pdf !== "string" &&
    measurement?.source === source &&
    measurement.file === pdf;
  const anchor = measured ? measurement.anchor : undefined;
  const evidence = useMemo(
    () => (typeof pdf === "string" ? null : pdfEvidence(source, anchor)),
    [pdf, source, anchor]
  );
  const isPageOnly =
    source?.resolution === "page_only" ||
    source?.resolution === "not_resolved_for_demo";
  const pdfHighlightPage = citedPage(source) ?? null;

  useEffect(() => {
    let alive = true;
    if (pdfAvailable === false) {
      setPdf("missing");
      return;
    }
    setPdf("checking");
    fetchPdfFile(pdfUrl)
      .then((file) => alive && setPdf(file ?? "missing"))
      .catch(() => alive && setPdf("missing"));
    return () => {
      alive = false;
    };
  }, [pdfAvailable, pdfUrl]);

  useEffect(() => {
    let alive = true;
    if (typeof pdf === "string") return;
    void citedAnchor(source, pdf).then(
      (a) => alive && setMeasurement({ source, file: pdf, anchor: a })
    );
    return () => {
      alive = false;
    };
  }, [pdf, source]);

  return (
    <div className="flex h-full flex-col rounded-lg border bg-white shadow-sm">
      <div className="flex items-center gap-1 border-b p-2">
        <TabButton active={tab === "pdf"} onClick={() => setTab("pdf")}>
          PDF
        </TabButton>
        <TabButton active={tab === "source"} onClick={() => setTab("source")}>
          Source text
        </TabButton>
        {/*
          Page-only evidence keeps the plain "page N" label it has always shown
          in the Review and Data workspaces. Only resolved highlights, where the
          PDF page and the printed article page can genuinely differ, spell out
          which is which — and the article page is only worth naming when it is
          a real page number (some rows carry page 0).
        */}
        <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          {pdfHighlightPage != null && !isPageOnly ? (
            <span>
              PDF page {pdfHighlightPage}
              {source?.page != null &&
              source.page > 0 &&
              source.page !== pdfHighlightPage
                ? ` · article page ${source.page}`
                : ""}
            </span>
          ) : source?.page != null ? (
            <span>page {source.page}</span>
          ) : null}
          {evidence && (
            <MatchBadge
              resolution={
                measured ? evidence.resolution : declaredResolution(source)
              }
            />
          )}
        </span>
      </div>

      {/*
        PdfReader scrolls only its own frame, so the frame holds 80vh where
        the host gives the panel no height, and grows or shrinks to fill one
        that does.
      */}
      {tab === "pdf" && (
        <div className="flex h-[80vh] min-h-0 grow flex-col">
          {measured && evidence?.resolution === "page" && (
            <div className="border-b bg-secondary px-3 py-2 text-xs text-foreground">
              {source?.resolution === "not_resolved_for_demo"
                ? "This paper was not pre-highlighted for the demo. Showing the cited page; the quote remains available in Source text."
                : "An exact highlight could not be resolved for this value. Showing the cited page; the quote remains available in Source text."}
            </div>
          )}
          {pdf === "checking" && (
            <div className="p-6 text-sm text-muted-foreground">Checking PDF…</div>
          )}
          {pdf === "missing" && (
            <div className="p-6">
              <p className="text-sm font-medium text-foreground">
                PDF is not available in this snapshot.
              </p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                The extracted source file and citation remain available in the
                Source text tab. No PDF viewer was opened for the missing asset.
              </p>
            </div>
          )}
          {evidence && typeof pdf !== "string" && (
            <PdfReader
              source={pdf}
              marks={evidence.marks}
              current={evidence.marks[0]?.id}
              target={evidence.target}
              className="min-h-0 flex-1"
            />
          )}
        </div>
      )}

      {tab === "source" && (
        <div className="flex-1 overflow-auto p-4">
          <SourceText runId={runId} paperId={paperId} source={source} />
        </div>
      )}
    </div>
  );
};

const TabButton = ({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-sm px-3 py-1 text-xs font-bold ${
      active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-mc-ink-accent"
    }`}
  >
    {children}
  </button>
);

export default EvidencePanel;
