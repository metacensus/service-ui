import { ApiError } from "@metacensus/library-api";
import { ErrorState, LoadingState, Notice } from "@metacensus/library-ui";
import { isRefusal, refusal } from "@/features/analysis/model/refusal";
import ModelSteps from "../model-steps/ModelSteps";
import Result from "../result/Result";
import Shelf from "../shelf/Shelf";
import Studies from "../studies/Studies";
import type { SpecHandle } from "../spec/useSpec";
import YourData from "../your-data/YourData";

const missing = (error: unknown) => error instanceof ApiError && error.status === 404;

const failure = (error: unknown) =>
  missing(error)
    ? "This exploration does not exist in this topic."
    : refusal(error, {
        unavailable: "The Workbench is not available yet.",
        notMember: "Only this topic's members can open its explorations.",
        fallback: "The exploration could not be loaded.",
      });

/** The member's canvas: the spec in view, each section mounted from its own folder. */
const Canvas = ({ spec }: { spec: SpecHandle }) => {
  const { view } = spec;
  return (
    <section aria-label="Canvas" className="flex min-w-0 flex-1 flex-col gap-8 overflow-y-auto px-8 py-6">
      <h1 className="text-2xl font-semibold">{view?.content.question || "New exploration"}</h1>
      {spec.notice && <Notice tone="info">{spec.notice}</Notice>}
      {view ? (
        <>
          <Shelf view={view} spec={spec} />
          <div className="grid grid-cols-2 gap-8">
            <YourData view={view} spec={spec} />
            <ModelSteps view={view} spec={spec} />
          </div>
          <Studies view={view} spec={spec} />
          <Result view={view} spec={spec} />
        </>
      ) : spec.error ? (
        <ErrorState onRetry={isRefusal(spec.error) || missing(spec.error) ? undefined : spec.refetch}>{failure(spec.error)}</ErrorState>
      ) : (
        <LoadingState label="Loading the exploration" lines={4} />
      )}
    </section>
  );
};

export default Canvas;
