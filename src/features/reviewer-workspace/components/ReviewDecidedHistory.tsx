"use client";

import { Card, Timeline, type TimelineEvent } from "@metacensus/library-ui";
import { useRouterLink } from "@/lib/routerLink";
import { fmt } from "../model/display";
import type { DecidedTaskEntry, ReviewTaskRow } from "../model/reviewTasks";

type ReviewDecidedHistoryProps = {
  entries: DecidedTaskEntry[];
  taskHref: (row: ReviewTaskRow) => string;
};

const ReviewDecidedHistory = ({ entries, taskHref }: ReviewDecidedHistoryProps) => {
  const routerLink = useRouterLink();
  const events: TimelineEvent[] = entries.map(
    ({ row, action, reviewer, at, seeded }) => {
      const link = routerLink(taskHref(row));
      return {
        id: row.task.id,
        at,
        actor: { kind: "person", name: reviewer },
        act: (
          <a {...link.linkProps} href={link.href} data-task-id={row.task.id}>
            {row.task.paperLabel} · {row.task.title} → <strong>{action}</strong>
          </a>
        ),
        detail: seeded ? "Simulated seed" : undefined,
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
