import { ApiError } from "@metacensus/library-api";
import { describe, expect, it } from "vitest";

import { isUnserved } from "./apiClient";

const answered = (status: number, code?: string) =>
  new ApiError("GET", "/x", status, code ? JSON.stringify({ error: "", code }) : "");

describe("isUnserved", () => {
  it.each([
    ["a bare 501", answered(501), false, true],
    ["a 503 coded unavailable", answered(503, "unavailable"), false, true],
    ["a bare 503", answered(503), false, false],
    ["a 404", answered(404), false, false],
    ["a 404 on an unmounted route", answered(404), true, true],
    ["a 500", answered(500, "internal"), false, false],
    ["a 500 on an unmounted route", answered(500), true, false],
    ["an error that is not the API's", new Error("boom"), true, false],
  ])("reads %s", (_, error, unmounted, expected) => {
    expect(isUnserved(error, unmounted)).toBe(expected);
  });
});
