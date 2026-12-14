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

function renderDiagram(runId: string | null): string {
  return renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <SchemaDiagram
        groups={groups}
        model={{ fields: [] } as unknown as SchemaExplorerModel}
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

  it("renders nothing without a run", () => {
    expect(renderDiagram(null)).toBe("");
  });
});
