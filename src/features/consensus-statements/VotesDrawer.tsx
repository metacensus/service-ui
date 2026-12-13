import formatIsoDate from "@/functions/formatIsoDate";
import { useUsers } from "@/hooks/useUsers";
import { sameEntityId } from "@/lib/entityId";
import type { UserRecord, VoteRecord } from "@metacensus/library-api";
import { Chip, Drawer } from "@metacensus/library-ui";
import type { Prop } from "../../../types/Prop";
import { positionOf } from "./positions";
import { StatementHeatmap } from "./StatementHeatmap";
import { excerptForCitation, parseStatementCitation } from "./statementCitations";

type VoteListProps = {
  statement: string;
  votes: readonly VoteRecord[];
  users: readonly Pick<UserRecord, "id" | "name">[] | undefined;
};

/** Each vote: its voter named, a Chip of their position, their explanation and the words they cite. */
export function VoteList({ statement, votes, users }: VoteListProps) {
  return (
    <ul className="grid gap-4">
      {votes.map((vote) => {
        const position = positionOf(vote.position);
        const name = users?.find((user) => sameEntityId(user.id, vote.userId))?.name;
        const excerpt = excerptForCitation({
          statement,
          citation: parseStatementCitation(vote.citations[0]),
        });
        return (
          <li key={vote.userId} className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{name ?? "A member"}</span>
              {position && <Chip family={position.chip}>{position.label}</Chip>}
            </div>
            {vote.explanation && <p>{vote.explanation}</p>}
            {excerpt && <q className="text-sm italic">{excerpt}</q>}
            {vote.recorded && (
              <span className="text-xs text-muted-foreground">
                {formatIsoDate(vote.recorded)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type VotesDrawerProps = {
  open: boolean;
  onClose: () => void;
  statement: Prop;
  votes: readonly VoteRecord[];
};

export function VotesDrawer({ open, onClose, statement, votes }: VotesDrawerProps) {
  const { data: users } = useUsers();
  return (
    <Drawer open={open} onClose={onClose} title="Votes">
      <div className="grid gap-6">
        <StatementHeatmap statement={statement.description} votes={votes} />
        <VoteList statement={statement.description} votes={votes} users={users} />
      </div>
    </Drawer>
  );
}
