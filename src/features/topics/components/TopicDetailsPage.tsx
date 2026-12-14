import { formatDate } from "@/lib/date";
import { AskToJoin } from "@/features/members";
import { groupMembers } from "@/components/partials/topics/TopicGroupMembers";
import { useProps } from "@/hooks/useProps";
import { useMembers, useTopic, type NamedMember } from "@/hooks/useTopics";
import { DescriptionList, EmptyState, ErrorState, LoadingState } from "@metacensus/library-ui";
import type { TopicRecord } from "@metacensus/library-api";
import { topicQuestion } from "../data/topicQuestion";

export function TopicDetailsPage({ topicId }: { topicId: string }) {
  const topic = useTopic(topicId);
  const members = useMembers(topicId);
  const props = useProps(topicId);

  if (topic.isPending) return <LoadingState label="Loading the topic" />;
  if (topic.isError)
    return <ErrorState onRetry={() => void topic.refetch()}>We couldn't load this topic.</ErrorState>;

  return (
    <div className="mt-6 flex flex-col gap-8">
      <AskToJoin topicId={topicId} />
      <TopicDetails
        topic={topic.data}
        question={props.data && topicQuestion(props.data)}
        memberCount={members.data?.length}
      />
      <section className="flex flex-col gap-4" aria-labelledby="topic-members">
        <h2 id="topic-members" className="text-xl font-bold">
          Members
        </h2>
        {members.isPending ? (
          <LoadingState label="Loading the members" />
        ) : members.isError ? (
          <ErrorState onRetry={() => void members.refetch()}>We couldn't load the members.</ErrorState>
        ) : (
          <TopicMembers members={members.data} />
        )}
      </section>
    </div>
  );
}

export function TopicDetails({
  topic,
  question,
  memberCount,
}: {
  topic: TopicRecord;
  question?: string;
  memberCount?: number;
}) {
  return (
    <DescriptionList
      items={[
        { label: "Name", value: topic.name },
        { label: "Description", value: topic.description },
        ...(question ? [{ label: "Question", value: question }] : []),
        {
          label: "Created",
          value: topic.recorded ? formatDate(topic.recorded) : "—",
        },
        { label: "Members", value: memberCount ?? "—" },
      ]}
    />
  );
}

function TopicMembers({ members }: { members: NamedMember[] }) {
  if (members.length === 0)
    return <EmptyState title="No members yet">No one has joined this topic yet.</EmptyState>;
  return (
    <ul className="flex flex-col gap-2">
      {groupMembers(members).map((member) => (
        <li key={member.id}>
          {member.name}
          {member.hypothetical && (
            <span className="ml-2 text-xs italic text-muted-foreground">hypothetical</span>
          )}
        </li>
      ))}
    </ul>
  );
}
