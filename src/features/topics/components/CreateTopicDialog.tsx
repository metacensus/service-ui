import { SignPrompt, signsProps, signedWriteError } from "@/components/shared/SignedWrite";
import { useCanSign } from "@/hooks/useCanSign";
import { Button, Dialog, Field, Input, Label, Notice, Textarea } from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createTopicMutation, type NewTopic } from "../data/createTopic";

const REQUIRED = "This field is required";
const EMPTY: NewTopic = { name: "", description: "", question: "" };

export function CreateTopicDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NewTopic>({ defaultValues: EMPTY });
  const [created, setCreated] = useState<string>();
  const canSign = useCanSign();
  const navigate = useNavigate();

  const create = useMutation(
    createTopicMutation(useQueryClient(), setCreated, (topicId) => {
      close();
      void navigate({ to: "/topics/$topicId/topic-dashboard", params: { topicId } });
    })
  );

  function close() {
    reset(EMPTY);
    setCreated(undefined);
    create.reset();
    onClose();
  }

  return (
    // Tailwind's preflight zeroes the margin the native dialog centers by, and
    // the dialog shrinks to its content, so it sets a width its fields read at.
    <Dialog className="m-auto w-[40rem]" open={open} onClose={close} busy={create.isPending} title="Create a topic">
      <form
        noValidate
        className="flex flex-col gap-4"
        aria-busy={create.isPending}
        onSubmit={handleSubmit((topic) => create.mutate({ ...topic, topicId: created }))}
      >
        <Field error={errors.name?.message}>
          <Label>Name</Label>
          <Input autoComplete="off" readOnly={!!created} {...register("name", { required: REQUIRED })} />
        </Field>
        <Field error={errors.description?.message}>
          <Label>Description</Label>
          <Textarea rows={4} readOnly={!!created} {...register("description", { required: REQUIRED })} />
        </Field>
        <Field error={errors.question?.message}>
          <Label>Question</Label>
          <Textarea rows={3} {...register("question", { required: REQUIRED })} />
        </Field>
        {create.error && (
          <Notice tone="alert" role="alert">
            {created
              ? `The topic was created, but its question wasn't proposed. ${signedWriteError(create.error)}`
              : signedWriteError(create.error)}
          </Notice>
        )}
        {!created && canSign && (
          <p className="text-xs text-muted-foreground">
            Your device asks for your passkey twice: once for the topic, once for its question.
          </p>
        )}
        <SignPrompt signing={create.isPending ? (created ? "its question" : "the topic") : undefined} />
        <div>
          <Button signs type="submit" disabled={create.isPending} {...signsProps(canSign)}>
            {create.isPending ? "Creating" : created ? "Propose question" : "Create topic"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
