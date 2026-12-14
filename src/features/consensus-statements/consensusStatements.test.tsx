import { Prop_Type, Vote_Position, type VoteRecord } from "@metacensus/library-api";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Prop } from "../../../types/Prop";
import { POSITIONS, positionOf, statementsOf, votesOfProp } from "./positions";
import { StatementCardView } from "./StatementCard";
import { VoteList } from "./VotesDrawer";

const prop = (id: string, type: Prop_Type, recorded: string): Prop => ({
  id,
  authorId: "user:1",
  type,
  recorded,
  topicId: "topic:1",
  description: `Statement ${id}`,
});

const vote = (userId: string, position: Vote_Position, extra: Partial<VoteRecord> = {}): VoteRecord => ({
  topicId: "topic:1",
  propId: "s1",
  userId,
  position,
  explanation: "",
  citations: [],
  ...extra,
});

const noop = () => {};

describe("statements", () => {
  it("lists only statements, newest first", () => {
    const rows = [
      prop("q", Prop_Type.TopicQuestion, "2026-01-04"),
      prop("s1", Prop_Type.Statement, "2026-01-01"),
      prop("s3", Prop_Type.Statement, "2026-01-03"),
      prop("s2", Prop_Type.Statement, "2026-01-02"),
    ];
    expect(statementsOf(rows).map((p) => p.id)).toEqual(["s3", "s2", "s1"]);
  });
});

describe("positions", () => {
  it("offers For, Against and Abstain, never Unspecified", () => {
    expect(POSITIONS.map((p) => p.value)).toEqual([
      Vote_Position.For,
      Vote_Position.Against,
      Vote_Position.Abstain,
    ]);
    expect(positionOf(Vote_Position.Unspecified)).toBeUndefined();
  });
});

describe("statement card", () => {
  const statement = prop("s1", Prop_Type.Statement, "2026-01-01T00:00:00.000Z");
  const votes = [vote("user:1", Vote_Position.For), vote("user:2", Vote_Position.Against)];

  it("shows the statement, its tally and the caller's own position", () => {
    const html = renderToStaticMarkup(
      <StatementCardView
        statement={statement}
        votes={votes}
        status="success"
        onRetry={noop}
        mine={votes[1]}
        onVote={noop}
        onViewVotes={noop}
      />
    );
    expect(html).toContain("<h2 class=\"mc-card-title\">Statement s1</h2>");
    expect(html).toContain('aria-label="1 for, 0 abstain, 1 against"');
    expect(html).toContain('<span class="mc-chip mc-chip-red">Your vote: Against</span>');
    expect(html).toContain("Change your vote");
  });

  it("takes only its own prop's votes from the topic's one read", () => {
    const other = vote("user:3", Vote_Position.For, { propId: "s2" });
    expect(votesOfProp([...votes, other], "s1")).toEqual(votes);
  });

  it("offers a first vote, and no votes to view, before anyone votes", () => {
    const html = renderToStaticMarkup(
      <StatementCardView
        statement={statement}
        votes={[]}
        status="success"
        onRetry={noop}
        mine={undefined}
        onVote={noop}
        onViewVotes={noop}
      />
    );
    expect(html).toContain(">Vote</button>");
    expect(html).toContain("disabled=\"\">View votes</button>");
    expect(html).not.toContain("Your vote");
  });

  it("names its author and no verdict", () => {
    const html = renderToStaticMarkup(
      <StatementCardView
        statement={{ ...statement, conclusion: "passed", concluded: "2026-02-01" }}
        author="Ada"
        votes={votes}
        status="success"
        onRetry={noop}
        mine={undefined}
        onVote={noop}
        onViewVotes={noop}
      />
    );
    expect(html).toContain("by Ada");
    expect(html).not.toContain("passed");
  });

  it("says votes are loading, or could not load", () => {
    const render = (status: "pending" | "error") =>
      renderToStaticMarkup(
        <StatementCardView
          statement={statement}
          votes={undefined}
          status={status}
          error="boom"
          onRetry={noop}
          mine={undefined}
          onVote={noop}
          onViewVotes={noop}
        />
      );
    expect(render("pending")).toContain("Loading votes");
    expect(render("error")).toContain("Could not load the votes: boom");
  });
});

describe("vote list", () => {
  it("names each voter with a chip of their position and the words they cite", () => {
    const html = renderToStaticMarkup(
      <VoteList
        statement="Aspirin lowers risk."
        votes={[
          vote("user:1", Vote_Position.For, { explanation: "Strong trials." }),
          vote("user:2", Vote_Position.Against, { citations: [{ start: 8, end: 14 }] }),
        ]}
        users={[
          { id: "user:1", name: "Sophia Taylor" },
          { id: "user:2", name: "Ada Lovelace" },
        ]}
      />
    );
    expect(html).toContain("Sophia Taylor</span><span class=\"mc-chip mc-chip-blue\">For</span>");
    expect(html).toContain("Strong trials.");
    expect(html).toContain("Ada Lovelace</span><span class=\"mc-chip mc-chip-red\">Against</span>");
    expect(html).toContain(">lowers</q>");
  });
});
