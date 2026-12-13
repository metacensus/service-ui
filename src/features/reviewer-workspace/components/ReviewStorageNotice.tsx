import { Notice } from "@metacensus/library-ui";

const ReviewStorageNotice = ({ mode }: { mode: "persistent" | "memory" }) => {
  if (mode !== "memory") return null;

  return (
    <Notice tone="info" className="mt-4">
      Review decisions are only saved for this browser session. Keep this tab
      open until you have exported your review.
    </Notice>
  );
};

export default ReviewStorageNotice;
