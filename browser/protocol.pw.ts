import {
  apiPrefix as api,
  ProtocolElement_Type,
  type Protocol,
  type ProtocolCreateRequest,
} from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

const protocolId = "prtc:0192a642-817d-7a3e-a282-d7a282ebd480";
const sectionId = "psec:0192a642-817d-7a3e-a282-d7a282ebd481";
const elementId = "pelm:0192a642-817d-7a3e-a282-d7a282ebd482";

const saved: Protocol = {
  id: protocolId,
  recorded: "2026-01-01T00:00:00Z",
  topicId: "t1",
  sections: [
    {
      sectionId,
      title: "Participants",
      elements: [
        {
          elementId,
          type: ProtocolElement_Type.Number,
          name: "enrolled",
          label: "Enrolled",
          placeholder: "",
          required: true,
          options: [],
        },
      ],
    },
  ],
};

const topic = {
  id: "t1",
  recorded: saved.recorded,
  content: { name: "Hearing loss", description: "" },
};

type Posted = { url: string; body: ProtocolCreateRequest & { protocolId?: string } };

/** What the server holds and every save posted to it. */
const server: { protocol: Protocol | null; saveStatus: number; posted: Posted[] } = {
  protocol: saved,
  saveStatus: 200,
  posted: [],
};

let minted = 0;
/** As the server answers a save: each empty id minted, every other kept. */
const mint = (body: Posted["body"]): Protocol => ({
  id: body.protocolId ?? "prtc:minted",
  recorded: "2026-01-02T00:00:00Z",
  topicId: body.topicId,
  sections: body.sections.map((section) => ({
    ...section,
    sectionId: section.sectionId || `psec:minted-${++minted}`,
    elements: section.elements.map((element) => ({
      ...element,
      elementId: element.elementId || `pelm:minted-${++minted}`,
    })),
  })),
});

test.beforeEach(async ({ context, page }) => {
  Object.assign(server, { protocol: saved, saveStatus: 200, posted: [] });
  // Signing up registers a passkey on this authenticator.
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
  // The protocol's author is a member: only members create or edit it.
  await answer("/topic/t1/member", { items: [{ id: "u1" }] });
  await answer("/user/u1", { id: "u1", name: "Ada Lovelace" });
  await answer("/topic/t1/prop", { items: [] });
  await answer("/topic/t1/vote", { items: [] });
  await answer("/topic/t1/member/u1", { id: "u1", joined: "2026-01-01T00:00:00Z" });
  await answer("/topic/t1/paper", { items: [] });
  await answer("/topic/t1", topic);
  // C2 reads what the server holds; C3 and C4 replace it with the answer.
  await page.route(new RegExp(`${api}/topic/t1/protocol(/[^/]+)?$`), (route) => {
    const request = route.request();
    if (request.method() === "GET")
      return server.protocol
        ? route.fulfill({ contentType: "application/json", body: JSON.stringify(server.protocol) })
        : route.fulfill({ status: 404, body: "" });
    const body = request.postDataJSON() as Posted["body"];
    server.posted.push({ url: request.url(), body });
    if (server.saveStatus !== 200) return route.fulfill({
        status: server.saveStatus,
        contentType: "application/json",
        body: JSON.stringify({ error: "", code: "unavailable" }),
      });
    server.protocol = mint(body);
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(server.protocol) });
  });
});

async function signUpAndOpen(page: Page) {
  await page.goto("/sign-up");
  await page.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9-battery");
  await page.getByLabel("Re-enter password").fill("Correct-horse-9-battery");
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
    .filter({ has: page.getByRole("heading", { name: new RegExp(`^Section ${n} · `) }) })
    // The innermost: the shell's own sections hold this one.
    .last();

test("a protocol is built to two sections and saved unsigned, keeping the ids it read", async ({
  page,
}) => {
  await signUpAndOpen(page);
  await page.getByRole("button", { name: "Edit Protocol" }).click();
  const drawer = page.getByRole("dialog");
  await expect(section(page, 1).getByLabel("Section title")).toHaveValue("Participants");
  await expect(page.getByRole("heading", { name: "Section 1 · Participants", exact: true })).toBeVisible();

  await drawer.getByRole("button", { name: "Add section" }).click();
  await expect(page.getByRole("heading", { name: "Section 2 · Untitled", exact: true })).toBeVisible();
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

  expect(server.posted).toHaveLength(1);
  const [{ url, body }] = server.posted;
  expect(url).toMatch(new RegExp(`/topic/t1/protocol/${encodeURIComponent(protocolId)}$`));
  expect(Object.keys(body).sort()).toEqual(["protocolId", "sections", "topicId"]);
  expect(body.sections.map((s) => s.title)).toEqual(["Participants", "Design"]);
  expect(body.sections[0].sectionId).toBe(sectionId);
  expect(body.sections[0].elements[0].elementId).toBe(elementId);
  expect(body.sections[1].sectionId).toBe("");
  expect(body.sections[1].elements[0]).toMatchObject({
    elementId: "",
    type: "Radio",
    name: "study_design",
    options: [
      { value: "randomized", label: "Randomized" },
      { value: "observational", label: "Observational" },
    ],
  });

  await page.getByRole("button", { name: "View Protocol" }).click();
  const view = page.getByRole("dialog");
  await expect(view.getByRole("region", { name: "Design" })).toBeVisible();
  await expect(view.getByRole("group", { name: "Study design" })).toBeVisible();
  expect((await axe(page).include("[role=dialog]").analyze()).violations).toEqual([]);
});

test.describe("on a topic with no protocol", () => {
  // Its read answers 404, which the browser logs.
  test.use({ tolerated: [`${api}/topic/t1/protocol`] });

  test("a new protocol is created with no ids, and its next save names the ids the server minted", async ({
    page,
  }) => {
    server.protocol = null;
    await signUpAndOpen(page);
    await page.getByRole("button", { name: "Create Protocol" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: "Continue" }).click();
    const first = section(page, 1);
    await first.getByLabel("Section title").fill("Participants");
    await first.getByRole("button", { name: "Add element" }).click();
    await first.getByLabel("Label", { exact: true }).fill("Enrolled");
    await drawer.getByRole("button", { name: "Create protocol" }).click();
    await expect(drawer).toBeHidden();

    const [created] = server.posted;
    expect(created.url).toMatch(/\/topic\/t1\/protocol$/);
    expect(Object.keys(created.body).sort()).toEqual(["sections", "topicId"]);
    expect(created.body.sections[0].sectionId).toBe("");
    expect(created.body.sections[0].elements[0].elementId).toBe("");

    const minted = server.protocol!;
    await page.getByRole("button", { name: "Edit Protocol" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save protocol" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    const [, edited] = server.posted;
    expect(edited.url).toMatch(new RegExp(`/protocol/${encodeURIComponent(minted.id)}$`));
    expect(edited.body.sections[0].sectionId).toBe(minted.sections[0].sectionId);
    expect(edited.body.sections[0].elements[0].elementId).toBe(
      minted.sections[0].elements[0].elementId
    );
  });
});

test.describe("before the API serves protocols", () => {
  // Its save answers 503, which the browser logs.
  test.use({ tolerated: [`${api}/topic/t1/protocol/${encodeURIComponent(protocolId)}`] });

  test("a save says it is not available yet", async ({ page }) => {
    server.saveStatus = 503;
    await signUpAndOpen(page);
    await page.getByRole("button", { name: "Edit Protocol" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: "Save protocol" }).click();
    await expect(drawer.getByText("Not saved. Saving protocols is not available yet.")).toBeVisible();
  });
});
