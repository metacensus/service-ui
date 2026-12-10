import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { capturePdfSelection } from "./pdfSelection";

type Box = { left: number; top: number; width: number; height: number };

// Just enough of the DOM: elements with a parent, an aria-label and a box.
class FakeElement {
  constructor(
    readonly parentElement: FakeElement | null,
    private readonly label: string | null = null,
    readonly box: Box | null = null
  ) {}
  getAttribute(name: string) {
    return name === "aria-label" ? this.label : null;
  }
  contains(node: { parentElement: FakeElement | null }) {
    for (let n: typeof node | null = node; n; n = n.parentElement) {
      if (n === this) return true;
    }
    return false;
  }
  getBoundingClientRect() {
    return this.box;
  }
}

const pageIn = (parent: FakeElement, n: number, left: number, top: number) =>
  new FakeElement(parent, `Page ${n}`, { left, top, width: 200, height: 400 });

const viewer = new FakeElement(null);
const page1 = pageIn(viewer, 1, 0, 0);
const page2 = pageIn(viewer, 2, 0, 410);
const elsewhere = pageIn(new FakeElement(null), 1, 300, 0);

const textOn = (page: FakeElement) => ({ parentElement: new FakeElement(page) });

// The text layer's span under a point, if a page is there.
function elementFromPoint(x: number, y: number) {
  const page = [page1, page2, elsewhere].find(
    ({ box }) =>
      box &&
      x >= box.left &&
      x < box.left + box.width &&
      y >= box.top &&
      y < box.top + box.height
  );
  return page ? new FakeElement(page) : null;
}

function select(
  rects: Box[],
  { anchor = textOn(page2), focus = textOn(page1), text = "low dose" } = {}
) {
  vi.stubGlobal("window", {
    getSelection: () => ({
      rangeCount: 1,
      anchorNode: anchor,
      focusNode: focus,
      toString: () => text,
      getRangeAt: () => ({ getClientRects: () => rects }),
    }),
  });
}

const capture = () => capturePdfSelection(viewer as unknown as HTMLElement);

beforeEach(() => {
  vi.stubGlobal("Element", FakeElement);
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("document", { elementFromPoint });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("capturePdfSelection", () => {
  it("anchors a selection to fractions of each page it covers, in page order", () => {
    select([
      { left: 40, top: 450, width: 60, height: 20 },
      { left: 20, top: 100, width: 100, height: 20 },
      { left: 120, top: 100, width: 0, height: 20 },
      { left: 20, top: 402, width: 100, height: 4 },
      { left: 320, top: 100, width: 100, height: 20 },
    ]);

    expect(capture()).toEqual({
      text: "low dose",
      sourceLocation: [
        { page: 1, rects: [{ x: 0.1, y: 0.25, w: 0.5, h: 0.05 }] },
        { page: 2, rects: [{ x: 0.2, y: 0.1, w: 0.3, h: 0.05 }] },
      ],
    });
  });

  it("captures nothing from a selection that leaves the viewer", () => {
    select([{ left: 20, top: 100, width: 100, height: 20 }], {
      focus: textOn(elsewhere),
    });

    expect(capture()).toBeNull();
  });

  it("captures nothing from an empty selection", () => {
    select([], { text: "" });

    expect(capture()).toBeNull();
  });
});
