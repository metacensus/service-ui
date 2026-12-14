"use client";

import { apiClient } from "@/lib/apiClient";
import { RunResults } from "@/features/extraction";
import { ApiError } from "@metacensus/library-api";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@metacensus/library-ui";
import { useQuery } from "@tanstack/react-query";

const TopicExtraction = ({
  params: { topicId, paperId },
}: {
  params: { topicId: string; paperId: string };
}) => {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["extraction-paper", topicId, paperId],
    queryFn: async () => {
      const paper = await apiClient.getPaper({ topicId, paperId });
      return apiClient.unsigned.getPublication({ publicationId: paper.publicationId });
    },
  });

  if (isPending) return <LoadingState label="Loading the paper" />;
  if (error instanceof ApiError && error.status === 404)
    return <EmptyState title="Paper not found">This topic has no such paper.</EmptyState>;
  if (error)
    return (
      <ErrorState onRetry={() => void refetch()}>The paper could not be loaded.</ErrorState>
    );

  return (
    <div className="my-6 flex flex-col gap-6">
      <PageHeader title={data.title} />
      <EmptyState title="No extraction yet">
        Once this paper&apos;s data is extracted, it appears here for review. Papers are added from
        the topic&apos;s Papers page.
      </EmptyState>
    </div>
  );
};

export default TopicExtraction;
