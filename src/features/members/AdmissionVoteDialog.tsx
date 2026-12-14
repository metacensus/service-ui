import { SignPrompt, signsProps, signedWriteError } from "@/components/shared/SignedWrite";
import { useToast } from "@/hooks/use-toast";
import { useCanSign } from "@/hooks/useCanSign";
import { topicVotesKey } from "@/hooks/useProps";
import { apiClient } from "@/lib/apiClient";
import { Vote_Position, type VoteRecord } from "@metacensus/library-api";
import { Button, ChoiceCards, Dialog, Field, Label, StatusLine, Textarea } from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Admission } from "./admissions";

type Position = Exclude<Vote_Position, Vote_Position.Unspecified>;

const POSITIONS = [
  { value: Vote_Position.For, label: "Admit", description: "They should join the topic.", tone: "positive" },
  { value: Vote_Position.Against, label: "Do not admit", description: "They should not join it.", tone: "problem" },
  {
    value: Vote_Position.Abstain,
    label: "Abstain",
    description: "You cannot say, and your vote should not count either way.",
    tone: "neutral",
  },
] as const;

export const positionLabel = (position: Vote_Position | undefined) =>
  POSITIONS.find((choice) => choice.value === position)?.label;

type AdmissionVoteDialogProps = {
  open: boolean;
  onClose: () => void;
  topicId: string;
  admission: Admission;
  name: string;
  self: string;
  mine: VoteRecord | undefined;
};

/** A vote on an admission: a second vote replaces the first, so the submit is the confirmation. */
export function AdmissionVoteDialog({ open, onClose, name, ...form }: AdmissionVoteDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    // Tailwind's preflight zeroes the margin the native dialog centers by, and
    // the dialog shrinks to its content, so it sets a width its fields read at.
    <Dialog open={open} onClose={onClose} title={`Vote on admitting ${name}`} busy={busy} className="m-auto w-[40rem]">
      {open && <VoteForm {...form} onDone={onClose} onBusy={setBusy} />}
    </Dialog>
  );
}

type VoteFormProps = Omit<AdmissionVoteDialogProps, "open" | "onClose" | "name"> & {
  onDone: () => void;
  onBusy: (busy: boolean) => void;
};

function VoteForm({ topicId, admission, self, mine, onDone, onBusy }: VoteFormProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const canSign = useCanSign();
  const [position, setPosition] = useState<Position | null>(
    mine && mine.position !== Vote_Position.Unspecified ? mine.position : null
  );
  const [explanation, setExplanation] = useState(mine?.explanation ?? "");

  const cast = useMutation({
    mutationFn: (chosen: Position) =>
      apiClient.setVote({
        topicId,
        propId: admission.id,
        content: { topicId, propId: admission.id, userId: self, position: chosen, explanation, citations: [] },
      }),
    onMutate: () => onBusy(true),
    onSettled: () => onBusy(false),
    onSuccess: async (_, chosen) => {
      await queryClient.invalidateQueries({ queryKey: topicVotesKey(topicId) });
      toast({ title: "Vote recorded", description: `You voted ${positionLabel(chosen)}.` });
      onDone();
    },
  });

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (position) cast.mutate(position);
      }}
    >
      <p className="rounded-md border border-dashed border-mc-ink-secondary px-4 py-3">{admission.description}</p>
      <ChoiceCards
        label="Your position"
        options={POSITIONS}
        value={position}
        onChange={setPosition}
        disabled={cast.isPending}
      />
      <Field>
        <Label>Explanation</Label>
        <Textarea
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          placeholder="Why this position?"
        />
      </Field>
      <StatusLine state={cast.isPending ? "busy" : cast.isError ? "failed" : "idle"}>
        {cast.isPending
          ? "Recording your vote…"
          : cast.isError
            ? `Your vote was not recorded: ${signedWriteError(cast.error)}`
            : mine
              ? `You voted ${positionLabel(mine.position)}. A new vote replaces it.`
              : "You have not voted."}
      </StatusLine>
      <div className="flex flex-col gap-2">
        <div>
          <Button signs type="submit" disabled={!position || cast.isPending} {...signsProps(canSign)}>
            Cast vote
          </Button>
        </div>
        <SignPrompt signing={cast.isPending ? "the vote" : undefined} />
      </div>
    </form>
  );
}
