import { SignPrompt, signsProps, signedWriteError } from "@/components/shared/SignedWrite";
import { useToast } from "@/hooks/use-toast";
import { recheckSigning, useCanSign } from "@/hooks/useCanSign";
import { propsQuery } from "@/hooks/useProps";
import { apiClient } from "@/lib/apiClient";
import queryClient from "@/lib/queryClient";
import { Prop_Type } from "@metacensus/library-api";
import { Button, Field, Label, Textarea } from "@metacensus/library-ui";
import React, { useRef } from "react";
import { SubmitHandler, useForm } from "react-hook-form";

type CreateMetaAnalysisQuestionProps = {
  topicId: string;
  setDrawerOpen: (open: boolean) => void;
};

interface FormValues {
  statement: string;
}

/** Writes the topic's question and refreshes the topic's props. */
export const createQuestion = async (topicId: string, statement: string) => {
  await apiClient.createProp({
    topicId,
    content: {
      topicId,
      type: Prop_Type.TopicQuestion,
      description: statement,
    },
  });
  await queryClient.invalidateQueries({
    queryKey: propsQuery(topicId).queryKey,
  });
};

const CreateMetaAnalysisQuestion: React.FC<CreateMetaAnalysisQuestionProps> = ({
  topicId,
  setDrawerOpen,
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<FormValues>();
  const { toast } = useToast();
  const submitting = useRef(false);
  const canSign = useCanSign();

  const onSubmit: SubmitHandler<FormValues> = async ({ statement }) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await createQuestion(topicId, statement);
      toast({
        title: "Meta Analysis Question",
        description: "Meta Analysis Question created successfully",
      });
      setDrawerOpen(false);
      reset();
    } catch (error) {
      recheckSigning(error);
      toast({
        title: "Meta Analysis Question",
        description: signedWriteError(error),
        variant: "destructive",
      });
    } finally {
      submitting.current = false;
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <Field error={errors.statement?.message}>
        <Label>Meta Analysis Question</Label>
        <Textarea
          placeholder="Enter the Meta Analysis Question here..."
          {...register("statement", { required: "This field is required" })}
        />
      </Field>
      <Button signs type="submit" variant="primary" disabled={isSubmitting} {...signsProps(canSign)}>
        {isSubmitting ? "Submitting..." : "Submit"}
      </Button>
      <SignPrompt signing={isSubmitting ? "the question" : undefined} />
    </form>
  );
};

export default CreateMetaAnalysisQuestion;
