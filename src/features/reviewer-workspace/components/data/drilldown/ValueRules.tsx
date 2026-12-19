// The rules behind a value, in the order the extraction applied them, each a
// step holding the passages it used. Where a passage shows is the caller's.

import type { ReactNode } from "react";
import {
  plainRule,
  sameSource,
  type RuleGroup,
  type ValueRule,
} from "@/features/reviewer-workspace/model/valueRules";
import type { ProvSource } from "@/features/reviewer-workspace/types";

interface Props {
  groups: RuleGroup[];
  /** Findings of a shared value that name no rule. */
  withoutRules: number;
  /** Findings the value covers. */
  total: number;
  shared: boolean;
  /** The field's mode is "stated": the paper prints the value, and the rules confirm it. */
  stated: boolean | undefined;
  /** "value", or "values" for a list field. */
  noun: string;
  /** The passages the page already shows, so `passage` can say a repeat. */
  shown: ProvSource[];
  /** One passage a rule used; `again` where `shown` or an earlier step holds it. */
  passage: (passage: ProvSource, again: boolean) => ReactNode;
}

const findings = (indexes: number[]) =>
  `${indexes.length === 1 ? "Finding" : "Findings"} ${indexes.map((i) => i + 1).join(", ")}`;

/** What the extraction did with the rules, in words true of every rule the contract allows. */
function intro(stated: boolean | undefined, noun: string, rules: number) {
  const these = noun === "values" ? "these values" : "this value";
  const it = noun === "values" ? "them" : "it";
  const rule = rules === 1 ? "this rule" : "these rules";
  const order = rules === 1 ? "" : ", in this order";
  return stated
    ? `The paper prints ${these}. The extraction confirmed ${it} with ${rule}${order}.`
    : `The extraction applied ${rule}${order ? `${order},` : ""} to reach ${these}.`;
}

/** A rule's labelled line: its exact name and version, each said even where the version is empty. */
function RuleLine({ rule }: { rule: ValueRule }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
      <span>
        Rule <code className="font-mono text-foreground">{rule.rule}</code>
      </span>
      <span aria-hidden>·</span>
      <span>
        {rule.version ? `Version ${rule.version}` : "No version given"}
      </span>
    </p>
  );
}

function Steps({
  label,
  rules,
  shown,
  passage,
}: {
  /** Names the list: "Rules in the order applied", with the findings when they differ. */
  label: string;
  rules: ValueRule[];
  shown: ProvSource[];
  passage: Props["passage"];
}) {
  const seen = [...shown];
  return (
    <ol aria-label={label} className="space-y-3">
      {rules.map((rule, index) => (
        <li
          key={`${rule.rule}:${index}`}
          className="flex gap-3 rounded-lg border bg-white p-4"
        >
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mc-fill-solid text-base font-bold text-mc-ink-on-fill"
          >
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-base font-semibold leading-8 text-foreground">
              {plainRule(rule.rule)}
            </h4>
            <RuleLine rule={rule} />
            {rule.passages.length > 0 ? (
              <>
                <p className="mt-3 text-xs font-semibold text-muted-foreground">
                  Passages it used
                </p>
                <ul
                  aria-label={`Passages ${plainRule(rule.rule)} used`}
                  className="mt-1 space-y-2"
                >
                  {rule.passages.map((p, i) => {
                    const again = seen.some((q) => sameSource(q, p));
                    seen.push(p);
                    return <li key={i}>{passage(p, again)}</li>;
                  })}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                The extraction names no passage for this rule.
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The rules as numbered steps, each holding its passages. */
export function RulesList({
  groups,
  withoutRules,
  total,
  shared,
  stated,
  noun,
  shown,
  passage,
}: Props) {
  const split =
    groups.length > 1 ||
    (shared && groups.length === 1 && groups[0]!.rowIndexes.length < total);
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <div key={group.rowIndexes.join()} className="space-y-2">
          {split && (
            <h4 className="text-sm font-semibold text-foreground">
              {findings(group.rowIndexes)}
            </h4>
          )}
          <p className="text-foreground">
            {intro(stated, noun, group.rules.length)}
          </p>
          <Steps
            label={
              split
                ? `Rules in the order applied, ${findings(group.rowIndexes)}`
                : "Rules in the order applied"
            }
            rules={group.rules}
            shown={shown}
            passage={passage}
          />
        </div>
      ))}
      {shared && groups.length === 1 && !split && (
        <p className="text-xs text-muted-foreground">
          Same on all {total} findings.
        </p>
      )}
      {withoutRules > 0 && (
        <p className="text-xs text-amber-800">
          {withoutRules} of {total} findings name no rule for this value.
        </p>
      )}
    </div>
  );
}
