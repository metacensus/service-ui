"use client";

import { apiClient } from "@/lib/apiClient";
import { ApiError } from "@metacensus/library-api";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";

/**
 * The paper to extract from: its publication's title heads the page. The
 * contract serves neither the topic's protocol nor the paper's PDF yet, so
 * extraction has nothing to read.
 */
const TopicExtraction = ({
  params: { topicId, paperId },
}: {
  params: { topicId: string; paperId: string };
}) => {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["extraction-paper", topicId, paperId],
    queryFn: async () => {
      const paper = await apiClient.getPaper({ topicId, paperId });
      return apiClient.getPublication({ publicationId: paper.publicationId });
    },
  });

  if (isPending && !error) return <LoadingState label="Loading the paper" />;
  if (error instanceof ApiError && error.status === 404)
    return <EmptyState title="Paper not found">This topic has no such paper.</EmptyState>;
  if (!data)
    return (
      <ErrorState onRetry={() => void refetch()}>The paper could not be loaded.</ErrorState>
    );

  return (
    <div className="my-6 flex flex-col gap-6">
      <PageHeader title={data.title} />
      <EmptyState title="Extraction is not available">
        Extraction needs the topic&apos;s protocol and the paper&apos;s PDF, which the API does not
        serve yet.
      </EmptyState>
    </div>
  );
};

export default TopicExtraction;
