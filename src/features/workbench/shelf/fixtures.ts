import type { Analysis } from "@metacensus/library-api";
import { vi } from "vitest";
import type { ShelfState } from "./useShelf";

/** A shelf holding `analyses`, nothing chosen or ticked, comparing `comparing`. */
export const shelfOf = (analyses: readonly Analysis[] = [], comparing?: readonly Analysis[], most = 2): ShelfState => ({
  analyses,
  selected: undefined,
  draft: false,
  select: vi.fn(),
  add: vi.fn(),
  most,
  ticked: [],
  setTicked: vi.fn(),
  comparing,
  compare: vi.fn(),
});
