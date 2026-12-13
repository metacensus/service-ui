import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import TopicGroupMembers, { groupMembers } from "./TopicGroupMembers";

const members = [
  { id: "user:12", name: "Sophia Taylor" },
  { id: "user:27", name: "Ada Lovelace (hypothetical)" },
];

describe("group members", () => {
  it("turns the hypothetical suffix into a flag", () => {
    expect(groupMembers(members)).toEqual([
      { id: "user:12", name: "Sophia Taylor", hypothetical: false },
      { id: "user:27", name: "Ada Lovelace", hypothetical: true },
    ]);
  });

  it("marks hypothetical members and explains them", () => {
    const html = renderToStaticMarkup(<TopicGroupMembers members={members} />);
    expect(html).toContain("Group members");
    expect(html).toContain("Ada Lovelace");
    expect(html).toContain(">hypothetical<");
    expect(html).toContain("not real accounts");
  });

  it("has an empty state", () => {
    const html = renderToStaticMarkup(<TopicGroupMembers members={[]} />);
    expect(html).toContain("No one has joined this topic yet.");
  });
});
