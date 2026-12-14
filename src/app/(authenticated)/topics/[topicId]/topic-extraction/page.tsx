"use client";

import { ResultsIndex, RunPicker } from "@/features/extraction";
import ReviewSubNav from "@/features/reviewer-workspace/components/ReviewSubNav";
import { PageHeader } from "@metacensus/library-ui";

const TopicExtractionIndex = ({ params: { topicId } }: { params: { topicId: string } }) => (
  <div>
    <ReviewSubNav topicId={topicId} />
    <div className="my-6 flex flex-col gap-6">
      <PageHeader
        title="Papers with results"
        description="Open a paper to read its extracted rows and the evidence behind them."
        actions={<RunPicker topicId={topicId} />}
      />
      <ResultsIndex topicId={topicId} />
    </div>
  </div>
);

export default TopicExtractionIndex;
