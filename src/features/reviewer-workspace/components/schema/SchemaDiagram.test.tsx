import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SchemaDiagram } from "./SchemaDiagram";
import type { SchemaDiagramGroup } from "../../model/schemaDiagram";
import type { SchemaExplorerModel } from "../../model/schemaView";

const RUN = "run-fixture";

const groups: SchemaDiagramGroup[] = [
  { name: "batch", fields: ["material"], vocabularies: [], labels: [] },
  { name: "trial", fields: ["phase"], vocabularies: [], labels: [] },
];

function renderDiagram(runId: string | null, diagramGroups = groups, initialGroup: string | null = null): string {
  return renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <SchemaDiagram
        groups={diagramGroups}
        initialGroup={initialGroup}
        model={{ fields: [{ name: "material" }] } as unknown as SchemaExplorerModel}
        runId={runId}
      />
    </QueryClientProvider>
  );
}

describe("SchemaDiagram server render", () => {
  it("initially has a button per group of the run and no label or field buttons", () => {
    const html = renderDiagram(RUN);
    const buttons = html.match(/data-group="[^"]*"/g) ?? [];
    expect(buttons).toEqual(['data-group="batch"', 'data-group="trial"']);
    expect(html).not.toContain("data-label=");
    expect(html).not.toContain("data-field=");
  });

  it("lists an open group's labels under a heading per vocabulary, none under Schema fields", () => {
    const held: SchemaDiagramGroup[] = [
      {
        name: "batch",
        fields: ["material"],
        vocabularies: ["batch.material", "batch.grade"],
        labels: [{ vocabulary: "batch.material", id: "clay", label: "Clay" }],
      },
    ];
    const html = renderDiagram(RUN, held, "batch");
    expect(html.match(/<h4[^>]*>([^<]*)<\/h4>/g)?.map((h) => h.replace(/<[^>]*>/g, ""))).toEqual([
      "batch.material · 1 entry",
      "batch.grade · no entries",
    ]);
    expect(html.match(/data-label="[^"]*"/g)).toEqual(['data-label="batch.material:clay"']);
  });

  it("renders nothing without a run", () => {
    expect(renderDiagram(null)).toBe("");
  });
});
