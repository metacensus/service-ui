// The rules behind a value, in the order the engine applied them, each with the passages it used.

import {
  plainRule,
  sameSource,
  type RuleGroup,
  type ValueRule,
} from "@/features/reviewer-workspace/model/valueRules";
import type { ProvSource } from "@/features/reviewer-workspace/types";
import { PassageLink, SourceCard } from "./Passage";

interface Props {
  groups: RuleGroup[];
  /** Findings of a shared value that name no rule. */
  withoutRules: number;
  /** Findings the value covers. */
  total: number;
  shared: boolean;
  /** The field's mode is "stated": the paper prints the value, and its rules confirm it. */
  stated: boolean | undefined;
  /** The passages shown above as the value's sources. */
  sources: ProvSource[];
  /** "value", or "values" for a list field. */
  noun: string;
  active: ProvSource | null;
  onSelect: (source: ProvSource) => void;
}

const findings = (indexes: number[]) =>
  `${indexes.length === 1 ? "Finding" : "Findings"} ${indexes.map((i) => i + 1).join(", ")}`;

/** What the rules did, in words true of every rule the contract allows. */
const intro = (stated: boolean | undefined, noun: string) =>
  stated === undefined
    ? "Applied in this order."
    : stated
      ? `The paper prints ${noun === "values" ? "these values" : "this value"}. These rules confirmed ${noun === "values" ? "them" : "it"}, in this order.`
      : `These rules, in this order, made ${noun === "values" ? "these values" : "this value"} or reworded ${noun === "values" ? "them" : "it"}.`;

function RuleName({ rule }: { rule: ValueRule }) {
  const plain = plainRule(rule.rule);
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <strong className="font-semibold text-foreground">{plain}</strong>
      {plain !== rule.rule && (
        <code className="font-mono text-xs text-muted-foreground">
          {rule.rule}
        </code>
      )}
      {rule.version && (
        <span className="text-xs text-muted-foreground">
          version {rule.version}
        </span>
      )}
    </span>
  );
}

/** A passage shows in full where it first appears on the panel, and as a link to it after. */
function Steps({
  label,
  rules,
  shown,
  active,
  onSelect,
}: {
  /** Names the list: "Rules in the order applied", with the findings when they differ. */
  label: string;
  rules: ValueRule[];
  shown: ProvSource[];
  active: ProvSource | null;
  onSelect: (source: ProvSource) => void;
}) {
  const seen = [...shown];
  return (
    <ol aria-label={label} className="list-decimal space-y-3 pl-5 marker:font-semibold marker:text-muted-foreground">
      {rules.map((rule, index) => (
        <li key={`${rule.rule}:${index}`} className="pl-1">
          <RuleName rule={rule} />
          {rule.passages.length > 0 ? (
            <>
              <p className="mt-1 text-xs text-muted-foreground">
                Passages it used
              </p>
              <ul
                aria-label={`Passages ${plainRule(rule.rule)} used`}
                className="mt-1 space-y-2"
              >
                {rule.passages.map((passage, i) => {
                  const again = seen.some((p) => sameSource(p, passage));
                  seen.push(passage);
                  const isActive = sameSource(active, passage);
                  return (
                    <li key={i}>
                      {again ? (
                        <PassageLink
                          source={passage}
                          active={isActive}
                          onSelect={() => onSelect(passage)}
                        />
                      ) : (
                        <SourceCard
                          source={passage}
                          index={0}
                          total={1}
                          active={isActive}
                          onSelect={() => onSelect(passage)}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              This rule names no passage.
            </p>
          )}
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
  sources,
  noun,
  active,
  onSelect,
}: Props) {
  const split =
    groups.length > 1 ||
    (shared && groups.length === 1 && groups[0]!.rowIndexes.length < total);
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">{intro(stated, noun)}</p>
      {shared && groups.length === 1 && !split && (
        <p className="text-xs text-muted-foreground">
          Same on all {total} findings.
        </p>
      )}
      {groups.map((group) => (
        <div key={group.rowIndexes.join()} className="space-y-2">
          {split && (
            <h4 className="text-sm font-semibold text-foreground">
              {findings(group.rowIndexes)}
            </h4>
          )}
          <Steps
            label={split ? `Rules in the order applied, ${findings(group.rowIndexes)}` : "Rules in the order applied"}
            rules={group.rules}
            shown={sources}
            active={active}
            onSelect={onSelect}
          />
        </div>
      ))}
      {withoutRules > 0 && (
        <p className="text-xs text-amber-800">
          {withoutRules} of {total} findings name no rule for this value.
        </p>
      )}
    </div>
  );
}
