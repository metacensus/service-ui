import { isChoice, saveFailure, signRow, SignPrompt, signsProps } from "@/components/shared/SignedWrite";
import { useToast } from "@/hooks/use-toast";
import { useCanSign } from "@/hooks/useCanSign";
import { topicVotesKey } from "@/hooks/useProps";
import { apiClient } from "@/lib/apiClient";
import type { PropCitation, VoteRecord } from "@metacensus/library-api";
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
import { useEffect, useRef, useState } from "react";
import type { Prop } from "../../../types/Prop";
import { positionOf, positionsFor, voteSubject, type Position } from "./positions";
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
    // The dialog shrinks to its content, so it sets a width its fields read at.
    <Dialog
      open={open}
      onClose={onClose}
      title={`Vote on ${voteSubject(form.statement.type).noun}`}
      busy={busy}
      className="w-[40rem]"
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
  const [citation, setCitation] = useState<PropCitation | undefined>(mine?.citations?.[0]);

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
          citations: citation ? [citation] : [],
        },
      }),
    onMutate: () => onBusy(true),
    onSettled: () => onBusy(false),
    onSuccess: async (_, chosen) => {
      await queryClient.invalidateQueries({ queryKey: topicVotesKey(topicId) });
      toast({ title: "Vote recorded", description: `You voted ${positionOf(chosen)?.label}.` });
      onDone();
    },
  });

  // A selection ends wherever the pointer or key is released, often past the statement's edge.
  useEffect(() => {
    const capture = () => {
      const element = statementRef.current;
      const offsets = element && selectionOffsetsWithin({ element });
      if (offsets) setCitation(offsets);
    };
    document.addEventListener("pointerup", capture);
    document.addEventListener("keyup", capture);
    return () => {
      document.removeEventListener("pointerup", capture);
      document.removeEventListener("keyup", capture);
    };
  }, []);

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
        tabIndex={0}
      >
        {citation ? (
          <>
            {text.slice(0, citation.start)}
            <mark className="rounded-sm bg-mc-fill-emphasis text-inherit">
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
        options={positionsFor(statement.type)}
        value={position}
        onChange={setPosition}
        disabled={cast.isPending}
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {excerpt ? (
          <>
            <span>Citing &ldquo;{excerpt}&rdquo;</span>
            <Button variant="text" onClick={() => setCitation(undefined)}>
              Clear citation
            </Button>
          </>
        ) : (
          <span>Select the words your explanation refers to in {voteSubject(statement.type).noun} above to cite them.</span>
        )}
      </div>

      <Field>
        <Label>Explanation</Label>
        <Textarea
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          placeholder="Why this position?"
        />
      </Field>

      <StatusLine
        state={cast.isError && !isChoice(cast.error) ? "failed" : "idle"}
      >
        {cast.isError && !isChoice(cast.error)
          ? saveFailure(cast.error, "your vote", { kept: "your choice" })
          : mine
              ? `You voted ${positionOf(mine.position)?.label}. A new vote replaces it.`
              : "You have not voted."}
      </StatusLine>

      <div className={signRow}>
        <div>
          <Button signs type="submit" disabled={!position || !userId} {...signsProps(canSign, undefined, { busy: cast.isPending, signing: "the vote" })}>
            Cast vote
          </Button>
        </div>
        <SignPrompt
          signing="the vote"
          pending={cast.isPending}
          error={cast.error}
          choice="Not signed. Nothing was saved, and your choice is kept."
        />
      </div>
    </form>
  );
}
