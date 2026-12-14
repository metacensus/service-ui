import { ProtocolEdit } from "@/features/protocol";

type EditProtocolProps = {
  setDrawerOpen: (open: boolean) => void;
  topicId: string;
};

const EditProtocol = ({ setDrawerOpen, topicId }: EditProtocolProps) => (
  <ProtocolEdit topicId={topicId} onDone={() => setDrawerOpen(false)} />
);

export default EditProtocol;
