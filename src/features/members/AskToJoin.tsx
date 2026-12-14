import { SignPrompt, signsProps, signedWriteError } from "@/components/shared/SignedWrite";
import { useCanSign } from "@/hooks/useCanSign";
import { useSelf } from "@/hooks/useGetUserId";
import { Button, StatusChip } from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { proposeAdmissionMutation, selfAdmission } from "./admissions";
import { useAdmissions } from "./hooks";

/**
 * A non-member's way into a topic: a `UserAdmit` prop naming themself, which
 * the members vote on.
 */
export function AskToJoin({ topicId }: { topicId: string }) {
  const { standing } = useAdmissions(topicId);
  const self = useSelf().data;
  const canSign = useCanSign();
  const ask = useMutation(proposeAdmissionMutation(useQueryClient(), topicId));

  if (standing === "asking") return <StatusChip tone="neutral">Request pending</StatusChip>;
  if (standing !== "outside" || !self) return null;
  return (
    <div className="flex flex-col gap-1">
      <div>
        <Button
          signs
          variant="secondary"
          disabled={ask.isPending}
          {...signsProps(canSign, () => ask.mutate(selfAdmission(self)))}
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
