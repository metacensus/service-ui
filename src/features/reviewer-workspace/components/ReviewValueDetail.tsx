"use client";

import { Card, DescriptionList } from "@metacensus/library-ui";
import type { ProvSource } from "../types";

type ReviewValueDetailProps = {
  sources: ProvSource[];
  derivation: string;
  reasoning: string;
  activeSource?: ProvSource | null;
  onSourceSelect?: (source: ProvSource) => void;
};

const ReviewValueDetail = ({
  sources,
  derivation,
  reasoning,
  activeSource,
  onSourceSelect,
}: ReviewValueDetailProps) => {
  const shownDerivation = derivation.trim();
  const shownReasoning = reasoning.trim();
  const showDerivation =
    shownDerivation.length > 0 && shownDerivation !== shownReasoning;
  const items = [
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
      <div data-testid="value-detail" className="flex flex-col gap-4">
        {sources.length > 0 ? (
          <ol data-testid="value-detail-quotes" className="flex flex-col gap-3">
            {sources.map((source, index) => (
              <li
                key={`${source.location}:${source.page}:${index}`}
                className={`border-l-2 pl-3 ${
                  activeSource === source
                    ? "border-mc-line-accent"
                    : "border-border"
                }`}
              >
                <button
                  type="button"
                  data-testid={`value-quote-${index}`}
                  aria-current={activeSource === source ? "true" : undefined}
                  className="block w-full min-w-0 text-left"
                  onClick={() => onSourceSelect?.(source)}
                >
                  <span className="block italic">“{source.quote}”</span>
                  <span className="mt-1 block text-sm">
                    Source {index + 1} of {sources.length} · article page{" "}
                    {source.page}
                  </span>
                  <span className="block text-sm">{source.location}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p data-testid="value-detail-quotes-empty">
            No direct source citation for this value.
          </p>
        )}
        <DescriptionList items={items} />
      </div>
    </Card>
  );
};

export default ReviewValueDetail;
