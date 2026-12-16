import { Notice } from "@metacensus/library-ui";

const ReviewStorageNotice = ({ mode }: { mode: "persistent" | "memory" }) => {
  if (mode !== "memory") return null;

  return (
    <Notice className="mt-4">
      Comments are kept only in this browser, and only for this session.
      Decisions are recorded with the run.
    </Notice>
  );
};

export default ReviewStorageNotice;
