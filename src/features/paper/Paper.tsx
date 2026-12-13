import { ApiError, type Author } from "@metacensus/library-api";
import {
  DescriptionList,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";
import { paperQuery } from "./queries";

const name = ({ literal, given, family }: Author) =>
  literal || [given, family].filter(Boolean).join(" ");

/** A paper's publication: its title, where and when it appeared, who wrote it, and its abstract. */
export default function Paper({ topicId, paperId }: { topicId: string; paperId: string }) {
  const { data, error, isPending, refetch } = useQuery(paperQuery(topicId, paperId));

  if (isPending && !error) return <LoadingState label="Loading the paper" />;
  if (error instanceof ApiError && error.status === 404)
    return <EmptyState title="Paper not found">This topic has no such paper.</EmptyState>;
  if (!data)
    return (
      <ErrorState onRetry={() => void refetch()}>The paper could not be loaded.</ErrorState>
    );

  const { title, journal, published, doi, pmid, abstract, authors } = data.publication;
  const items = [
    { label: "Authors", value: authors.map(name).filter(Boolean).join(", ") },
    { label: "DOI", value: doi },
    { label: "PMID", value: pmid },
    { label: "Published", value: published },
  ].filter((item) => item.value);

  return (
    <div className="my-6 flex flex-col gap-6">
      <PageHeader
        title={title}
        description={[journal, published].filter(Boolean).join(" · ") || undefined}
      />
      {items.length > 0 && <DescriptionList items={items} />}
      {abstract && <p>{abstract}</p>}
    </div>
  );
}
