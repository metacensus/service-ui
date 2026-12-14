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
import { axe, expect, test } from "./app";

test.use({ tolerated: [`${api}/publication-version/v1/file`] });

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

/** The papers page's reads and Add paper's lookup, answered; each write is logged in `writes`. */
async function answerPapers(page: Page, fileStatus: () => number) {
  const writes: string[] = [];
  // The list's stage reads the topic's screening props.
  await page.route(`**${api}/topic/t1/prop?*`, (route) => route.fulfill(json({ items: [] })));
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
  let fileStatus = 500;
  const writes = await answerPapers(page, () => fileStatus);
  const multipart: string[] = [];
  page.on("request", (request) => {
    if (/multipart/i.test(request.headers()["content-type"] ?? "") || /presign/i.test(request.url()))
      multipart.push(request.url());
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
    route.fulfill(json({ token: "t", expiresIn: 900, refreshToken: "" }))
  );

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
