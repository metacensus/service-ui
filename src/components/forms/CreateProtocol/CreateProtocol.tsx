import { ProtocolCreate } from "@/features/protocol";

type CreateProtocolProps = {
  setDrawerOpen: (open: boolean) => void;
  topicId: string;
};

const CreateProtocol = ({ setDrawerOpen, topicId }: CreateProtocolProps) => (
  <ProtocolCreate topicId={topicId} onDone={() => setDrawerOpen(false)} />
);

export default CreateProtocol;
