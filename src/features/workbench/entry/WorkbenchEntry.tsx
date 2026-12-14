import NewExploration from "./NewExploration";
import PastExplorations from "./PastExplorations";

const WorkbenchEntry = ({ topicId }: { topicId: string }) => (
  <article className="mx-auto mt-6 flex w-full max-w-[640px] flex-col gap-10">
    <NewExploration topicId={topicId} />
    <PastExplorations topicId={topicId} />
  </article>
);

export default WorkbenchEntry;
