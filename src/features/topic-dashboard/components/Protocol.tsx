import AsyncSection from "@/components/shared/AsyncSection";
import { Button, Card, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import { NotAvailable, unavailable, useProtocol } from "@/features/protocol";

type ProtocolProps = {
  protocolQuery: ReturnType<typeof useProtocol>;
  onCreate: () => void;
  onView: () => void;
  onEdit: () => void;
  /** Only the topic's members create or edit its protocol. */
  member: boolean;
};

/** The topic's one protocol: a member creates or edits it, and anyone views it. */
const Protocol = ({ protocolQuery, onCreate, onView, onEdit, member }: ProtocolProps) => (
  <Card
    title="Protocol"
    level={2}
    actions={
      protocolQuery.data && (
        <>
          <Button variant="secondary" onClick={onView}>
            View protocol
          </Button>
          {member && (
            <Button variant="secondary" onClick={onEdit}>
              Edit protocol
            </Button>
          )}
        </>
      )
    }
  >
    <AsyncSection
      query={protocolQuery}
      isEmpty={(protocol) => !protocol}
      empty={
        <EmptyState action={member && <Button variant="secondary" onClick={onCreate}>Create protocol</Button>}>
          This topic has no protocol yet.
        </EmptyState>
      }
      loading={<LoadingState label="Loading the protocol" />}
      error={
        unavailable(protocolQuery.error) ? (
          <NotAvailable onRetry={() => void protocolQuery.refetch()} />
        ) : (
          <ErrorState onRetry={() => void protocolQuery.refetch()}>Could not load the protocol.</ErrorState>
        )
      }
    >
      {(protocol) => <ul className="text-sm">
          {protocol?.sections.map((section) => (
            <li key={section.sectionId}>{section.title}</li>
          ))}
        </ul>}
    </AsyncSection>
  </Card>
);

export default Protocol;
