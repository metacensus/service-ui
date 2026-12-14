"use client";

import { Card, DescriptionList, SourceRef, type Evidence } from "@metacensus/library-ui";

type ReviewValueDetailProps = {
  evidence: Evidence;
  /** The question's subject in `evidence`. */
  subject: string;
  value: string;
  derivation: string;
  reasoning: string;
};

const ReviewValueDetail = ({
  evidence,
  subject,
  value,
  derivation,
  reasoning,
}: ReviewValueDetailProps) => {
  const shownDerivation = derivation.trim();
  const shownReasoning = reasoning.trim();
  const showDerivation =
    shownDerivation.length > 0 && shownDerivation !== shownReasoning;
  const cited = evidence.links.some((link) => link.subject === subject);
  const items = [
    {
      label: "Value",
      value: (
        <>
          <SourceRef evidence={evidence} subject={subject}>
            {value}
          </SourceRef>
          {!cited && (
            <span data-testid="value-detail-quotes-empty">
              {" "}
              · no direct source citation
            </span>
          )}
        </>
      ),
    },
    ...(showDerivation ? [{ label: "Derivation", value: derivation }] : []),
    { label: "Reasoning", value: shownReasoning ? reasoning : "none recorded" },
  ];

  return (
    <Card
      as="section"
      level={2}
      title="Where the value comes from"
      className="[overflow-wrap:anywhere]"
    >
      <div data-testid="value-detail">
        <DescriptionList items={items} />
      </div>
    </Card>
  );
};

export default ReviewValueDetail;
