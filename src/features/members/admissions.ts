import { propsQuery } from "@/hooks/useProps";
import { apiClient } from "@/lib/apiClient";
import { Prop_Type, type Member, type PropRecord } from "@metacensus/library-api";
import { mutationOptions, type QueryClient } from "@tanstack/react-query";

/** A `UserAdmit` prop, which always names its user. */
export type Admission = PropRecord & { target: { userId: string } };

/**
 * A topic's pending admissions: its `UserAdmit` props whose user is not yet a
 * member. A passed prop admits its user, so membership is what closes one.
 */
export const pendingAdmissions = (
  props: readonly PropRecord[],
  members: readonly Member[]
): Admission[] => {
  const memberIds = new Set(members.map((member) => member.id));
  return props.filter(
    (prop): prop is Admission =>
      prop.type === Prop_Type.UserAdmit &&
      !!prop.target?.userId &&
      !memberIds.has(prop.target.userId)
  );
};

export type NewAdmission = { userId: string; description: string };

/** Proposes admitting `userId`, signed by the caller; the server records the caller as its author. */
export const proposeAdmissionMutation = (queryClient: QueryClient, topicId: string) =>
  mutationOptions({
    mutationFn: ({ userId, description }: NewAdmission) =>
      apiClient.createProp({
        topicId,
        content: { topicId, type: Prop_Type.UserAdmit, description, target: { userId } },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: propsQuery(topicId).queryKey }),
  });
