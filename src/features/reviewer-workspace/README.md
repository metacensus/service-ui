# Reviewer Workspace Feature

Topic-scoped Comparanda extraction review lives here. The run is the topic's latest, or the one the `run` search param names (`useSelectedRun` in `features/extraction`). The Data page reads it from the API through `data/api.ts`; the reads the API does not serve yet answer their empty state from `data/snapshot.ts`. Review events persist through the replaceable adapter in `data/persistence.ts`.

The presentation sequence is Schema, Data, then Review. Components keep a generic ordering where no papers or review units are featured.

The run's data is confidential: never import an export, or commit one or its PDFs, to the UI repository.

The export-backed tests read a run's export from a local server, under the ignored `public/reviewer-snapshots/`, at `DEMO_BASE_URL` (default `http://localhost:5173`) and skip only when it is unreachable.
