import {
  apiPrefix as api,
  Identifier_Scheme,
  PublicationVersion_Stage as Stage,
  type PaperSigned,
  Prop_Type,
  type PropSigned,
  type Publication,
  type PublicationFileSigned,
  type PublicationVersion,
  type VoteSigned,
} from "@metacensus/library-api";
import type { BrowserContext, Page } from "@playwright/test";
import { axe, expect, test } from "./app";

test.use({ tolerated: [`${api}/publication-version/v1/file`, `${api}/topic/t1/prop`] });

const publication: Publication = {
  id: "pub1",
  recorded: "2026-01-01T00:00:00Z",
  identifiers: [{ scheme: Identifier_Scheme.Pmid, value: "12345" }],
  title: "Sleep and memory",
  journal: "Journal of Sleep",
  published: "2021 Mar 4",
  abstract: "Sleep helps memory.",
  authors: [],
};

const version: PublicationVersion = {
  id: "v1",
  publicationId: "pub1",
  stage: Stage.VersionOfRecord,
  identifiers: [],
  published: "2021 Mar 4",
};

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });

const json = (body: unknown) => ({ contentType: "application/json", body: JSON.stringify(body) });

/** The signed-in user, u1, a member of t1: only a member adds and screens papers. */
async function asMember(page: Page) {
  await page.route(`**${api}/topic/t1/member`, (route) => route.fulfill(json({ items: [{ id: "u1" }] })));
  await page.route(`**${api}/user/u1`, (route) =>
    route.fulfill(json({ id: "u1", recorded: "2026-01-01T00:00:00Z", content: { name: "Test User", email: "test@example.com", country: "US" } }))
  );
}

