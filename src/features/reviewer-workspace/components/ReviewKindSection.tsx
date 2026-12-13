"use client";

import { Card } from "@metacensus/library-ui";
import type {
  ReviewKindSection as ReviewKindSectionData,
  ReviewTaskRow as ReviewTaskRowData,
} from "../model/reviewTasks";
import { fmt } from "../model/display";
import ReviewTaskRow from "./ReviewTaskRow";

type ReviewKindSectionProps = {
  section: ReviewKindSectionData;
  taskHref: (row: ReviewTaskRowData) => string;
  open: boolean;
  onOpen: (open: boolean) => void;
  confidentOpen: boolean;
  onConfidentOpen: (open: boolean) => void;
};

const ReviewKindSection = ({
  section,
  taskHref,
  open,
  onOpen,
  confidentOpen,
  onConfidentOpen,
}: ReviewKindSectionProps) => {
  const { heading, ambiguous, confident } = section;
  if (ambiguous.length + confident.length === 0) return null;
  const rows = (list: ReviewTaskRowData[]) => (
    <ul className="divide-y divide-border">
      {list.map((r) => (
        <li key={r.task.id}>
          <ReviewTaskRow row={r} href={taskHref(r)} />
        </li>
      ))}
    </ul>
  );

  return (
    <Card
      title={heading}
      level={2}
      as="section"
      meta={`${fmt(section.decided)}/${fmt(section.total)} tasks decided`}
      collapsible
      open={open}
      onOpenChange={onOpen}
    >
      {ambiguous.length > 0 && rows(ambiguous)}
      {confident.length > 0 && (
        <Card
          title={`Confident extractions (${fmt(confident.length)})`}
          level={3}
          collapsible
          open={confidentOpen}
          onOpenChange={onConfidentOpen}
        >
          {rows(confident)}
        </Card>
      )}
    </Card>
  );
};

export default ReviewKindSection;
