import { useTopicVotes } from "@/hooks/useProps";
import { Vote_Position } from "@metacensus/library-api";
import { Button, DataTable, ErrorState, PlusIcon, type DataTableColumn } from "@metacensus/library-ui";
import { useState } from "react";
import { AdmissionVoteDialog, positionLabel } from "./AdmissionVoteDialog";
import type { Admission } from "./admissions";
import { useAdmissions, useTopicMembers, useUserNames, useUsers } from "./hooks";
import { ProposeAdmissionDialog } from "./ProposeAdmissionDialog";
import { memberName, type TopicMember } from "./queries";

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const formatDate = (iso: string | undefined) => (iso ? date.format(new Date(iso)) : "");

const memberColumns: DataTableColumn<TopicMember>[] = [
  { key: "name", header: "Name", value: memberName, sortable: true },
  { key: "email", header: "Email", value: (member) => member.user?.email ?? "", sortable: true },
  {
    key: "joined",
    header: "Joined",
    value: (member) => member.joined ?? "",
    render: (member) => formatDate(member.joined),
    sortable: true,
  },
];

/** A topic's members, and the admissions they vote on. */
export function MembersPage({ topicId }: { topicId: string }) {
  const { members, isPending, isError, refetch } = useTopicMembers(topicId);

  return (
    <div className="mt-6 flex w-full flex-col gap-8">
      {isError && !members ? (
        <ErrorState onRetry={() => void refetch()}>The members did not load.</ErrorState>
      ) : (
        <DataTable
          label="Members"
          filterLabel="Filter members"
          rows={members ?? []}
          columns={memberColumns}
          rowKey={(member) => member.id}
          defaultSort={{ column: "joined", direction: "ascending" }}
          loading={isPending}
          empty="No one has joined this topic yet."
        />
      )}
      <Admissions topicId={topicId} members={members ?? []} />
    </div>
  );
}

function Admissions({ topicId, members }: { topicId: string; members: TopicMember[] }) {
  const { pending, isPending, isError, refetch, self, standing } = useAdmissions(topicId);
  const votes = useTopicVotes(topicId);
  const users = useUsers();
  const names = useUserNames((pending ?? []).flatMap((a) => [a.target.userId, a.authorId ?? ""]).filter(Boolean));
  const [proposing, setProposing] = useState(false);
  const [voting, setVoting] = useState<Admission>();

  const isMember = standing === "member";
  const nameOf = (userId: string | undefined) => (userId ? (names[userId] ?? userId) : "");
  const votesOf = (admission: Admission) => (votes.data ?? []).filter((vote) => vote.propId === admission.id);
  const mineOf = (admission: Admission) => votesOf(admission).find((vote) => vote.userId === self);
  const tally = (admission: Admission, position: Vote_Position) =>
    votesOf(admission).filter((vote) => vote.position === position).length;

  const excluded = new Set([
    ...members.map((member) => member.id),
    ...(pending ?? []).map((admission) => admission.target.userId),
  ]);
  const candidates = (users.data ?? []).filter((user) => !excluded.has(user.id));

  const columns: DataTableColumn<Admission>[] = [
    { key: "name", header: "Person", value: (a) => nameOf(a.target.userId), sortable: true },
    { key: "reason", header: "Why", value: (a) => a.description },
    { key: "author", header: "Proposed by", value: (a) => nameOf(a.authorId), sortable: true },
    {
      key: "proposed",
      header: "Proposed",
      value: (a) => a.recorded ?? "",
      render: (a) => formatDate(a.recorded),
      sortable: true,
    },
    {
      key: "votes",
      header: "Votes",
      value: (a) => tally(a, Vote_Position.For) - tally(a, Vote_Position.Against),
      render: (a) => `${tally(a, Vote_Position.For)} for, ${tally(a, Vote_Position.Against)} against`,
    },
    ...(isMember
      ? [
          {
            key: "vote",
            header: "Your vote",
            value: (a: Admission) => positionLabel(mineOf(a)?.position ?? Vote_Position.Unspecified) ?? "",
            render: (a: Admission) => (
              <Button variant="text" onClick={() => setVoting(a)}>
                {positionLabel(mineOf(a)?.position ?? Vote_Position.Unspecified) ?? "Vote"}
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <section className="flex flex-col gap-4" aria-labelledby="pending-admissions">
      <div className="flex items-center justify-between gap-4">
        <h2 id="pending-admissions" className="text-xl font-bold">
          Pending admissions
        </h2>
        {isMember && (
          <Button onClick={() => setProposing(true)} disabled={!users.data}>
            <PlusIcon /> Propose an admission
          </Button>
        )}
      </div>
      {isError ? (
        <ErrorState onRetry={refetch}>The pending admissions did not load.</ErrorState>
      ) : (
        <DataTable
          label="Pending admissions"
          filterLabel="Filter admissions"
          rows={pending ?? []}
          columns={columns}
          rowKey={(a) => a.id}
          defaultSort={{ column: "proposed", direction: "descending" }}
          loading={isPending}
          empty="No admission is waiting on a vote."
        />
      )}
      {isMember && (
        <ProposeAdmissionDialog
          open={proposing}
          onClose={() => setProposing(false)}
          topicId={topicId}
          candidates={candidates}
        />
      )}
      {voting && self && (
        <AdmissionVoteDialog
          open
          onClose={() => setVoting(undefined)}
          topicId={topicId}
          admission={voting}
          name={nameOf(voting.target.userId)}
          userId={self}
          mine={mineOf(voting)}
        />
      )}
    </section>
  );
}
