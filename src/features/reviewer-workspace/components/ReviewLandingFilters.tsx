"use client";

import { Field, Label, Select, SegmentedControl } from "@metacensus/library-ui";
import {
  REVIEW_LANDING_ALL,
  type ReviewLandingStatusFilter,
  type ReviewTaskFilters,
} from "../model/reviewTasks";

type ReviewLandingOption<T extends string = string> = {
  value: T;
  label: string;
};

type ReviewLandingFiltersProps = {
  filters: ReviewTaskFilters;
  paperOptions: ReviewLandingOption[];
  visibleCount: number;
  totalCount: number;
  onChange: (filters: ReviewTaskFilters) => void;
  /** Null when no API serves the working set: the toggle is not offered. */
  useWorkingSet: boolean | null;
  onUseWorkingSet: (use: boolean) => void;
  showCandidates: boolean;
  onShowCandidates: (show: boolean) => void;
};

const STATUS_OPTIONS: ReviewLandingOption<ReviewLandingStatusFilter>[] = [
  { value: REVIEW_LANDING_ALL, label: "All" },
  { value: "open", label: "Open" },
  { value: "decided", label: "Decided" },
];

const ReviewLandingFilters = ({
  filters,
  paperOptions,
  visibleCount,
  totalCount,
  onChange,
  useWorkingSet,
  onUseWorkingSet,
  showCandidates,
  onShowCandidates,
}: ReviewLandingFiltersProps) => {
  const update = (patch: Partial<ReviewTaskFilters>) =>
    onChange({ ...filters, ...patch });

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-wrap items-end gap-4">
        <Field>
          <Label htmlFor="review-paper-filter">Paper</Label>
          <Select
            id="review-paper-filter"
            value={filters.paperId}
            onChange={(event) => update({ paperId: event.target.value })}
          >
            <option value={REVIEW_LANDING_ALL}>All papers</option>
            {paperOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <SegmentedControl
          label="Status"
          options={STATUS_OPTIONS}
          value={filters.status}
          onChange={(status) => update({ status })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {useWorkingSet !== null && (
          <label className="flex cursor-pointer items-center gap-1.5 text-foreground">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={useWorkingSet}
              onChange={(event) => onUseWorkingSet(event.target.checked)}
            />
            Use working set
          </label>
        )}
        <label className="flex cursor-pointer items-center gap-1.5 text-foreground">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={showCandidates}
            onChange={(event) => onShowCandidates(event.target.checked)}
          />
          Show unselected candidates
        </label>
        <span>
          Showing {visibleCount.toLocaleString("en-US")}/
          {totalCount.toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
};

export default ReviewLandingFilters;
