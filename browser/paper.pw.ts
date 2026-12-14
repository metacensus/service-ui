import {
  apiPrefix as api,
  Identifier_Scheme,
  PublicationVersion_Stage as Stage,
  type PaperSigned,
  type Publication,
  type PublicationFileSigned,
  type PublicationVersion,
} from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { axe, expect, test } from "./app";

test.use({
  signedIn: true,
  tolerated: [
    `${api}/topic/t1/paper/missing`,
    `${api}/topic/t1/paper/broken`,
    `${api}/publication/gone`,
    `${api}/publication/pub3/file`,
  ],
});

const paper: PaperSigned = {
  id: "p1",
  recorded: "2026-01-01T00:00:00Z",
  content: { topicId: "t1", publicationId: "pub1" },
};
const publication: Publication = {
  id: "pub1",
  recorded: "2026-01-01T00:00:00Z",
  doi: "10.1000/xyz",
  identifiers: [
    { scheme: Identifier_Scheme.Pmid, value: "12345" },
    { scheme: Identifier_Scheme.Doi, value: "10.1000/xyz" },
    { scheme: Identifier_Scheme.Pmcid, value: "PMC987654" },
    { scheme: Identifier_Scheme.Unspecified, value: "unlabelled-value" },
  ],
  pmid: "12345",
  title: "Sleep and memory",
  journal: "Journal of Sleep",
  published: "2021 Mar 4",
  abstract: "Sleep helps memory.",
  authors: [
    { family: "Smith", given: "Jane", literal: "", orcid: "" },
    { family: "", given: "", literal: "Sleep Study Group", orcid: "" },
  ],
};

