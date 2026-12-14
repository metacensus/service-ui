import { AddPaperForm } from "@/features/papers";

type CreatePaperProps = {
  topicId: string;
  setDrawerOpen: (open: boolean) => void;
};

/** The papers page's add-paper form, for the drawers that open it with these props. */
const CreatePaper = ({ topicId, setDrawerOpen }: CreatePaperProps) => (
  <AddPaperForm topicId={topicId} onDone={() => setDrawerOpen(false)} />
);

export default CreatePaper;