/** The papers page's reads and Add paper's lookup, answered; each write is logged in `writes`. */
async function answerPapers(page: Page, fileStatus: () => number) {
  const writes: string[] = [];
  await asMember(page);
  // The list's Screening column reads the topic's screening props and votes.
  await page.route(`**${api}/topic/t1/prop?*`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/vote*`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) => {
    if (route.request().method() !== "POST") return route.fulfill(json({ items: [] }));
    writes.push("paper");
    const paper: PaperSigned = {
      id: "p1",
      recorded: "2026-01-02T00:00:00Z",
      content: route.request().postDataJSON().content,
    };
    return route.fulfill(json(paper));
  });
  await page.route(`**${api}/publication`, (route) => route.fulfill(json(publication)));
  await page.route(`**${api}/publication/pub1/version`, (route) => {
    writes.push("version");
    return route.fulfill(json(version));
  });
  await page.route(`**${api}/publication-version/v1/file`, (route) => {
    writes.push("file");
    const status = fileStatus();
    if (status !== 200) return route.fulfill({ status, contentType: "text/plain", body: "failed" });
    const file: PublicationFileSigned = {
      id: "f1",
      recorded: "2026-01-02T00:00:00Z",
      content: route.request().postDataJSON().content,
    };
    return route.fulfill(json(file));
  });
  return writes;
}

const lookUp = async (page: Page) => {
  await page.goto("/topics/t1/topic-papers");
  await page.getByRole("button", { name: "Add paper" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("DOI or PMID").fill("12345");
  await dialog.getByRole("button", { name: "Look up" }).click();
  await expect(dialog.getByText("Sleep helps memory.")).toBeVisible();
  return dialog;
};

/** A write is signed, so signing up registers a passkey on this authenticator. */
async function registerPasskey(context: BrowserContext, page: Page) {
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
}

async function signUp(page: Page) {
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
    route.fulfill(json({ token: "t", expiresIn: 900, refreshToken: "" }))
  );
}

test.describe("signed in", () => {
  test.use({ signedIn: true });

  test("two dropped PDFs are refused before anything is signed", async ({ page }) => {
    const writes = await answerPapers(page, () => 200);
    const dialog = await lookUp(page);

    const dropped = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      for (const name of ["a.pdf", "b.pdf"])
        transfer.items.add(new File(["%PDF-1.4"], name, { type: "application/pdf" }));
      return transfer;
    });
    await dialog.getByLabel("PDF").dispatchEvent("drop", { dataTransfer: dropped });

    await expect(dialog.getByText("One file is accepted. Choose a single PDF.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Add to topic" })).toBeDisabled();
    expect(writes).toEqual([]);
    expect((await axe(page).analyze()).violations).toEqual([]);
  });
});

test("a paper is added, then its PDF uploaded, and a failed upload is offered again", async ({
  context,
  page,
}) => {
  await registerPasskey(context, page);
  let fileStatus = 500;
  const writes = await answerPapers(page, () => fileStatus);
  const multipart: string[] = [];
  page.on("request", (request) => {
    if (/multipart/i.test(request.headers()["content-type"] ?? "") || /presign/i.test(request.url()))
      multipart.push(request.url());
  });

  await signUp(page);

  const dialog = await lookUp(page);
  await dialog.getByLabel("PDF").setInputFiles(pdf("sleep.pdf"));
  await expect(dialog.getByLabel("Version")).toHaveValue(Stage.VersionOfRecord);
  await dialog.getByRole("button", { name: "Add to topic" }).click();

  await expect(dialog.getByText("The paper was added; its PDF was not.", { exact: false })).toBeVisible();
  expect(writes).toEqual(["paper", "version", "file"]);

  fileStatus = 200;
  await dialog.getByRole("button", { name: "Upload the PDF" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes).toEqual(["paper", "version", "file", "version", "file"]);
  expect(multipart).toEqual([]);
});

test("a member votes on a paper's screening, and its counts refresh", async ({ context, page }) => {
  await registerPasskey(context, page);
  await asMember(page);
  const paper: PaperSigned = {
    id: "p1",
    recorded: "2026-01-02T00:00:00Z",
    content: { topicId: "t1", publicationId: "pub1" },
    publication,
  };
  const screen: PropSigned = {
    id: "s1",
    recorded: "2026-01-03T00:00:00Z",
    authorId: "u2",
    content: {
      topicId: "t1",
      type: Prop_Type.PaperScreen,
      description: "It fits the topic's criteria.",
      subject: { paperId: "p1" },
    },
  };
  // The server stores a subject unchecked, so a prop about another paper may come back.
  const stray: PropSigned = {
    ...screen,
    id: "s2",
    content: { ...screen.content!, description: "About another paper.", subject: { paperId: "p9" } },
  };
  const votes: VoteSigned[] = [];
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [paper] })));
  await page.route(`**${api}/topic/t1/prop?*`, (route) =>
    route.fulfill(json({ items: new URL(route.request().url()).searchParams.has("paperId") ? [screen, stray] : [screen] }))
  );
  await page.route(`**${api}/topic/t1/vote*`, (route) => route.fulfill(json({ items: votes })));
  await page.route(`**${api}/topic/t1/prop/s1/vote`, (route) => {
    const body = route.request().postDataJSON();
    const vote: VoteSigned = { recorded: "2026-01-04T00:00:00Z", content: body.content };
    votes.push(vote);
    return route.fulfill(json(vote));
  });

  await signUp(page);
  await page.goto("/topics/t1/topic-papers");
  await page.getByRole("button", { name: "Screen Sleep and memory" }).click();
  const drawer = page.getByRole("dialog", { name: "Screen Sleep and memory" });
  await expect(drawer.getByText("It fits the topic's criteria.")).toBeVisible();
  await expect(drawer.getByText("About another paper.")).toHaveCount(0);
  await expect(drawer.getByText(/· no votes$/)).toBeVisible();

  await drawer.getByRole("button", { name: "Vote", exact: true }).click();
  const vote = page.getByRole("dialog", { name: "Vote on the screening" });
  await vote.getByRole("radio", { name: /^For\b/ }).check();
  await vote.getByRole("button", { name: "Cast vote" }).click();

  await expect(vote).toHaveCount(0);
  await expect(drawer.getByText(/· 1 for · Your vote: For$/)).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Change your vote" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Propose", exact: true })).toHaveCount(0);
  expect(votes).toHaveLength(1);
  expect(votes[0].content).toMatchObject({ propId: "s1", position: "For" });

  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /Sleep and memory/ })).toContainText("Title and abstract proposed · 1 for");
});

test("a screening the server refuses with a 422 says the paper isn't the topic's", async ({ context, page }) => {
  await registerPasskey(context, page);
  await asMember(page);
  const paper: PaperSigned = {
    id: "p1",
    recorded: "2026-01-02T00:00:00Z",
    content: { topicId: "t1", publicationId: "pub1" },
    publication,
  };
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [paper] })));
  await page.route(`**${api}/topic/t1/prop?*`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/vote*`, (route) => route.fulfill(json({ items: [] })));
  const proposed: unknown[] = [];
  await page.route(`**${api}/topic/t1/prop`, (route) => {
    proposed.push(route.request().postDataJSON().content);
    return route.fulfill({ status: 422, contentType: "text/plain", body: "subject is not a paper of the topic" });
  });

  await signUp(page);
  await page.goto("/topics/t1/topic-papers");
  await page.getByRole("button", { name: "Screen Sleep and memory" }).click();
  const drawer = page.getByRole("dialog", { name: "Screen Sleep and memory" });
  await drawer.getByRole("button", { name: "Propose" }).click();

  await expect(drawer.getByText("This paper isn't part of this topic.")).toBeVisible();
  expect(proposed).toMatchObject([{ type: Prop_Type.PaperScreen, subject: { paperId: "p1" } }]);
});

test("a proposed screening folds the form behind Propose another screening", async ({ context, page }) => {
  await registerPasskey(context, page);
  await asMember(page);
  const paper: PaperSigned = {
    id: "p1",
    recorded: "2026-01-02T00:00:00Z",
    content: { topicId: "t1", publicationId: "pub1" },
    publication,
  };
  const props: PropSigned[] = [];
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [paper] })));
  await page.route(`**${api}/topic/t1/prop?*`, (route) => route.fulfill(json({ items: props })));
  await page.route(`**${api}/topic/t1/vote*`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/prop`, (route) => {
    const prop: PropSigned = { id: "s1", recorded: "2026-01-03T00:00:00Z", authorId: "u1", content: route.request().postDataJSON().content };
    props.push(prop);
    return route.fulfill(json(prop));
  });

  await signUp(page);
  await page.goto("/topics/t1/topic-papers");
  await page.getByRole("button", { name: "Screen Sleep and memory" }).click();
  const drawer = page.getByRole("dialog", { name: "Screen Sleep and memory" });
  await drawer.getByRole("button", { name: "Propose", exact: true }).click();

  await expect(drawer.getByRole("button", { name: "Propose another screening" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Propose", exact: true })).toHaveCount(0);
});
