import {
  truncateSchemaValue,
  type SchemaExplorerModel,
  type SchemaFieldView,
} from "./schemaView";

/** One entry of a vocabulary the run serves. */
type SchemaDiagramLabel = { vocabulary: string; id: string; label: string };

/** One group of the diagram, read from the run. */
export type SchemaDiagramGroup = {
  name: string;
  /** Its fields, by their names in the schema summary. */
  fields: string[];
  /** The vocabularies its fields name. */
  vocabularies: string[];
  /** The entries of those the run serves. */
  labels: SchemaDiagramLabel[];
};

/** The group holding the summary's fields that no group of the run holds. */
export const OTHER_FIELDS = "Other schema fields";

type SchemaDiagramLabelNode = SchemaDiagramLabel & { kind: "label"; key: string };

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

/** The run's groups, then, if any field of the summary sits in none, `OTHER_FIELDS`. */
export function withOtherFields(
  groups: SchemaDiagramGroup[],
  model: SchemaExplorerModel
): SchemaDiagramGroup[] {
  const grouped = new Set(groups.flatMap((group) => group.fields));
  const other = model.fields
    .map((field) => field.name)
    .filter((name) => !grouped.has(name));
  return other.length === 0
    ? groups
    : [...groups, { name: OTHER_FIELDS, fields: other, vocabularies: [], labels: [] }];
}

/**
 * A group's sections, each with at least one node. `labelsAvailable` is false
 * when its fields name vocabularies the run serves no entry of.
 */
export function buildDiagramSections(
  model: SchemaExplorerModel,
  group: SchemaDiagramGroup
): { sections: SchemaDiagramSection[]; labelsAvailable: boolean } {
  const present = new Map(model.fields.map((field) => [field.name, field]));
  const sections: SchemaDiagramSection[] = [
    {
      title: "Standardized labels",
      nodes: group.labels.map((label) => ({
        ...label,
        kind: "label" as const,
        key: `${label.vocabulary}:${label.id}`,
      })),
    },
    {
      title: "Schema fields",
      nodes: group.fields.flatMap((name) => {
        const view = present.get(name);
        return view ? [{ kind: "field" as const, key: `field:${name}`, view }] : [];
      }),
    },
  ];
  return {
    sections: sections.filter((section) => section.nodes.length > 0),
    labelsAvailable: group.vocabularies.length === 0 || group.labels.length > 0,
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