/** A one-page PDF that says `text`, its xref offsets counted. */
function pdfSaying(text: string): Buffer {
  const stream = `BT /F1 18 Tf 20 100 Td (${text}) Tj ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

const pdf = pdfSaying("Sleep helps memory.");
const sha256 = createHash("sha256").update(pdf).digest("hex");

const record: PublicationVersion = {
  id: "v1",
  publicationId: "pub1",
  stage: Stage.VersionOfRecord,
  identifiers: [],
  published: "2021 Mar 4",
};
const preprint: PublicationVersion = {
  id: "v2",
  publicationId: "pub1",
  stage: Stage.AuthorsOriginal,
  identifiers: [{ scheme: Identifier_Scheme.Arxiv, value: "2101.00001v2" }],
  published: "2020 Dec 1",
};
const file: PublicationFileSigned = {
  id: "f1",
  recorded: "2026-01-02T00:00:00Z",
  content: { publicationVersionId: "v1", sha256 },
};

/** The publication's versions and files, which the page reads beside it, and the bytes each file serves. */
async function answerFiles(
  page: Page,
  publicationId: string,
  held: { versions: PublicationVersion[]; files: PublicationFileSigned[] },
) {
  const json = (body: unknown) => ({ contentType: "application/json", body: JSON.stringify(body) });
  await page.route(`**${api}/publication/${publicationId}/version`, (route) =>
    route.fulfill(json({ items: held.versions }))
  );
  await page.route(`**${api}/publication/${publicationId}/file`, (route) =>
    route.fulfill(json({ items: held.files }))
  );
  await page.route(`**${api}/publication/${publicationId}/file/*`, (route) =>
    route.fulfill({ contentType: "application/pdf", body: pdf })
  );
}

const answerPaper = async (page: Page) => {
  await page.route(`**${api}/topic/t1/paper/p1`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(paper) })
  );
  await page.route(`**${api}/publication/pub1`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(publication) })
  );
};

test.beforeEach(({ page }) => answerFiles(page, "pub1", { versions: [record, preprint], files: [file] }));

test("the paper page shows its publication", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/p1`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(paper) })
  );
  await page.route(`**${api}/publication/pub1`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(publication) })
  );
  await page.goto("/topics/t1/topic-papers/p1");
  await expect(page.getByRole("heading", { name: "Sleep and memory" })).toBeVisible();
  await expect(page.getByText("Journal of Sleep · 2021 Mar 4")).toBeVisible();
  await expect(page.getByText("Jane Smith, Sleep Study Group")).toBeVisible();
  await expect(page.getByText("PMID 12345 · DOI 10.1000/xyz · PMCID PMC987654")).toBeVisible();
  await expect(page.getByText("unlabelled-value")).toHaveCount(0);
  await expect(page.getByText("Sleep helps memory.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a missing paper says so", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/missing`, (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "not found" })
  );
  await page.goto("/topics/t1/topic-papers/missing");
  await expect(page.getByText("This topic has no such paper.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a failed paper read offers a retry", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/broken`, (route) =>
    route.fulfill({ status: 500, contentType: "text/plain", body: "boom" })
  );
  await page.goto("/topics/t1/topic-papers/broken");
  await expect(page.getByText("The paper could not be loaded.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a missing publication reads as a missing paper", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/p2`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...paper, id: "p2", content: { topicId: "t1", publicationId: "gone" } }),
    })
  );
  await page.route(`**${api}/publication/gone`, (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "not found" })
  );
  await page.goto("/topics/t1/topic-papers/p2");
  await expect(page.getByText("This topic has no such paper.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

const card = (page: Page, title: string) =>
  page.getByRole("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

test("the paper page lists its versions, and opens a file in the reader with the session's token", async ({
  page,
}) => {
  await answerPaper(page);
  const fetched = page.waitForRequest(`**${api}/publication/pub1/file/f1`);
  await page.goto("/topics/t1/topic-papers/p1");

  const ofRecord = card(page, "Version of record");
  await expect(ofRecord.getByText("Published 2021 Mar 4")).toBeVisible();
  const original = card(page, "Author's original");
  await expect(original.getByText("arXiv 2101.00001v2")).toBeVisible();
  await expect(original.getByText("No file of this version yet.")).toBeVisible();

  await ofRecord.getByRole("button", { name: "Open the file uploaded Jan 2, 2026" }).click();
  expect((await fetched).headers().authorization).toBe("Bearer t");
  await expect(page.getByRole("region", { name: "Page 1" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Find in this paper" })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a publication whose file routes answer 501 says files are not available yet", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/p3`, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ...paper, id: "p3", content: { topicId: "t1", publicationId: "pub3" } }),
    })
  );
  await page.route(`**${api}/publication/pub3`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ ...publication, id: "pub3" }) })
  );
  await page.route(`**${api}/publication/pub3/version`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [{ ...record, publicationId: "pub3" }] }) })
  );
  await page.route(`**${api}/publication/pub3/file`, (route) =>
    route.fulfill({ status: 501, contentType: "text/plain", body: "not implemented" })
  );
  await page.goto("/topics/t1/topic-papers/p3");

  await expect(page.getByText("Files are not available yet.")).toBeVisible();
  await expect(card(page, "Version of record")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upload a file" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Open the file/ })).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test.describe("uploading", () => {
  test.use({ signedIn: false });

  test("a PDF is uploaded, signed, as a file of a version named by stage and date", async ({
    context,
    page,
  }) => {
    // A write is signed, so signing up registers a passkey on this authenticator.
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await answerPaper(page);
    const accepted: PublicationVersion = {
      id: "v3",
      publicationId: "pub1",
      stage: Stage.AcceptedManuscript,
      identifiers: [],
      published: "2021 Jan",
    };
    const held = { versions: [record], files: [] as PublicationFileSigned[] };
    await answerFiles(page, "pub1", held);
    const named: unknown[] = [];
    await page.route(`**${api}/publication/pub1/version`, (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      named.push(route.request().postDataJSON());
      held.versions = [record, accepted];
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(accepted) });
    });
    const posted: { content: unknown; bytes: string; userSignature?: unknown }[] = [];
    await page.route(`**${api}/publication-version/v3/file`, (route) => {
      const body = route.request().postDataJSON();
      posted.push(body);
      const created: PublicationFileSigned = { id: "f2", recorded: "2026-01-05T00:00:00Z", content: body.content };
      held.files = [created];
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(created) });
    });

    await page.goto("/sign-up");
    await page.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await page.getByLabel("Email").fill("ada@example.com");
    await page.getByLabel("Country").selectOption("GB");
    await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9-battery");
    await page.getByLabel("Re-enter password").fill("Correct-horse-9-battery");
    await page.getByLabel("I confirm that I have read and understood the information.").check();
    await page.getByRole("button", { name: "Register" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // Signed up, the session refreshes across the document load below.
    await page.route(`**${api}/refresh`, (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ token: "t", expiresIn: 900, refreshToken: "" }),
      })
    );
    await page.goto("/topics/t1/topic-papers/p1");

    const form = page.getByRole("form", { name: "Upload a file" });
    await form.getByLabel("PDF").setInputFiles({ name: "sleep.pdf", mimeType: "application/pdf", buffer: pdf });
    await form.getByLabel("Version").selectOption("Another version");
    await form.getByLabel("Stage").selectOption("Accepted manuscript");
    await form.getByLabel("Published").fill("2021 Jan");
    expect((await axe(page).analyze()).violations).toEqual([]);
    await form.getByRole("button", { name: "Upload" }).click();

    await expect(
      card(page, "Accepted manuscript").getByRole("button", { name: "Open the file uploaded Jan 5, 2026" })
    ).toBeVisible();
    expect(named).toEqual([{ publicationId: "pub1", stage: "AcceptedManuscript", identifiers: [], published: "2021 Jan" }]);
    expect(posted).toHaveLength(1);
    expect(posted[0].content).toEqual({ publicationVersionId: "v3", sha256 });
    expect(Buffer.from(posted[0].bytes, "base64").equals(pdf)).toBe(true);
    expect(posted[0].userSignature).toBeTruthy();
  });
});
