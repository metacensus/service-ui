"use client";

import { Card, Timeline, type TimelineEvent } from "@metacensus/library-ui";
import { useRouterLink } from "@/lib/routerLink";
import { fmt } from "../model/display";
import type { DecidedTaskEntry, ReviewTaskRow } from "../model/reviewTasks";

type ReviewDecidedHistoryProps = {
  entries: DecidedTaskEntry[];
  taskHref: (row: ReviewTaskRow) => string;
  /** A member's name, by user id. */
  nameOf: (userId: string) => string;
};

const ReviewDecidedHistory = ({ entries, taskHref, nameOf }: ReviewDecidedHistoryProps) => {
  const routerLink = useRouterLink();
  const events: TimelineEvent[] = entries.map(
    ({ row, state, userId, at }) => {
      const link = routerLink(taskHref(row));
      return {
        id: row.task.id,
        at,
        actor: { kind: "person", name: nameOf(userId) },
        act: (
          <a {...link.linkProps} href={link.href} data-task-id={row.task.id}>
            {row.task.paperLabel} · {row.task.title} → <strong>{state}</strong>
          </a>
        ),
      };
    }
  );

  return (
    <div data-testid="decided-history">
      <Card
        title={`Decided history (${fmt(entries.length)})`}
        level={2}
        collapsible
      >
        {events.length === 0 ? (
          <p>No tasks decided yet.</p>
        ) : (
          <Timeline label="Decided tasks" order="newest" events={events} />
        )}
      </Card>
    </div>
  );
};

export default ReviewDecidedHistory;
