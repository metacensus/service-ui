import { useState } from "react";
import { Analysis_Status, ApiError } from "@metacensus/library-api";
import { ErrorState, LoadingState, Notice } from "@metacensus/library-ui";
import { isRefusal, refusal } from "@/features/analysis/model/refusal";
import Compare from "../compare/Compare";
import ModelSteps from "../model-steps/ModelSteps";
import { PlanFold } from "../result/PlanFold";
import Result from "../result/Result";
import { RunButton } from "../run/RunButton";
import Shelf from "../shelf/Shelf";
import { useShelf } from "../shelf/useShelf";
import Studies from "../studies/Studies";
import { changesOf } from "../spec/changes";
import { contentOf } from "../spec/model";
import { UnusableRun, type SpecHandle } from "../spec/useSpec";
import type { Proposed, SectionChat } from "./section";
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
 *  folder. While a proposal is previewed, each section is told what it changes
 *  from the latest revision; a held exploration has none to compare with. With
 *  a finished result in view the plan folds to one line per half. While
 *  results are compared, the comparison takes the result's place: two at once,
 *  or three while the chat is folded. */
const Canvas = ({ topicId, spec, chat, chatFolded = false }: { topicId: string; spec: SpecHandle; chat: SectionChat; chatFolded?: boolean }) => {
  const { view, latest } = spec;
  const proposed: Proposed | undefined = view?.proposed && latest ? changesOf(contentOf(latest), view.content) : undefined;
  const shelf = useShelf(topicId, latest?.id);
  const most = chatFolded ? 3 : 2;
  // The result the plan was opened beside; another result in view folds it again.
  const [planShownFor, setPlanShownFor] = useState<string>();
  const folded = shelf.selected?.status === Analysis_Status.Complete && planShownFor !== shelf.selected.id;
  return (
    <section aria-label="Canvas" className="flex min-w-0 flex-1 flex-col gap-8 overflow-y-auto px-8 py-6">
      <h1 className="text-2xl font-semibold">{view?.content.question || "New exploration"}</h1>
      {spec.notice && <Notice tone="info">{spec.notice}</Notice>}
      {view ? (
        <>
          <Shelf topicId={topicId} view={view} spec={spec} chat={chat} proposed={proposed} shelf={shelf} most={most} />
          {folded ? (
            <PlanFold content={view.content} onShow={() => setPlanShownFor(shelf.selected?.id)} />
          ) : (
            <div className="grid grid-cols-2 gap-8">
              <YourData topicId={topicId} view={view} spec={spec} chat={chat} proposed={proposed} />
              <ModelSteps topicId={topicId} view={view} spec={spec} chat={chat} proposed={proposed} />
            </div>
          )}
          <Studies
            topicId={topicId}
            view={view}
            spec={spec}
            chat={chat}
            proposed={proposed}
            footer={(confirmation) => confirmation && <RunButton topicId={topicId} confirmation={confirmation} onStarted={shelf.add} />}
          />
          {shelf.comparing ? (
            <Compare topicId={topicId} shelf={shelf} most={most} />
          ) : (
            <Result topicId={topicId} view={view} spec={spec} chat={chat} proposed={proposed} shelf={shelf} />
          )}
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
