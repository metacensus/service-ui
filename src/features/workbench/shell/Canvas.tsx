import { useState } from "react";
import { Analysis_Status, ApiError } from "@metacensus/library-api";
import { ErrorState, LoadingState, Notice } from "@metacensus/library-ui";
import { isRefusal, refusal } from "@/features/analysis/model/refusal";
import ModelSteps from "../model-steps/ModelSteps";
import { PlanFold } from "../result/PlanFold";
import Result from "../result/Result";
import { RunButton } from "../run/RunButton";
import Shelf from "../shelf/Shelf";
import { useShelf } from "../shelf/useShelf";
import Studies from "../studies/Studies";
import { UnusableRun, type SpecHandle } from "../spec/useSpec";
import type { SectionChat } from "./section";
import YourData from "../your-data/YourData";

const missing = (error: unknown) => error instanceof ApiError && error.status === 404;

const final = (error: unknown) => isRefusal(error) || missing(error) || error instanceof UnusableRun;

const failure = (error: unknown) =>
  error instanceof UnusableRun
    ? error.message
    : missing(error)
    ? "This exploration does not exist in this topic."
    : refusal(error, {
        unavailable: "The Workbench is not available yet.",
        notMember: "Only this topic's members can open its explorations.",
        fallback: "The exploration could not be loaded.",
      });

/** The member's canvas: the spec in view, each section mounted from its own
 *  folder. With a finished result in view the plan folds to one line per half. */
const Canvas = ({ topicId, spec, chat }: { topicId: string; spec: SpecHandle; chat: SectionChat }) => {
  const { view } = spec;
  const shelf = useShelf(topicId, spec.latest?.id);
  // The result the plan was opened beside; another result in view folds it again.
  const [planShownFor, setPlanShownFor] = useState<string>();
  const folded = shelf.selected?.status === Analysis_Status.Complete && planShownFor !== shelf.selected.id;
  return (
    <section aria-label="Canvas" className="flex min-w-0 flex-1 flex-col gap-8 overflow-y-auto px-8 py-6">
      <h1 className="text-2xl font-semibold">{view?.content.question || "New exploration"}</h1>
      {spec.notice && <Notice tone="info">{spec.notice}</Notice>}
      {view ? (
        <>
          <Shelf topicId={topicId} view={view} spec={spec} chat={chat} shelf={shelf} />
          {folded ? (
            <PlanFold content={view.content} onShow={() => setPlanShownFor(shelf.selected?.id)} />
          ) : (
            <div className="grid grid-cols-2 gap-8">
              <YourData topicId={topicId} view={view} spec={spec} chat={chat} />
              <ModelSteps topicId={topicId} view={view} spec={spec} chat={chat} />
            </div>
          )}
          <Studies
            topicId={topicId}
            view={view}
            spec={spec}
            chat={chat}
            footer={(confirmation) => confirmation && <RunButton topicId={topicId} confirmation={confirmation} onStarted={shelf.add} />}
          />
          <Result topicId={topicId} view={view} spec={spec} chat={chat} shelf={shelf} />
        </>
      ) : spec.error ? (
        <ErrorState onRetry={final(spec.error) ? undefined : spec.refetch}>{failure(spec.error)}</ErrorState>
      ) : (
        <LoadingState label="Loading the exploration" lines={4} />
      )}
    </section>
  );
};

export default Canvas;
