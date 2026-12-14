import { EmptyState, PageHeader } from "@metacensus/library-ui";

/** What an exploration's address shows until the Workbench itself is built. */
const WorkbenchOpening = () => (
  <article className="mt-6 flex flex-col gap-6">
    <PageHeader title="Workbench" />
    <EmptyState>The Workbench opens here.</EmptyState>
  </article>
);

export default WorkbenchOpening;
