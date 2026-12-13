import { ProtocolEdit } from "@/features/protocol";
import type { Protocol } from "../../../../types/Protocol";

type EditProtocolProps = {
  setDrawerOpen: (open: boolean) => void;
  topicId: string;
  /** Unread: the protocol is loaded by topic. Goes once the topic pages stop passing it. */
  protocol?: Protocol;
};

const EditProtocol = ({ setDrawerOpen, topicId }: EditProtocolProps) => (
  <ProtocolEdit topicId={topicId} onDone={() => setDrawerOpen(false)} />
);

export default EditProtocol;
