"use client";

import UserAvatar from "@/components/partials/UserAvatar";
import TableSimple from "@/components/shared/TableSimple";
import { useMembers } from "@/hooks/useTopics";
import AsyncSection from "@/components/shared/AsyncSection";

const columns = [
  { content: <span>Name</span>, className: "text-lg", columnId: "name" },
];

interface Props {
  params: { topicId: string };
}

const TopicContributors = ({ params }: Props) => {
  const contributors = useMembers(params.topicId);

  return (
    <AsyncSection
      className="w-full flex flex-col mt-6"
      query={contributors}
      isEmpty={(members) => members.length === 0}
      empty={<p>No one has joined this topic yet.</p>}
      error={<p role="alert">Could not load contributors. Please try again later.</p>}
    >
      {(members) => (
        <TableSimple
          columns={columns}
          rows={members.map(({ name }) => [
            {
              content: <UserAvatar name={name} />,
              className: "text-wrap",
              columnId: "name",
            },
          ])}
        />
      )}
    </AsyncSection>
  );
};

export default TopicContributors;
