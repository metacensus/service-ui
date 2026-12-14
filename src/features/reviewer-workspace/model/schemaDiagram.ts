import type { RunLabels } from "../types";
import {
  truncateSchemaValue,
  type SchemaExplorerModel,
  type SchemaFieldView,
} from "./schemaView";

/** The diagram's groups, in display order. */
export const SCHEMA_DIAGRAM_GROUPS = [
  "Variants",
  "Study context",
  "Outcomes",
  "Results",
  "Paper",
] as const;

export type SchemaDiagramGroup = (typeof SCHEMA_DIAGRAM_GROUPS)[number];

/** Each group that standardizes a label family, and the family's id field. */
const LABEL_FIELDS: Partial<Record<SchemaDiagramGroup, string>> = {
  Variants: "entity_id",
  "Study context": "study_design_id",
  Outcomes: "outcome_id",
};

/** One entry of the vocabulary a field of the run holds. */
type SchemaDiagramLabelNode = {
  kind: "label";
  key: string;
  field: string;
  id: string;
  label: string;
};

type SchemaDiagramFieldNode = {
  kind: "field";
  key: string;
  view: SchemaFieldView;
};

export type SchemaDiagramNode =
  | SchemaDiagramLabelNode
  | SchemaDiagramFieldNode;

type SchemaDiagramSection = {
  title: string;
  nodes: SchemaDiagramNode[];
};

export const LABEL_FAMILY_FIELDS = new Set([
  "entity_id",
  "entity_raw",
  "study_design_id",
  "study_design_raw",
  "outcome_id",
  "outcome_raw",
]);

const SCHEMA_DIAGRAM_FIELD_ASSIGNMENT: {
  group: SchemaDiagramGroup;
  section: string;
  fields: string[];
}[] = [
  {
    group: "Variants",
    section: "Schema fields",
    fields: [
      "entity_locus_type",
      "entity_definition_note_raw",
      "comparison_group_raw",
      "comparison_group_type",
      "reference_group_raw",
      "genotype_panel_entity_ids",
      "genotype_panel_as_tested_raw",
    ],
  },
  {
    group: "Study context",
    section: "Schema fields",
    fields: [
      "total_n",
      "total_n_definition_raw",
      "genotype_guided_dosing_status",
      "genotyping_method_raw",
      "enrollment_period_raw",
      "population_cancer_types_raw",
      "treatment_setting_raw",
      "analysis_population_raw",
      "administration_form",
      "cohort_overlap_note_raw",
      "fp_exposure_id",
      "fp_exposure_raw",
      "population_ancestry_ids",
      "population_ancestry_raw",
    ],
  },
  {
    group: "Outcomes",
    section: "Schema fields",
    fields: [
      "outcome_category",
      "outcome_definition_note_raw",
      "grade_threshold_id",
      "grade_threshold_raw",
      "grading_scale_id",
      "grading_scale_raw",
      "time_window_id",
      "time_window_raw",
    ],
  },
  {
    group: "Results",
    section: "Schema fields",
    fields: [
      "n_events",
      "n_total",
      "denominator_type",
      "count_as_printed_raw",
      "effect_size_type",
      "effect_size",
      "effect_size_ci_lower",
      "effect_size_ci_upper",
      "p_value",
      "adjustment_status",
      "adjustment_covariates_raw",
      "effect_estimate_as_printed_raw",
      "sensitivity",
      "specificity",
      "positive_predictive_value",
      "negative_predictive_value",
    ],
  },
  {
    group: "Results",
    section: "Provenance",
    fields: ["data_origin_type", "cited_source_reference_raw"],
  },
  {
    group: "Paper",
    section: "Paper identity",
    fields: ["pmid", "doi", "author", "year", "journal"],
  },
];

export function assignedDiagramFieldNames(): string[] {
  return SCHEMA_DIAGRAM_FIELD_ASSIGNMENT.flatMap((entry) => entry.fields);
}

const fieldNode = (view: SchemaFieldView): SchemaDiagramNode => ({
  kind: "field",
  key: `field:${view.name}`,
  view,
});

/**
 * A group's sections, each with at least one node. Its Standardized labels are
 * the entries of the vocabularies its fields hold, from `idLabels`, the run's
 * labels by field; `labelsAvailable` is false only for a label-family group
 * whose fields hold no vocabulary, and true while the labels are unread.
 */
export function buildDiagramSections(
  model: SchemaExplorerModel,
  idLabels: RunLabels["id_labels"] | undefined,
  group: SchemaDiagramGroup
): { sections: SchemaDiagramSection[]; labelsAvailable: boolean } {
  const present = new Map(model.fields.map((field) => [field.name, field]));
  const assignments = SCHEMA_DIAGRAM_FIELD_ASSIGNMENT.filter(
    (entry) => entry.group === group
  );
  const familyField = LABEL_FIELDS[group];
  const groupFields = [
    ...(familyField ? [familyField] : []),
    ...assignments.flatMap((entry) => entry.fields),
  ];
  const labels: SchemaDiagramNode[] = groupFields.flatMap((field) =>
    Object.entries(idLabels?.[field] ?? {}).map(([id, label]) => ({
      kind: "label" as const,
      key: `${field}:${id}`,
      field,
      id,
      label,
    }))
  );
  const sections: SchemaDiagramSection[] = [
    { title: "Standardized labels", nodes: labels },
    ...assignments.map((entry) => ({
      title: entry.section,
      nodes: entry.fields
        .filter((name) => present.has(name))
        .map((name) => fieldNode(present.get(name)!)),
    })),
  ];
  if (group === "Results") {
    const assigned = new Set(assignedDiagramFieldNames());
    const extra = [...present.values()].filter(
      (view) => !assigned.has(view.name) && !LABEL_FAMILY_FIELDS.has(view.name)
    );
    if (extra.length > 0) {
      sections.push({
        title: "Other schema fields",
        nodes: extra.map(fieldNode),
      });
    }
  }
  return {
    sections: sections.filter((section) => section.nodes.length > 0),
    labelsAvailable: !familyField || !idLabels || labels.length > 0,
  };
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatFillRate(fillRate: number): string {
  if (fillRate >= 1) return "100%";
  const pct = Math.round(fillRate * 100);
  if (pct <= 0) return fillRate > 0 ? "<1%" : "0%";
  return `${pct}%`;
}

type SchemaFieldStatsView = {
  type: string;
  fillRate: string;
  papersPopulating: string;
  distinctValues: string;
  topValues: { value: string; formattedCount: string }[];
};

export function buildFieldStatsView(
  field: SchemaFieldView,
  totalPapers: number
): SchemaFieldStatsView {
  return {
    type: field.field.type ?? "unspecified",
    fillRate: formatFillRate(field.fillRate),
    papersPopulating: `${field.field.papers_populating} of ${totalPapers}`,
    distinctValues: formatCount(field.field.distinct_values),
    topValues: (field.field.top_values ?? []).slice(0, 5).map((value) => ({
      value: truncateSchemaValue(value.value),
      formattedCount: formatCount(value.count),
    })),
  };
}
