import { ProtocolView } from "@/features/protocol";

type TopicProtocolViewProps = {
  topicId: string;
};

const TopicProtocolView = ({ topicId }: TopicProtocolViewProps) => (
  <ProtocolView topicId={topicId} />
);

export default TopicProtocolView;
