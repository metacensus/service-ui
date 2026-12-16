import "@/features/pdf-reader";
import { Button, Card, DescriptionList, EmptyState, ErrorState, LoadingState, Notice, SourceRef } from "@metacensus/library-ui";
import { ReadingLayout } from "@metacensus/library-ui/pdf";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { cellText } from "@/features/extraction";
import { fileSource, filesQuery } from "@/features/paper";
import { formatDateTime } from "@/lib/date";
import { useFindings, type FoundPaper } from "../hooks/useFindings";
import { cellSubject, paperEvidence } from "../model/findings";
import { isRefusal, refusal } from "../model/refusal";
import Effects from "./Effects";

/** The file the run read, or else the publication's first not removed; none until the list is read. */
function usePdf({ publicationId, publicationFileId }: FoundPaper) {
  const files = useQuery({ ...filesQuery(publicationId ?? ""), enabled: !!publicationId });
  const live = files.data?.filter((f) => !f.removal) ?? [];
  const file = live.find((f) => f.id === publicationFileId) ?? live[0];
  return publicationId && file ? fileSource(publicationId, file.id, file.sha256) : undefined;
}

const UNREAD = {
  failed: "The run could not read this paper.",
  unreadable: "This paper's results could not be loaded.",
};

/** A paper's rows, cited into its PDF; mounted only once its findings are opened, so no file list is read before. */
function PaperRows({ paper }: { paper: FoundPaper }) {
  const evidence = paperEvidence(paper, usePdf(paper));
  return (
    <ReadingLayout evidence={evidence}>
      {(paper.result?.rows ?? []).map((row) => (
        <div key={row.key} className={row.parentKey ? "ml-6" : undefined}>
          <Card level={5} title={row.entity}>
            <DescriptionList
              items={row.cells.map((cell) => ({
                label: cell.field,
                value: (
                  <SourceRef evidence={evidence} subject={cellSubject(row.key, cell.field)}>
                    {cellText(cell)}
                  </SourceRef>
                ),
              }))}
            />
          </Card>
        </div>
      ))}
    </ReadingLayout>
  );
}

function PaperFindings({ paper }: { paper: FoundPaper }) {
  const [open, setOpen] = useState(false);
  const rows = paper.result?.rows.length ?? 0;
  const heading = `found-${paper.paperId}`;
  const body = `${heading}-rows`;
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-3">
      <h4 id={heading} className="font-semibold">
        {paper.title}
      </h4>
      {paper.unread ? (
        <p className="text-sm text-muted-foreground">{UNREAD[paper.unread]}</p>
      ) : rows === 0 ? (
        <p className="text-sm text-muted-foreground">The run holds no rows for this paper.</p>
      ) : (
        <>
          <div>
            <Button variant="secondary" aria-expanded={open} aria-controls={body} onClick={() => setOpen(!open)}>
              {open ? "Hide its findings" : "Show its findings"}
            </Button>
          </div>
          <div id={body} className="flex flex-col gap-3">
            {open && <PaperRows paper={paper} />}
          </div>
        </>
      )}
    </section>
  );
}

/** "What the papers found": the topic's latest finished run, its effects plotted and each paper's findings cited into the paper. */
export default function Findings({ topicId }: { topicId: string }) {
  const { data, error, isPending, refetch } = useFindings(topicId);
  if (isPending) return <LoadingState label="Loading the run's results" lines={2} />;
  if (isRefusal(error))
    return (
      <Notice tone="info">
        {refusal(error, {
          unavailable: "Run results are not available yet.",
          fallback: "The run's results could not be loaded.",
          notMember: "Only this topic's members can see its run results.",
        })}
      </Notice>
    );
  if (error) return <ErrorState onRetry={refetch}>The run&rsquo;s results could not be loaded.</ErrorState>;
  if (!data) return <EmptyState>Results across the papers appear here once a run over them finishes.</EmptyState>;
  return (
    <div className="mt-2 flex flex-col gap-6">
      <p>
        From run {data.run.name}, recorded {formatDateTime(data.run.recorded ?? "")}.
      </p>
      <Effects run={data.run} papers={data.papers} agreed={data.agreed} />
      <section aria-labelledby="found-papers" className="flex flex-col gap-4">
        <h3 id="found-papers" className="font-bold">
          Paper by paper
        </h3>
        {data.papers.map((paper) => (
          <PaperFindings key={paper.paperId} paper={paper} />
        ))}
      </section>
    </div>
  );
}
