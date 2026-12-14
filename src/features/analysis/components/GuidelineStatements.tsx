import type { Methodology, PropRecord, Question, VoteRecord } from "@metacensus/library-api";
import {
  Button,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  Label,
  LoadingState,
  Select,
  StatusLine,
  Textarea,
} from "@metacensus/library-ui";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SignPrompt, signsProps } from "@/components/shared/SignedWrite";
import { VoteDialog } from "@/features/consensus-statements";
import { VoteMeters } from "@/features/topic-dashboard";
import { useToast } from "@/hooks/use-toast";
import { useCanSign } from "@/hooks/useCanSign";
import { useTopicVotes } from "@/hooks/useProps";
import { formatDate } from "@/lib/date";
import { findVoteForUser } from "@/lib/entityId";
import { methodologyQuery, questionGradesQuery } from "../data/review";
import { proposeError, useGuidelines, useProposeGuideline } from "../hooks/useGuidelines";
import {
  answeredQuestions,
  blankGuideline,
  guidelineErrors,
  labelOf,
  needsGuidelineReason,
  scalesOf,
  type GuidelineDraft,
  type Scales,
} from "../model/guideline";
import { isRefusal, refusal } from "../model/refusal";
import { gradeOptions } from "../model/review";
import { personName, type Person } from "./shared";

const noScales: Scales = { levels: [], strengths: [] };

type Props = {
  topicId: string;
  questions: readonly Question[];
  people: readonly Person[];
  userId: string | undefined;
  /** Whether the caller is the topic's member; only a member proposes and votes. */
  member: boolean;
};

/** The topic's guideline statements, and a member's proposal of one. */
const GuidelineStatements = ({ topicId, questions, people, userId, member }: Props) => {
  const guidelines = useGuidelines(topicId);
  const votes = useTopicVotes(topicId);
  const methodologyIds = [...new Set(questions.map((q) => q.methodologyId))];
  const methodologies = useQueries({ queries: methodologyIds.map(methodologyQuery) });
  const methodologyOf = (id: string) => methodologies[methodologyIds.indexOf(id)]?.data;

  return (
    <div className="mt-2 flex flex-col gap-4">
      {guidelines.isPending ? (
        <LoadingState label="Loading the guideline statements" lines={2} />
      ) : guidelines.isError ? (
        <ErrorState onRetry={() => void guidelines.refetch()}>The guideline statements could not be loaded.</ErrorState>
      ) : guidelines.data.length === 0 ? (
        <EmptyState>No guideline statements yet.</EmptyState>
      ) : (
        guidelines.data.map((statement) => (
          <GuidelineCard
            key={statement.id}
            topicId={topicId}
            statement={statement}
            questions={questions}
            people={people}
            methodologyOf={methodologyOf}
            votes={votes.data?.filter((vote) => vote.propId === statement.id)}
            votesFailed={votes.isError}
            userId={userId}
            member={member}
          />
        ))
      )}
      {member && <ProposeGuideline topicId={topicId} questions={answeredQuestions(questions)} />}
    </div>
  );
};

type CardProps = {
  topicId: string;
  statement: PropRecord;
  questions: readonly Question[];
  people: readonly Person[];
  methodologyOf: (methodologyId: string) => Methodology | undefined;
  /** Its votes; `undefined` while they load. */
  votes: readonly VoteRecord[] | undefined;
  votesFailed: boolean;
  userId: string | undefined;
  member: boolean;
};

