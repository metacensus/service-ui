import { BulkImportPapers } from "@/components/forms/CreateProtocol/BulkImportPapers";
import { useTopic } from "@/hooks/useTopics";
import {
  Button,
  DataTable,
  type DataTableColumn,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@metacensus/library-ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { format } from "date-fns";
import { useState } from "react";
import { type PaperRow, papersQuery } from "../data/papers";
import { authorsLine, identifiersLine } from "../model/publication";
import { AddPaperDialog } from "./AddPaper";

/**
 * Every paper's stage until the server owns it (library-api#135): the contract
 * carries none, so a paper is where adding puts it.
 */
const GATHERED = "Abstracts Gathered";

const columns = [
  { key: "title", header: "Title", value: (row) => row.publication.title, sortable: true },
  { key: "authors", header: "Authors", value: (row) => authorsLine(row.publication.authors) },
  { key: "journal", header: "Journal", value: (row) => row.publication.journal, sortable: true },
  { key: "published", header: "Published", value: (row) => row.publication.published },
  { key: "identifiers", header: "Identifiers", value: (row) => identifiersLine(row.publication.identifiers) },
  { key: "stage", header: "Stage", value: () => GATHERED, facet: true },
  {
    key: "added",
    header: "Added",
    value: (row) => row.recorded ?? "",
    render: (row) => (row.recorded ? format(new Date(row.recorded), "d MMM yyyy") : ""),
    sortable: true,
  },
] satisfies DataTableColumn<PaperRow>[];

/** A topic's papers: listed, opened, added one by DOI or PMID, or imported from PubMed. */
export function Papers({ topicId }: { topicId: string }) {
  const papers = useQuery(papersQuery(topicId));
  const topic = useTopic(topicId);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

  const addButton = <Button onClick={() => setAdding(true)}>Add paper</Button>;

  return (
    <div className="mt-6 grid gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => setImporting(true)}>
          Import from PubMed
        </Button>
        {addButton}
      </div>

      {papers.isPending ? (
        <LoadingState label="Loading papers" />
      ) : papers.isError ? (
        <ErrorState onRetry={() => papers.refetch()}>
          Could not load this topic&apos;s papers: {papers.error.message}
        </ErrorState>
      ) : papers.data.length === 0 ? (
        <EmptyState title="No papers yet" action={addButton}>
          Add a paper by its DOI or PMID, or import papers from PubMed.
        </EmptyState>
      ) : (
        <DataTable
          label="Papers"
          filterLabel="Search papers"
          rows={papers.data}
          columns={columns}
          rowKey={(row) => row.id}
          defaultSort={{ column: "added", direction: "descending" }}
          onOpen={(row) =>
            void navigate({
              to: "/topics/$topicId/topic-papers/$paperId",
              params: { topicId, paperId: row.id },
            })
          }
        />
      )}

      <AddPaperDialog
        open={adding}
        onClose={() => setAdding(false)}
        topicId={topicId}
        topicName={topic.data?.name}
      />
      <Drawer
        open={importing}
        onClose={() => setImporting(false)}
        side="end"
        title="Import from PubMed"
        className="w-[min(64rem,calc(100vw-3rem))]"
      >
        {importing && (
          <BulkImportPapers
            topicId={topicId}
            onSuccess={() => {
              void queryClient.invalidateQueries({ queryKey: papersQuery(topicId).queryKey });
              setImporting(false);
            }}
          />
        )}
      </Drawer>
    </div>
  );
}
