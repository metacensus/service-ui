import AsyncSection from "@/components/shared/AsyncSection";
import { Button, Card, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { UseQueryResult } from "@tanstack/react-query";
import type { Protocol as ProtocolRecord } from "../../../../types/Protocol";

type ProtocolProps = {
  protocolQuery: UseQueryResult<ProtocolRecord | null, Error>;
  onCreate: () => void;
  onView: () => void;
  onEdit: () => void;
};

/** The topic's one protocol: create it, or view and edit it. */
const Protocol = ({ protocolQuery, onCreate, onView, onEdit }: ProtocolProps) => (
  <Card
    title="Protocol"
    level={2}
    actions={
      protocolQuery.data && (
        <>
          <Button variant="secondary" onClick={onView}>
            View protocol
          </Button>
          <Button variant="secondary" onClick={onEdit}>
            Edit protocol
          </Button>
        </>
      )
    }
  >
    <AsyncSection
      query={protocolQuery}
      isEmpty={(protocol) => !protocol}
      empty={
        <EmptyState action={<Button variant="secondary" onClick={onCreate}>Create protocol</Button>}>
          This topic has no protocol yet.
        </EmptyState>
      }
      loading={<LoadingState label="Loading the protocol" />}
      error={<ErrorState onRetry={() => void protocolQuery.refetch()}>Could not load the protocol.</ErrorState>}
    >
      {(protocol) => <p className="text-sm">{protocol?.title}</p>}
    </AsyncSection>
  </Card>
);

export default Protocol;
