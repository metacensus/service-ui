"use client";

import { useState } from "react";
import { ConfirmDialog, Menu } from "@metacensus/library-ui";
import type {
  ReviewComment,
  StoredReviewAction,
} from "../types";

type ReviewWorkspaceMenuProps = {
  runId: string;
  reviewerName: string | null;
  actions: StoredReviewAction[];
  actionHistory: StoredReviewAction[];
  comments: ReviewComment[];
  onReset: () => Promise<unknown>;
};

const ReviewWorkspaceMenu = ({
  runId,
  reviewerName,
  actions,
  actionHistory,
  comments,
  onReset,
}: ReviewWorkspaceMenuProps) => {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const exportReview = () => {
    const payload = {
      run_id: runId,
      exported_at: new Date().toISOString(),
      reviewer: reviewerName,
      actions,
      action_history: actionHistory,
      comments,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${runId}-review-actions.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const reset = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await onReset();
      setConfirmingReset(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <Menu
        trigger="Review workspace"
        variant="secondary"
        align="end"
        items={[
          { id: "export", label: "Export review JSON" },
          { id: "reset", label: "Reset local review state" },
        ]}
        onAction={(id) => {
          if (id === "export") exportReview();
          else setConfirmingReset(true);
        }}
      />
      <ConfirmDialog
        open={confirmingReset}
        title="Reset local review state?"
        confirmLabel={resetting ? "Resetting..." : "Confirm reset"}
        danger
        onConfirm={() => void reset()}
        onCancel={() => setConfirmingReset(false)}
      >
        Decisions and comments stored in this browser for this run are removed.
      </ConfirmDialog>
    </>
  );
};

export default ReviewWorkspaceMenu;
