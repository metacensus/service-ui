import { SignPrompt, signedWriteError } from "@/components/shared/SignedWrite";
import { useCanSign } from "@/hooks/useCanSign";
import { useToast } from "@/hooks/use-toast";
import { ApiError, type Publication } from "@metacensus/library-api";
import {
  Button,
  DescriptionList,
  Dialog,
  Field,
  Input,
  Label,
  StatusLine,
} from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ComponentProps, type FormEvent, useState } from "react";
import { addPaper, lookUpPublication, papersQuery } from "../data/papers";
import { authorsLine, lookupOf } from "../model/publication";

type AddPaperDialogProps = {
  open: boolean;
  onClose: () => void;
  topicId: string;
  topicName: string | undefined;
};

export function AddPaperDialog({ open, onClose, topicId, topicName }: AddPaperDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={topicName ? `Add a paper to ${topicName}` : "Add a paper"}
      busy={busy}
      // Tailwind's preflight zeroes the margin the browser centres a modal with.
      className="m-auto"
    >
      {open && <AddPaperForm topicId={topicId} onDone={onClose} onBusy={setBusy} />}
    </Dialog>
  );
}

type AddPaperFormProps = {
  topicId: string;
  onDone: () => void;
  onBusy?: (busy: boolean) => void;
};

const lookupError = (error: unknown): string =>
  error instanceof ApiError && (error.status === 404 || error.status === 400)
    ? "PubMed knows no work by that DOI or PMID."
    : "The lookup failed. Try again.";

const addError = (error: unknown): string =>
  error instanceof ApiError && error.status === 409
    ? "This paper is already in the topic."
    : `The paper was not added: ${signedWriteError(error)}`;

/** One DOI or PMID, looked up, then added to the topic by a signed write. */
export function AddPaperForm({ topicId, onDone, onBusy }: AddPaperFormProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const canSign = useCanSign();
  const [entry, setEntry] = useState("");
  const [invalid, setInvalid] = useState(false);

  const lookUp = useMutation({ mutationFn: lookUpPublication });
  const add = useMutation({
    mutationFn: (publication: Publication) => addPaper(topicId, publication.id),
    onMutate: () => onBusy?.(true),
    onSettled: () => onBusy?.(false),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: papersQuery(topicId).queryKey });
      toast({ title: "Paper added" });
      onDone();
    },
  });

  const onLookUp = (event: FormEvent) => {
    event.preventDefault();
    const lookup = lookupOf(entry);
    setInvalid(lookup === null);
    if (lookup) lookUp.mutate(lookup);
  };

  const publication = lookUp.data;
  const items = publication
    ? ([
        { label: "Title", value: publication.title },
        { label: "Authors", value: authorsLine(publication.authors, Infinity) },
        { label: "Journal", value: publication.journal },
        { label: "Published", value: publication.published },
        { label: "Abstract", value: publication.abstract },
      ].filter((item) => item.value) satisfies ComponentProps<typeof DescriptionList>["items"])
    : [];

  return (
    <div className="grid gap-4">
      <form className="grid gap-2" onSubmit={onLookUp}>
        <Field error={invalid ? "Enter a DOI or a PMID." : undefined}>
          <Label>DOI or PMID</Label>
          <div className="flex gap-2">
            <Input
              value={entry}
              onChange={(event) => {
                setEntry(event.target.value);
                setInvalid(false);
                lookUp.reset();
                add.reset();
              }}
              placeholder="10.1000/xyz123 or 31452104"
              autoComplete="off"
            />
            <Button type="submit" variant="secondary" disabled={lookUp.isPending || add.isPending}>
              Look up
            </Button>
          </div>
        </Field>
        <StatusLine state={lookUp.isPending ? "busy" : lookUp.isError ? "failed" : "idle"}>
          {lookUp.isPending
            ? "Looking it up…"
            : lookUp.isError
              ? lookupError(lookUp.error)
              : "Look up fills in the paper from PubMed."}
        </StatusLine>
      </form>

      {publication && (
        <>
          <DescriptionList items={items} />
          <StatusLine state={add.isPending ? "busy" : add.isError ? "failed" : "idle"}>
            {add.isPending
              ? "Adding the paper…"
              : add.isError
                ? addError(add.error)
                : "Adding it puts it in the topic for screening."}
          </StatusLine>
          <div className="flex flex-col gap-2">
            <div>
              <Button onClick={() => add.mutate(publication)} disabled={add.isPending || !canSign}>
                Add to topic
              </Button>
            </div>
            <SignPrompt signing={add.isPending ? "the paper" : undefined} />
          </div>
        </>
      )}
    </div>
  );
}
