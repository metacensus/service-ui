// stand-in: library-ui#613
import { useQuery } from "@tanstack/react-query";
import { Dialog, ErrorState, LoadingState, Notice } from "@metacensus/library-ui";
import { PdfReader } from "@metacensus/library-ui/pdf";
import { passageQuery, type PaperFile } from "./data";
import { whereOf, type Printed } from "./model";

export const PASSAGE_MARK = "passage";

export type FocusModeProps = {
  open: boolean;
  onClose: () => void;
  printed: Printed;
  /** The study's name. */
  study: string;
  /** The file the run read; none where the run did not record it. */
  file: PaperFile | undefined;
  /** What to search the PDF for, best first. */
  sought: readonly string[];
};

const Reader = ({ file, sought, where }: { file: PaperFile; sought: readonly string[]; where: string }) => {
  const passage = useQuery(passageQuery(file, sought));
  if (passage.isPending) return <LoadingState label="Opening the paper" lines={6} />;
  if (passage.isError) return <ErrorState onRetry={() => void passage.refetch()}>The paper's file could not be opened.</ErrorState>;
  const { source, anchor } = passage.data;
  return (
    <>
      {!anchor && <Notice tone="info">The passage's words were not found in this PDF, so it opens at its first page.</Notice>}
      <PdfReader
        source={source}
        marks={anchor ? [{ id: PASSAGE_MARK, anchor, label: `${where}: ${sought[0] ?? ""}` }] : []}
        target={anchor ? { mark: PASSAGE_MARK } : { page: 1 }}
        className="h-[480px] min-h-0"
      />
    </>
  );
};

/** A passage in focus mode: centred, 960px wide and modal, the page behind
 *  dimmed and blurred, a breadcrumb naming the study and where in it the
 *  passage is, whose study steps back to the canvas, over its PDF with the
 *  passage marked on its page. */
export function FocusMode({ open, onClose, printed, study, file, sought }: FocusModeProps) {
  const where = whereOf(printed.evidence);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      label={`${study}, ${where}`}
      className="w-[960px] max-w-[calc(100vw-4rem)] backdrop:bg-black/40 backdrop:backdrop-blur-[6px]"
    >
      <div className="flex max-h-[560px] flex-col gap-3">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-sm">
            <li>
              <button type="button" className="underline" onClick={onClose}>
                {study}
              </button>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="location">{where}</li>
          </ol>
        </nav>
        {open &&
          (file ? (
            <Reader file={file} sought={sought} where={where} />
          ) : (
            <Notice tone="info">The run did not record which file of this paper it read, so its passage cannot open.</Notice>
          ))}
      </div>
    </Dialog>
  );
}
