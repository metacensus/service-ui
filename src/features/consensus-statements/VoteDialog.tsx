import { SignPrompt, signedWriteError } from "@/components/shared/SignedWrite";
import { useToast } from "@/hooks/use-toast";
import { useCanSign } from "@/hooks/useCanSign";
import { voteKey } from "@/hooks/useProps";
import { apiClient } from "@/lib/apiClient";
import { Vote_Position, type PropCitation, type VoteRecord } from "@metacensus/library-api";
import {
  Button,
  ChoiceCards,
  Dialog,
  Field,
  Label,
  StatusLine,
  Textarea,
} from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { Prop } from "../../../types/Prop";
import { POSITIONS, positionOf, type Position } from "./positions";
import { excerptForCitation, selectionOffsetsWithin } from "./statementCitations";

type VoteDialogProps = {
  open: boolean;
  onClose: () => void;
  topicId: string;
  statement: Prop;
  userId: string | undefined;
  mine: VoteRecord | undefined;
};

/** Casting a vote: a second vote replaces the first, so the submit is the confirmation. */
export function VoteDialog({ open, onClose, ...form }: VoteDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Vote on the statement"
      busy={busy}
      className="m-auto"
    >
      {open && <VoteForm {...form} onDone={onClose} onBusy={setBusy} />}
    </Dialog>
  );
}

type VoteFormProps = Omit<VoteDialogProps, "open" | "onClose"> & {
  onDone: () => void;
  onBusy: (busy: boolean) => void;
};

function VoteForm({ topicId, statement, userId, mine, onDone, onBusy }: VoteFormProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const canSign = useCanSign();
  const statementRef = useRef<HTMLParagraphElement>(null);
  const [position, setPosition] = useState<Position | null>(
    (mine && positionOf(mine.position)?.value) ?? null
  );
  const [explanation, setExplanation] = useState(mine?.explanation ?? "");
  const [citation, setCitation] = useState<PropCitation | undefined>(
    mine?.position === Vote_Position.Against ? mine.citations[0] : undefined
  );
  const against = position === Vote_Position.Against;

  const cast = useMutation({
    mutationFn: (chosen: Position) =>
      apiClient.setVote({
        topicId,
        propId: statement.id,
        content: {
          topicId,
          propId: statement.id,
          userId: userId!,
          position: chosen,
          explanation,
          citations: chosen === Vote_Position.Against && citation ? [citation] : [],
        },
      }),
    onMutate: () => onBusy(true),
    onSettled: () => onBusy(false),
    onSuccess: async (_, chosen) => {
      await queryClient.invalidateQueries({ queryKey: voteKey(topicId, statement.id) });
      toast({ title: "Vote recorded", description: `You voted ${positionOf(chosen)?.label}.` });
      onDone();
    },
  });

  const choose = (next: Position) => {
    setPosition(next);
    if (next !== Vote_Position.Against) setCitation(undefined);
  };

  // Selecting a span of the statement starts an Against vote citing it.
  const captureSelection = () => {
    const element = statementRef.current;
    if (!element) return;
    const offsets = selectionOffsetsWithin({ element });
    if (!offsets) return;
    setCitation(offsets);
    setPosition(Vote_Position.Against);
  };

  const text = statement.description;
  const excerpt = excerptForCitation({ statement: text, citation });

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (position) cast.mutate(position);
      }}
    >
      <p
        ref={statementRef}
        className="select-text rounded-md border border-dashed border-mc-ink-secondary px-4 py-3"
        onPointerUp={captureSelection}
        onKeyUp={captureSelection}
        tabIndex={0}
      >
        {citation ? (
          <>
            {text.slice(0, citation.start)}
            <mark className="rounded-sm bg-mc-fill-emphasis px-0.5 text-inherit">
              {text.slice(citation.start, citation.end)}
            </mark>
            {text.slice(citation.end)}
          </>
        ) : (
          text
        )}
      </p>

      <ChoiceCards
        label="Your position"
        options={POSITIONS}
        value={position}
        onChange={choose}
        disabled={cast.isPending}
      />

      {against && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {excerpt ? (
            <>
              <span>
                Citing &ldquo;{excerpt}&rdquo;
              </span>
              <Button variant="text" onClick={() => setCitation(undefined)}>
                Clear citation
              </Button>
            </>
          ) : (
            <span>Select the words you object to in the statement above to cite them.</span>
          )}
        </div>
      )}

      <Field>
        <Label>Explanation</Label>
        <Textarea
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          placeholder={against ? "What would you change?" : "Why this position?"}
        />
      </Field>

      <StatusLine
        state={cast.isPending ? "busy" : cast.isError ? "failed" : "idle"}
      >
        {cast.isPending
          ? "Recording your vote…"
          : cast.isError
            ? `Your vote was not recorded: ${signedWriteError(cast.error)}`
            : mine
              ? `You voted ${positionOf(mine.position)?.label}. A new vote replaces it.`
              : "You have not voted."}
      </StatusLine>

      <div className="flex flex-col gap-2">
        <div>
          <Button type="submit" disabled={!position || !userId || cast.isPending || !canSign}>
            Cast vote
          </Button>
        </div>
        <SignPrompt action="Casting a vote" />
      </div>
    </form>
  );
}
