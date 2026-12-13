import { SignPrompt, signedWriteError } from "@/components/shared/SignedWrite";
import { Button, Dialog, Field, Input, Label, Notice, Textarea } from "@metacensus/library-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { createTopicMutation, type TopicContent } from "../data/createTopic";

const REQUIRED = "This field is required";
const EMPTY: TopicContent = { name: "", description: "" };

export function CreateTopicDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TopicContent>({ defaultValues: EMPTY });

  const create = useMutation(createTopicMutation(useQueryClient(), () => close()));

  function close() {
    reset(EMPTY);
    create.reset();
    onClose();
  }

  return (
    // Tailwind's preflight zeroes the margin the native dialog centers by.
    <Dialog className="m-auto" open={open} onClose={close} busy={create.isPending} title="Create a topic">
      <form
        noValidate
        className="flex flex-col gap-4"
        aria-busy={create.isPending}
        onSubmit={handleSubmit((content) => create.mutate(content))}
      >
        <Field error={errors.name?.message}>
          <Label>Name</Label>
          <Input autoComplete="off" {...register("name", { required: REQUIRED })} />
        </Field>
        <Field error={errors.description?.message}>
          <Label>Description</Label>
          <Textarea rows={4} {...register("description", { required: REQUIRED })} />
        </Field>
        {create.error && <Notice tone="alert" role="alert">{signedWriteError(create.error)}</Notice>}
        <SignPrompt action="Creating a topic" />
        <div>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating" : "Create topic"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
