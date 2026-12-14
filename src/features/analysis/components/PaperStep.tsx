import "@/features/pdf-reader";
import {
  Button,
  EmptyState,
  ErrorState,
  Excerpt,
  LoadingState,
  Menu,
  RadioGroup,
  SplitView,
  StickyBar,
} from "@metacensus/library-ui";
import { PdfReader, type PdfMark, type PdfSource } from "@metacensus/library-ui/pdf";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import {
  criteriaQuery,
  pdfSourceQuery,
  questionDataQuery,
  reviewQuestionQuery,
  usePaperHeading,
  type PaperHeading,
} from "../data/review";
import {
  choiceOf,
  criteriaInOrder,
  firstOpen,
  next,
  type Choices,
  type Criterion,
  type QuestionData,
  type ReviewQuestion,
  type Step,
} from "../model/review";
import { useReview } from "./QuestionReview";

// Names where Next leads from where the member stands, answered or not.
const nextLabel = (index: number, count: number, at: number, papers: number) =>
  index < count - 1 ? "Next" : at < papers - 1 ? "Next paper" : "Answer the question overall";

const markId = (elementId: string, index: number) => `${elementId}#${index}`;

/** A question's data elements on one paper, each value's passages shown in
 *  the PDF on request. */
function DataElements({ data, onShow }: { data: QuestionData; onShow: (mark: string) => void }) {
  if (data.elements.length === 0) return null;
  return (
    <section aria-labelledby="review-data" className="flex flex-col gap-3">
      <h3 id="review-data" className="font-bold">
        Data elements
      </h3>
      <dl className="flex flex-col gap-3">
        {data.elements.map((element) => {
          const value = data.values.find((v) => v.elementId === element.elementId);
          const named = (value?.values ?? []).map(
            (v) => element.options.find((option) => option.value === v)?.name ?? v,
          );
          return (
            <div key={element.elementId} className="flex flex-col gap-1">
              <dt className="text-sm text-muted-foreground">{element.label}</dt>
              <dd>{named.length > 0 ? named.join(", ") : "No value"}</dd>
              {(value?.evidence ?? []).map((anchor, index) => {
                const id = markId(element.elementId, index);
                return (
                  <dd key={id}>
                    <Excerpt place={{ id, source: anchor.target.source.sha256, anchor }}>
                      <Button type="button" variant="text" onClick={() => onShow(id)}>
                        Show in the PDF
                      </Button>
                    </Excerpt>
                  </dd>
                );
              })}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

type PaperStepProps = {
  question: ReviewQuestion | null;
  paperId: string;
  heading?: PaperHeading;
  criteria: Criterion[] | null;
  choices: Choices;
  /** The criterion under way, an index into `criteria`. */
  index: number;
  onChoose: (criterionId: string, value: string) => void;
  onJump: (index: number) => void;
  onStep: (step: Step) => void;
  data: QuestionData | null;
  source: PdfSource | null;
  className?: string;
};

/** One question on one paper: its criteria one at a time on the left, every
 *  answer required, Next the form's default; the paper's PDF on the right. */
export function PaperStep({
  question,
  paperId,
  heading,
  criteria,
  choices,
  index,
  onChoose,
  onJump,
  onStep,
  data,
  source,
  className,
}: PaperStepProps) {
  const [current, setCurrent] = useState<string>();
  const [jump, setJump] = useState(0);
  const show = (mark: string) => {
    setCurrent(mark);
    setJump((n) => n + 1);
  };

  const marks = useMemo(
    () =>
      (data?.elements ?? []).flatMap((element) =>
        (data?.values.find((v) => v.elementId === element.elementId)?.evidence ?? []).map(
          (anchor, i): PdfMark => ({
            id: markId(element.elementId, i),
            anchor,
            label: element.label,
          }),
        ),
      ),
    [data],
  );

  const paperIds = question?.paperIds ?? [];
  const at = paperIds.indexOf(paperId);
  const criterion = criteria?.[index];
  const step = criteria && next(criteria, choices, paperIds, paperId, index);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step) onStep(step);
  };

  const start = (
    <div className="flex flex-col gap-6 p-4">
      <header className="flex flex-col gap-1">
        {at >= 0 && (
          <p className="text-sm text-muted-foreground">
            Paper {at + 1} of {paperIds.length}
          </p>
        )}
        <h2 className="text-lg font-bold">{heading?.title ?? "Loading the paper"}</h2>
        {heading && (
          <p className="text-sm">{[heading.authors, heading.year].filter(Boolean).join(" · ")}</p>
        )}
      </header>
      {question && <p className="font-semibold">{question.text}</p>}
      {!criteria || !criterion ? (
        <EmptyState>This question&rsquo;s criteria are not set yet.</EmptyState>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Menu
            trigger={`Question ${index + 1} of ${criteria.length}`}
            variant="text"
            items={criteria.map((c, i) => ({
              id: String(i),
              label: `${i + 1}. ${c.text}${choiceOf(choices, paperId, c.criterionId) ? "" : " (unanswered)"}`,
            }))}
            onAction={(id) => onJump(Number(id))}
          />
          <RadioGroup
            key={criterion.criterionId}
            label={criterion.text}
            name={criterion.criterionId}
            options={criterion.options}
            value={choiceOf(choices, paperId, criterion.criterionId) ?? null}
            onChange={(value) => onChoose(criterion.criterionId, value)}
          />
          <StickyBar side="bottom" className="flex items-center gap-3">
            <Button type="submit" disabled={!step}>
              {nextLabel(index, criteria.length, at, paperIds.length)}
            </Button>
            {!step && <span>Answer this question to go on.</span>}
          </StickyBar>
        </form>
      )}
      {data && <DataElements data={data} onShow={show} />}
    </div>
  );

  return (
    <SplitView
      className={className}
      start={start}
      end={
        source ? (
          <PdfReader
            source={source}
            marks={marks}
            current={current}
            target={current ? { mark: current } : undefined}
            jump={jump}
            onMarkActivate={show}
            className="h-full"
          />
        ) : (
          <EmptyState>This paper&rsquo;s PDF is not served yet.</EmptyState>
        )
      }
      startLabel="Question"
      endLabel="Paper"
      storageKey="evidence-review"
    />
  );
}

/** The route's page: one question on one paper, read through the Client and
 *  the review's queries. */
export function PaperStepPage({ paperId }: { paperId: string }) {
  const { topicId, questionId, choices, setChoice } = useReview();
  const navigate = useNavigate();
  const heading = usePaperHeading(topicId, paperId);
  const question = useQuery(reviewQuestionQuery(topicId, questionId));
  const criteria = useQuery(criteriaQuery(topicId, questionId));
  const data = useQuery(questionDataQuery(topicId, questionId, paperId));
  const source = useQuery(pdfSourceQuery(topicId, paperId));
  const [index, setIndex] = useState<number>();

  const ordered = useMemo(() => (criteria.data ? criteriaInOrder(criteria.data) : null), [criteria.data]);

  if (heading.isError)
    return (
      <ErrorState onRetry={() => void heading.refetch()}>The paper could not be loaded.</ErrorState>
    );
  if (question.isPending || criteria.isPending) return <LoadingState label="Loading the question" />;

  return (
    <PaperStep
      className="my-6 h-[80vh]"
      question={question.data ?? null}
      paperId={paperId}
      heading={heading.data}
      criteria={ordered}
      choices={choices}
      index={index ?? (ordered ? firstOpen(ordered, choices, paperId) : 0)}
      onChoose={(criterionId, value) => setChoice(paperId, criterionId, value)}
      onJump={setIndex}
      onStep={(step) => {
        if (step.to === "criterion") return setIndex(step.index);
        if (step.to === "paper")
          return void navigate({
            to: "/topics/$topicId/topic-analysis/questions/$questionId/papers/$paperId",
            params: { topicId, questionId, paperId: step.paperId },
          });
        void navigate({
          to: "/topics/$topicId/topic-analysis/questions/$questionId/answer",
          params: { topicId, questionId },
        });
      }}
      data={data.data ?? null}
      source={source.data ?? null}
    />
  );
}
