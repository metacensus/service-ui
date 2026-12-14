import {
  apiPrefix as api,
  Identifier_Scheme,
  type PaperSigned,
  type Publication,
} from "@metacensus/library-api";
import { axe, expect, test } from "./app";

test.use({ signedIn: true, tolerated: [`${api}/topic/t1/paper/missing`] });

const paper: PaperSigned = {
  id: "p1",
  recorded: "2026-01-01T00:00:00Z",
  content: { topicId: "t1", publicationId: "pub1" },
};
const publication: Publication = {
  id: "pub1",
  recorded: "2026-01-01T00:00:00Z",
  identifiers: [
    { scheme: Identifier_Scheme.Doi, value: "10.1000/xyz" },
    { scheme: Identifier_Scheme.Pmid, value: "12345" },
  ],
  title: "Sleep and memory",
  journal: "Journal of Sleep",
  published: "2021 Mar 4",
  abstract: "Sleep helps memory.",
  authors: [],
};

test("the extraction page shows the publication's title and what extraction needs", async ({
  page,
}) => {
  await page.route(`**${api}/topic/t1/paper/p1`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(paper),
    }),
  );
  await page.route(`**${api}/publication/pub1`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(publication),
    }),
  );
  await page.goto("/topics/t1/topic-extraction/p1");
  await expect(
    page.getByRole("heading", { name: "Sleep and memory" }),
  ).toBeVisible();
  await expect(
    page.getByText("Once this paper's data is extracted, it appears here for review."),
  ).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a missing paper says so", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/missing`, (route) =>
    route.fulfill({
      status: 404,
      contentType: "text/plain",
      body: "not found",
    }),
  );
  await page.goto("/topics/t1/topic-extraction/missing");
  await expect(page.getByText("This topic has no such paper.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});
