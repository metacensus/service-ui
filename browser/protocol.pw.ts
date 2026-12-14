import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

const protocolId = "prtc:0192a642-817d-7a3e-a282-d7a282ebd480";
const sectionId = "psec:0192a642-817d-7a3e-a282-d7a282ebd481";
const elementId = "pelm:0192a642-817d-7a3e-a282-d7a282ebd482";

const saved = {
  recorded: "2026-01-01T00:00:00Z",
  content: {
    protocolId,
    topicId: "t1",
    sections: [
      {
        sectionId,
        title: "Participants",
        elements: [
          {
            elementId,
            type: "Number",
            name: "enrolled",
            label: "Enrolled",
            placeholder: "",
            required: true,
            options: [] as { name: string; value: string }[],
          },
        ],
      },
    ],
  },
};

const topic = {
  id: "t1",
  recorded: saved.recorded,
  content: { name: "Hearing loss", description: "" },
};

type Posted = { content: typeof saved.content; userSignature?: unknown };

const posted: Posted[] = [];

test.beforeEach(async ({ context, page }) => {
  posted.length = 0;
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
  const answer = (path: string, body: unknown) =>
    // A read may carry a query, as the dashboard's `?memberId=` does.
    page.route(new RegExp(`${api}${path}(\\?.*)?$`), (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify(body) })
    );
  await answer("/topic", { items: [topic] });
  await answer("/topic/t1/member", { items: [] });
  await answer("/topic/t1/prop", { items: [] });
  await answer("/topic/t1/my-votes", []);
  await answer("/topic/t1/vote", { items: [] });
  await answer("/topic/t1/member/u1", { id: "u1", joined: "2026-01-01T00:00:00Z" });
  await answer("/paper", []);
  await answer("/topic/t1", topic);
  // Reads the last protocol written.
  await page.route(`**${api}/topic/t1/protocol`, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(posted.length === 0 ? saved : { ...saved, content: posted.at(-1)!.content }),
    })
  );
  await page.route(`**${api}/topic/t1/protocol/${encodeURIComponent(protocolId)}`, (route) => {
    const body = route.request().postDataJSON() as Posted;
    posted.push(body);
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ recorded: "2026-01-02T00:00:00Z", content: body.content }),
    });
  });
});

async function signUpAndOpen(page: Page) {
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
  await page.goto("/topics/t1/topic-dashboard");
}

const section = (page: Page, n: number) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: `Section ${n}`, exact: true }) })
    // The innermost: the shell's own sections hold this one.
    .last();

test("a protocol is built to two sections and saved signed, keeping the ids it read", async ({
  page,
}) => {
  await signUpAndOpen(page);
  await page.getByRole("button", { name: "Edit Protocol" }).click();
  const drawer = page.getByRole("dialog");
  await expect(section(page, 1).getByLabel("Section title")).toHaveValue("Participants");

  await drawer.getByRole("button", { name: "Add section" }).click();
  await drawer.getByRole("button", { name: "Save protocol" }).click();
  await expect(drawer.getByRole("alert").filter({ hasText: "Section 2 needs a title." })).toBeVisible();

  const second = section(page, 2);
  await second.getByLabel("Section title").fill("Design");
  await second.getByRole("button", { name: "Add element" }).click();
  await second.getByLabel("Type", { exact: true }).selectOption("Radio");
  await second.getByLabel("Label", { exact: true }).fill("Study design");
  await expect(second.getByLabel("Name", { exact: true })).toHaveValue("study_design");
  await second.getByLabel("Option 1 label").fill("Randomized");
  await second.getByRole("button", { name: "Add option" }).click();
  await second.getByLabel("Option 2 label").fill("Observational");
  await second.getByRole("button", { name: "Move section up" }).click();
  await expect(section(page, 1).getByLabel("Section title")).toHaveValue("Design");
  await section(page, 2).getByRole("button", { name: "Move section up" }).click();
  await expect(section(page, 1).getByLabel("Section title")).toHaveValue("Participants");

  expect((await axe(page).include("[role=dialog]").analyze()).violations).toEqual([]);

  await drawer.getByRole("button", { name: "Save protocol" }).click();
  await expect(drawer).toBeHidden();

  expect(posted).toHaveLength(1);
  const [{ content, userSignature }] = posted;
  expect(userSignature).toBeTruthy();
  expect(content.protocolId).toBe(protocolId);
  expect(content.sections.map((s) => s.title)).toEqual(["Participants", "Design"]);
  expect(content.sections[0].sectionId).toBe(sectionId);
  expect(content.sections[0].elements[0].elementId).toBe(elementId);
  expect(content.sections[1].sectionId).toMatch(/^psec:/);
  expect(content.sections[1].elements[0]).toMatchObject({
    elementId: expect.stringMatching(/^pelm:/),
    type: "Radio",
    name: "study_design",
    options: [
      { name: "Randomized", value: "randomized" },
      { name: "Observational", value: "observational" },
    ],
  });

  await page.getByRole("button", { name: "View Protocol" }).click();
  const view = page.getByRole("dialog");
  await expect(view.getByRole("region", { name: "Design" })).toBeVisible();
  await expect(view.getByRole("group", { name: "Study design" })).toBeVisible();
  expect((await axe(page).include("[role=dialog]").analyze()).violations).toEqual([]);
});
