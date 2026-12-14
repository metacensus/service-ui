"use client";

import { Prose } from "@metacensus/library-ui";
import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { bundleAssetUrl, fetchBundleFile } from "../data/snapshot";
import {
  isImageLocation,
  parseBundleTable,
  resolveCitedCell,
  splitOnQuote,
} from "../model/bundleView";
import type { ProvSource } from "../types";

type SourceTextProps = {
  runId: string;
  paperId: string;
  source: ProvSource | null;
};

/** The extracted source file a citation points at: a section's markdown with
 *  the cited passage called out, a table with the cited cell marked, or an
 *  image. */
const SourceText = ({ runId, paperId, source }: SourceTextProps) => {
  const location = source?.location;
  const quote = source?.quote ?? "";
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const imageSource =
    location && isImageLocation(location)
      ? bundleAssetUrl(runId, paperId, location)
      : null;

  useEffect(() => {
    let alive = true;
    setText(null);
    setError(null);
    if (!location || isImageLocation(location)) return;
    fetchBundleFile(runId, paperId, location)
      .then((t) => alive && setText(t))
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [runId, paperId, location]);

  if (!location) {
    return (
      <p className="text-sm text-muted-foreground">
        This value has no cited source location.
      </p>
    );
  }
  if (imageSource) {
    return <SourceImage src={imageSource} location={location} quote={quote} />;
  }
  if (error) {
    return (
      <p className="text-sm text-muted-foreground">Could not load {location}.</p>
    );
  }
  if (text === null) {
    return <p className="text-sm text-muted-foreground">Loading source…</p>;
  }

  const table = parseBundleTable(text);
  if (table) return <SourceTable table={table} cell={source?.cell} />;
  return <SourceMarkdown text={text} quote={quote} />;
};

const SourceImage = ({
  src,
  location,
  quote,
}: {
  src: string;
  location: string;
  quote: string;
}) => {
  const alt = quote.trim()
    ? `Cited image source for quote: ${quote.trim()}`
    : `Cited image source: ${location}`;

  return (
    <figure>
      <div className="overflow-auto rounded-md border bg-secondary p-2">
        <img
          src={src}
          alt={alt}
          className="max-h-[70vh] max-w-full rounded-sm object-contain"
        />
      </div>
      <figcaption className="mt-2 break-all font-mono text-xs text-muted-foreground">
        {location}
      </figcaption>
    </figure>
  );
};

const SourceMarkdown = ({ text, quote }: { text: string; quote: string }) => {
  const missingQuote = useMemo(
    () =>
      quote.trim().length > 0 &&
      !splitOnQuote(text, quote).some((segment) => segment.mark),
    [text, quote]
  );

  return (
    <>
      {missingQuote && (
        <div className="mb-3 rounded-md border bg-secondary px-3 py-2 text-xs text-foreground">
          Cited quote was not found in this source file. Showing the full
          source text without a highlight.
        </div>
      )}
      {!missingQuote && quote.trim() && (
        <div className="border-l-4 border-yellow-400 bg-yellow-50 px-4 py-3">
          <div className="text-xs font-bold uppercase text-yellow-900">
            Cited passage
          </div>
          <mark className="mt-2 block bg-yellow-200 text-sm leading-6 text-foreground">
            {quote.trim()}
          </mark>
        </div>
      )}
      <details open={missingQuote || !quote.trim()} className="mt-4">
        <summary className="cursor-pointer text-sm font-bold text-foreground">
          Surrounding source text
        </summary>
        <Prose size="compact" className="mt-3">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
        </Prose>
      </details>
    </>
  );
};

const SourceTable = ({
  table,
  cell,
}: {
  table: ReturnType<typeof parseBundleTable> & object;
  cell?: { row: string; column: string };
}) => {
  const cited = resolveCitedCell(table, cell);
  const headers = table.headers ?? [];
  const rows = table.rows ?? [];

  return (
    <div className="overflow-x-auto">
      {table.title && (
        <div className="mb-2 text-xs font-bold text-foreground">{table.title}</div>
      )}
      <table className="w-full border-collapse text-xs">
        {headers.length > 0 && (
          <thead>
            <tr>
              {headers.map((header, i) => (
                <th
                  key={i}
                  className="border-b bg-secondary px-2 py-1 text-left font-bold text-foreground"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, ri) => {
            const rowHit = ri === cited.rowIndex;
            return (
              <tr key={ri} className={rowHit && cited.colIndex < 0 ? "bg-yellow-50" : ""}>
                {row.map((value, ci) => {
                  const cellHit = rowHit && ci === cited.colIndex;
                  return (
                    <td key={ci} className="border-b px-2 py-1 text-foreground">
                      {cellHit ? (
                        <mark className="rounded-sm bg-yellow-200 px-0.5">
                          {value}
                        </mark>
                      ) : (
                        value
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default SourceText;
