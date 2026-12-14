"use client";

import {
  Button,
  Excerpt,
  Field,
  FieldError,
  Input,
  Label,
  RadioGroup,
  StatusChip,
  Textarea,
} from "@metacensus/library-ui";
import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import { useState } from "react";
import { parseCorrectionValue } from "../model/correctionValue";
import { stateTone, type RowReviewState } from "../model/rowStatus";
import type { CorrectedPayload } from "../types";

type ActionControlsProps = {
  state: RowReviewState;
  reviewerName: string | null;
  /** Checked questions of a task with several; the decision applies to them. */
  selectedCount?: number;
  fieldType?: string | null;
  originalValue: unknown;
  /** A passage selected in the paper, which a correction cites. */
  selection?: PdfAnchor | null;
  onApprove: () => Promise<unknown>;
  onCorrect: (corrected: CorrectedPayload) => Promise<unknown>;
  onFlag: (reason: string) => Promise<unknown>;
};

type Choice = "approve" | "correct" | "flag";

/** A correction, citing the passage selected in the paper as `producer`'s. */
export function correctionPayload(
  value: unknown,
  note: string,
  selection: PdfAnchor | null,
  producer: string | undefined,
  time: string,
): CorrectedPayload {
  return {
    value,
    ...(note.trim() ? { note: note.trim() } : {}),
    ...(selection && producer
      ? {
          evidence: {
            ...selection,
            body: { producer, method: "select" as const, time },
          },
        }
      : {}),
  };
}

// Approve / correct / flag for one value, or for the checked questions when
// `selectedCount` is given (Correct then needs exactly one). The form stays
// disabled with a visible reason until reviewer identity exists; the latest
// decision is always shown so re-deciding is explicit, never silent.
const ActionControls = ({
  state,
  reviewerName,
  selectedCount,
  fieldType,
  originalValue,
  selection = null,
  onApprove,
  onCorrect,
  onFlag,
}: ActionControlsProps) => {
  const [picked, setPicked] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [correctedValue, setCorrectedValue] = useState("");
  const [correctedNote, setCorrectedNote] = useState("");
  const [flagReason, setFlagReason] = useState("");

  const multi = selectedCount !== undefined;
  const k = selectedCount?.toLocaleString("en-US");
  const canCorrect = !multi || selectedCount === 1;
  const hasReviewer = Boolean(reviewerName?.trim());
  const noneChecked = selectedCount === 0;
  const disabled = !hasReviewer || busy || noneChecked;
  const choice: Choice | null =
    picked === "correct" && !canCorrect ? null : picked;
  const isDate = fieldType?.trim().toLowerCase() === "date";
  const scope = multi ? `${k} selected` : "";

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setPicked(null);
      setCorrectedValue("");
      setCorrectedNote("");
      setFlagReason("");
    } catch {
      setError("Could not record the decision. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (choice === "approve") return void run(onApprove);
    if (choice === "flag") {
      if (!flagReason.trim()) return;
      return void run(() => onFlag(flagReason.trim()));
    }
    if (choice === "correct") {
      const parsed = parseCorrectionValue(
        correctedValue,
        fieldType,
        originalValue,
      );
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      void run(() =>
        onCorrect(
          correctionPayload(
            parsed.value,
            correctedNote,
            selection,
            reviewerName?.trim(),
            new Date().toISOString(),
          ),
        ),
      );
    }
  };

  const ready =
    choice === "approve" ||
    (choice === "correct" && correctedValue.trim() !== "") ||
    (choice === "flag" && flagReason.trim() !== "");
  const submitLabel =
    choice === null
      ? "Decide"
      : choice === "correct"
        ? "Save correction"
        : choice === "flag"
          ? multi
            ? `Flag ${scope}`
            : "Flag for follow-up"
          : multi
            ? `Approve ${scope}`
            : "Approve";

  return (
    <form
      data-testid={multi ? "task-decision-controls" : undefined}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {state !== "open" && (
        <p className="flex items-center gap-2 text-sm">
          Latest decision{" "}
          <StatusChip tone={stateTone(state)}>{state}</StatusChip>
        </p>
      )}
      <RadioGroup
        label={multi ? `Decision on the ${scope}` : "Decision"}
        name="decision"
        disabled={disabled}
        value={choice}
        onChange={(value) => {
          setPicked(value);
          setError(null);
        }}
        options={[
          { value: "approve", label: "Approve" },
          {
            value: "correct",
            label: "Correct",
            disabled: !canCorrect,
            description:
              multi && !canCorrect
                ? "needs exactly one checked question"
                : undefined,
          },
          { value: "flag", label: "Flag for follow-up" },
        ]}
      />
      {choice === "correct" && (
        <>
          <Field error={error}>
            <Label>Corrected value</Label>
            <Input
              type={isDate ? "date" : "text"}
              value={correctedValue}
              onChange={(e) => setCorrectedValue(e.target.value)}
              placeholder={isDate ? undefined : "The value the source supports"}
            />
          </Field>
          <Field>
            <Label>Note (optional)</Label>
            <Textarea
              rows={2}
              value={correctedNote}
              onChange={(e) => setCorrectedNote(e.target.value)}
              placeholder="Why the extracted value was wrong"
            />
          </Field>
          {selection ? (
            <div data-testid="correction-evidence">
              <p className="text-sm font-bold">
                Cites the passage selected in the paper
              </p>
              <Excerpt
                place={{
                  id: "selection",
                  source: selection.target.source.sha256,
                  anchor: selection,
                }}
              />
            </div>
          ) : (
            <p className="text-sm">
              Select a passage in the paper to cite it in the correction.
            </p>
          )}
        </>
      )}
      {choice === "flag" && (
        <Field>
          <Label>
            {multi
              ? "Why do the checked questions need attention?"
              : "Why does this need attention?"}
          </Label>
          <Textarea
            rows={2}
            value={flagReason}
            onChange={(e) => setFlagReason(e.target.value)}
            placeholder="What a later reviewer should look at"
          />
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={disabled || !ready}>
          {submitLabel}
        </Button>
        {choice !== null && (
          <Button type="button" variant="text" onClick={() => setPicked(null)}>
            Cancel
          </Button>
        )}
        {!hasReviewer && (
          <span className="text-sm">
            Decisions and comments need a signed-in member's name.
          </span>
        )}
        {hasReviewer && noneChecked && (
          <span className="text-sm">
            Check at least one question to decide.
          </span>
        )}
      </div>
      {error && choice !== "correct" && <FieldError>{error}</FieldError>}
    </form>
  );
};

export default ActionControls;
