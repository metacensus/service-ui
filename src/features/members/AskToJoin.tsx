import { SignPrompt, signedWriteError } from "@/components/shared/SignedWrite";
import { useCanSign } from "@/hooks/useCanSign";
import { useSelf } from "@/hooks/useGetUserId";
import { Button, StatusChip } from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SyntheticEvent } from "react";
import { proposeAdmissionMutation, selfAdmission } from "./admissions";
import { useAdmissions } from "./hooks";

// Inside a table row, a press here is not the row's.
const own = (event: SyntheticEvent) => event.stopPropagation();

/**
 * A non-member's way into a topic: a `UserAdmit` prop naming themself, which
 * the members vote on. While it is open it shows as pending; a member sees nothing.
 */
export function AskToJoin({ topicId }: { topicId: string }) {
  const { standing } = useAdmissions(topicId);
  const self = useSelf().data;
  const canSign = useCanSign();
  const ask = useMutation(proposeAdmissionMutation(useQueryClient(), topicId));

  if (standing === "asking") return <StatusChip tone="neutral">Request pending</StatusChip>;
  if (standing !== "outside" || !self) return null;
  return (
    <div className="flex flex-col gap-1" onPointerDown={own} onClick={own} onKeyDown={own}>
      <div>
        <Button
          variant="secondary"
          disabled={ask.isPending || !canSign}
          onClick={() => ask.mutate(selfAdmission(self))}
        >
          Ask to join
        </Button>
      </div>
      {ask.isError && (
        <p role="alert" className="text-xs text-mc-alert-ink">
          {signedWriteError(ask.error)}
        </p>
      )}
      {/* The layout's notice says once why a device can't sign, not once per row. */}
      {ask.isPending && <SignPrompt signing="your request" />}
    </div>
  );
}