const GuidelineCard = ({ topicId, statement, questions, people, methodologyOf, votes, votesFailed, userId, member }: CardProps) => {
  const [voting, setVoting] = useState(false);
  const guideline = statement.guideline ?? blankGuideline;
  const rests = guideline.questionIds.map((id) => ({ id, question: questions.find((q) => q.id === id) }));
  const methodology = rests[0]?.question && methodologyOf(rests[0].question.methodologyId);
  const { levels, strengths } = methodology ? scalesOf(methodology) : noScales;
  const mine = findVoteForUser(votes ? [...votes] : undefined, userId);

  return (
    <>
      <Card
        level={3}
        title={statement.description}
        meta={statement.recorded && `Proposed ${formatDate(statement.recorded)}`}
        tags={
          <>
            <Chip family="grey">Level: {labelOf(levels, guideline.level)}</Chip>
            {guideline.strength && <Chip family="grey">Strength: {labelOf(strengths, guideline.strength)}</Chip>}
          </>
        }
        actions={
          member && (
            <Button variant="secondary" disabled={!userId} onClick={() => setVoting(true)}>
              {mine ? "Change your vote" : "Vote"}
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-3">
          {guideline.publishedLevel && (
            <p className="text-sm">
              The published guideline gives {labelOf(levels, guideline.publishedLevel)}
              {guideline.reason && `: ${guideline.reason}`}
            </p>
          )}
          <div className="text-sm">
            <p className="font-bold">Rests on</p>
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {rests.map(({ id, question }) => (
                <li key={id}>
                  {question?.text ?? id}
                  <RestingGrades
                    topicId={topicId}
                    questionId={id}
                    people={people}
                    methodology={question && methodologyOf(question.methodologyId)}
                  />
                </li>
              ))}
            </ul>
          </div>
          {votes ? (
            <VoteMeters votes={votes} />
          ) : votesFailed ? (
            <p className="text-sm">The votes could not be loaded.</p>
          ) : (
            <LoadingState label="Loading votes" lines={1} />
          )}
        </div>
      </Card>
      {member && (
        <VoteDialog
          open={voting}
          onClose={() => setVoting(false)}
          topicId={topicId}
          statement={statement}
          userId={userId}
          mine={mine}
        />
      )}
    </>
  );
};

type RestingGradesProps = {
  topicId: string;
  questionId: string;
  people: readonly Person[];
  methodology: Methodology | undefined;
};

/** Every holder's overall grade of a question a statement rests on, and their reason. */
const RestingGrades = ({ topicId, questionId, people, methodology }: RestingGradesProps) => {
  const grades = useQuery(questionGradesQuery(topicId, questionId));
  const options = methodology ? gradeOptions(methodology) : [];
  if (grades.isPending) return <LoadingState label="Loading the members' grades" lines={1} />;
  if (grades.isError)
    return (
      <ErrorState onRetry={isRefusal(grades.error) ? undefined : () => void grades.refetch()}>
        {refusal(grades.error, {
          unavailable: "Members' grades are not available yet.",
          fallback: "The members' grades could not be loaded.",
          notMember: "Only this topic's members can see its grades.",
        })}
      </ErrorState>
    );
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {grades.data.map((grade) => (
        <li key={grade.userId}>
          {personName(people, grade.userId)}: {labelOf(options, grade.grade)}
          {grade.reason && <span className="text-muted-foreground"> — {grade.reason}</span>}
        </li>
      ))}
    </ul>
  );
};

type ProposeProps = {
  topicId: string;
  /** The questions it may rest on: every holder has submitted. */
  questions: readonly Question[];
};

const ProposeGuideline = ({ topicId, questions }: ProposeProps) => {
  const { toast } = useToast();
  const canSign = useCanSign();
  const [draft, setDraft] = useState<GuidelineDraft>(blankGuideline);
  const [checked, setChecked] = useState(false);
  const propose = useProposeGuideline(topicId, () => {
    setDraft(blankGuideline);
    setChecked(false);
    toast({ title: "Guideline statement proposed", description: "It is open for votes." });
  });

  const chosen = questions.filter((q) => draft.questionIds.includes(q.id));
  const methodologyId = chosen[0]?.methodologyId;
  const methodology = useQuery({ ...methodologyQuery(methodologyId ?? ""), enabled: !!methodologyId });
  const scales = methodology.data ? scalesOf(methodology.data) : noScales;
  const waiting = !methodologyId
    ? "Choose the questions first"
    : methodology.isError
      ? "The scale could not be loaded"
      : "Loading the scale";
  const errors = checked ? guidelineErrors(draft, scales) : {};
  const set = (change: Partial<GuidelineDraft>) => setDraft((d) => ({ ...d, ...change }));
  const toggle = (id: string, on: boolean) => {
    const questionIds = on ? [...draft.questionIds, id] : draft.questionIds.filter((q) => q !== id);
    // A level is the methodology's: choosing under another, or none, clears it.
    set(questionIds.length === 0 ? { ...blankGuideline, text: draft.text } : { questionIds });
  };

  if (questions.length === 0) {
    return (
      <EmptyState>
        A guideline statement rests on fully answered questions. Once every holder of a question submits, one can be
        proposed here.
      </EmptyState>
    );
  }

  return (
    <form
      aria-labelledby="propose-guideline"
      className="grid max-w-xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (Object.keys(guidelineErrors(draft, scales)).length === 0) propose.mutate(draft);
      }}
    >
      <h3 id="propose-guideline" className="font-bold">
        Propose a guideline statement
      </h3>
      <Field error={errors.text}>
        <Label>Statement</Label>
        <Textarea value={draft.text} onChange={(e) => set({ text: e.target.value })} />
      </Field>
      <fieldset className="grid gap-1">
        <legend className="text-sm font-bold">Rests on</legend>
        {questions.map((q) => (
          <Checkbox
            key={q.id}
            label={q.text}
            checked={draft.questionIds.includes(q.id)}
            disabled={!!methodologyId && q.methodologyId !== methodologyId}
            onChange={(e) => toggle(q.id, e.target.checked)}
          />
        ))}
        {errors.questionIds && <p role="alert" className="text-sm">{errors.questionIds}</p>}
      </fieldset>
      <ScaleField
        label="Level of evidence"
        none="Choose a level"
        waiting={waiting}
        options={scales.levels}
        value={draft.level}
        error={errors.level}
        onChange={(level) => set({ level })}
      />
      {scales.strengths.length > 0 && (
        <ScaleField
          label="Strength"
          none="Choose a strength"
          waiting={waiting}
          options={scales.strengths}
          value={draft.strength}
          error={errors.strength}
          onChange={(strength) => set({ strength })}
        />
      )}
      <ScaleField
        label="Published level"
        none="No published guideline"
        waiting={waiting}
        options={scales.levels}
        value={draft.publishedLevel}
        error={errors.publishedLevel}
        onChange={(publishedLevel) => set({ publishedLevel })}
      />
      {needsGuidelineReason(draft) && (
        <Field error={errors.reason}>
          <Label>Why its level differs from the published one</Label>
          <Textarea value={draft.reason} onChange={(e) => set({ reason: e.target.value })} />
        </Field>
      )}
      <StatusLine state={propose.isPending ? "busy" : propose.isError ? "failed" : "idle"}>
        {propose.isPending
          ? "Proposing the guideline statement…"
          : propose.isError
            ? `The guideline statement was not proposed: ${proposeError(propose.error)}`
            : "Members vote on it once it is proposed."}
      </StatusLine>
      <div className="flex flex-col gap-2">
        <div>
          <Button signs type="submit" disabled={propose.isPending} {...signsProps(canSign)}>
            Propose
          </Button>
        </div>
        <SignPrompt signing={propose.isPending ? "the guideline statement" : undefined} />
      </div>
    </form>
  );
};

type ScaleFieldProps = {
  label: string;
  none: string;
  /** What it says while the methodology's scale is not at hand. */
  waiting: string;
  options: Scales["levels"];
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

const ScaleField = ({ label, none, waiting, options, value, error, onChange }: ScaleFieldProps) => (
  <Field error={error}>
    <Label>{label}</Label>
    <Select value={value} disabled={options.length === 0} onChange={(e) => onChange(e.target.value)}>
      <option value="">{options.length === 0 ? waiting : none}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  </Field>
);

export default GuidelineStatements;
