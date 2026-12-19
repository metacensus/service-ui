import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A `window` whose storage is `storage`, or throws on every touch when it is `"blocked"`. */
function withStorage(storage: Storage | "blocked") {
  vi.stubGlobal("window", {
    get localStorage() {
      if (storage === "blocked") throw new DOMException("denied", "SecurityError");
      return storage;
    },
  });
}

const fakeStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  } as Storage;
};

describe("signing memory", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("counts signatures and remembers the explanation in the browser's storage", async () => {
    const storage = fakeStorage();
    withStorage(storage);
    const memory = await import("./signingMemory");
    expect(memory.signatureCount()).toBe(0);
    expect(memory.explained()).toBe(false);
    memory.noteSignature();
    memory.noteSignature();
    memory.markExplained();
    expect(storage.getItem("mc.signing.signatures")).toBe("2");
    expect(memory.explained()).toBe(true);

    // A later page load reads what the last one stored.
    vi.resetModules();
    const again = await import("./signingMemory");
    expect(again.signatureCount()).toBe(2);
    expect(again.explained()).toBe(true);
  });

  it("holds the same memories for the page when the storage is blocked, and throws nothing", async () => {
    withStorage("blocked");
    const memory = await import("./signingMemory");
    expect(memory.signatureCount()).toBe(0);
    expect(() => memory.noteSignature()).not.toThrow();
    expect(() => memory.markExplained()).not.toThrow();
    expect(memory.signatureCount()).toBe(1);
    expect(memory.explained()).toBe(true);
  });

  it("works where there is no window at all", async () => {
    const memory = await import("./signingMemory");
    expect(memory.explained()).toBe(false);
    memory.noteSignature();
    expect(memory.signatureCount()).toBe(1);
  });
});
