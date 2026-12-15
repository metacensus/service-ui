import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { apiPrefix } from "@metacensus/library-api";

async function createAccountAndLogIn(page, origin) {
  const email = `topic-${randomUUID()}@example.test`;
  const password = "Correct-horse-9-battery";
  await page.goto(new URL("/sign-up", origin).href);
  await page.getByLabel("Name").fill("Browser Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Country").selectOption("US");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Re-enter password").fill(password);
  await page.getByRole("button", { name: "Register", exact: true }).click();
  try {
    await page.waitForURL("**/dashboard");
  } catch (error) {
    const notices = await page.locator('[role="alert"], [role="status"]').allTextContents();
    throw new Error("Sign-up failed. " + notices.join(" "), { cause: error });
  }
  await page.getByRole("button", { name: "Browser Tester" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.waitForURL("**/log-in");
  // Reload so the login starts from a page that holds no session state from the first sign-up.
  await page.reload();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const selfURL = new URL(`${apiPrefix}/self`, origin);
  const [selfResponse] = await Promise.all([
    page.waitForResponse(response => response.url() === selfURL.href && response.status() === 200),
    page.getByRole("button", { name: "Log in", exact: true }).click(),
  ]);
  await page.waitForURL("**/dashboard");
  const self = await selfResponse.json();
  assert.equal(self.content.email, email);
  assert.ok(self.id, "the logged-in user must have an ID");
  return self.id;
}

function parseRefreshPayload(text) {
  try {
    return JSON.parse(text);
  } catch {
    // Parser diagnostics can include fragments of a credential-bearing payload.
    throw new Error("Invalid JSON in the refresh exchange");
  }
}

async function checkReload(page, origin, userBeforeReload) {
  async function waitForRequest(method, path) {
    const url = new URL(path, origin).href;
    try {
      return await page.waitForRequest(req => req.method() === method && req.url() === url);
    } catch (error) {
      throw new Error(`Reload did not send ${method} ${path}`, { cause: error });
    }
  }
  const [refresh, self] = await Promise.all([
    waitForRequest("POST", `${apiPrefix}/refresh`),
    waitForRequest("GET", `${apiPrefix}/self`),
    page.reload(),
  ]);
  const cookieSent = /(?:^|;\s*)mc_refresh=[^;\s]+/.test(await refresh.headerValue("cookie") ?? "");
  assert.ok(cookieSent, "reload must send mc_refresh on the refresh request");
  const body = parseRefreshPayload(refresh.postData() || "{}");
  assert.ok(!body?.refreshToken && !body?.refresh_token, "refresh must use the cookie as its credential");
  const refreshed = await refresh.response();
  assert.equal(refreshed?.status(), 200, "the real API must accept the refresh");
  const session = parseRefreshPayload(await refreshed.text());
  assert.ok(session.token && await self.headerValue("authorization") === `Bearer ${session.token}`,
    "the post-reload identity request must use the refreshed access token");
  const identified = await self.response();
  assert.equal(identified?.status(), 200, "the real API must identify the restored session");
  const userAfterReload = (await identified.json()).id;
  assert.equal(userAfterReload, userBeforeReload);
  await page.getByRole("button", { name: "Browser Tester", exact: true }).waitFor();
  assert.equal(page.url(), new URL("/dashboard", origin).href);
  console.log("Reload sent mc_refresh and restored the signed-in user.");
}

export async function checkWrites(browser, origin, api) {
  const page = await browser.newPage();
  page.setDefaultTimeout(30_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
    },
  });
  const userId = await createAccountAndLogIn(page, origin);
  await checkReload(page, origin, userId);
  await page.getByRole("link", { name: "Topics", exact: true }).first().click();
  await page.getByRole("button", { name: "Create topic", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const name = `Browser topic ${randomUUID()}`;
  const description = "Topic signed in Chromium and read back from Postgres.";
  const question = "Does the evidence support this topic?";
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByLabel("Description", { exact: true }).fill(description);
  await dialog.getByLabel("Question", { exact: true }).fill(question);

  async function credential() {
    const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
    assert.equal(credentials.length, 1, "sign-up must register one credential");
    return credentials[0];
  }

  const posted = (url) => (response) => response.url() === url && response.request().method() === "POST";
  // WebAuthn puts the four-byte signature counter after the RP ID hash and flags.
  const signedCount = (record) =>
    Buffer.from(record.userSignature.assertion.authenticatorData, "base64url").readUInt32BE(33);

  /** Checks one signed POST's response against the API's read of the record it wrote. */
  async function readBack({ created, path, content }) {
    const voteList = path.endsWith("/vote");
    assert.equal(created.status(), 200, `POST ${path} failed`);
    const record = await created.json();
    if (!voteList) assert.ok(record.id, "creation must return the minted ID");
    const authorization = await created.request().headerValue("authorization");
    assert.ok(authorization, "creation must use the logged-in session");

    const readPath = voteList ? path : path + "/" + encodeURIComponent(record.id);
    const readURL = new URL(readPath, api);
    const read = await page.request.get(readURL.href, { headers: { authorization }, maxRedirects: 0 });
    assert.equal(read.status(), 200, `GET ${readURL.pathname} failed`);
    const body = await read.json();
    if (voteList) assert.equal(body.items.length, 1, "the fresh proposal must have exactly one vote");
    const stored = voteList ? body.items[0] : body;
    assert.deepEqual(stored, record, "the API read must return the record just written");
    assert.deepEqual(stored.userSignature.assertion, created.request().postDataJSON().userSignature.assertion);
    assert.partialDeepStrictEqual(stored.content, content);
    return stored;
  }

  /** The POST is held until the dialog's notice names the record its prompt signed. */
  async function submitSignedRecord({ path, notice, button, content }) {
    const url = new URL(path, origin).href;
    await page.route(url, async (route) => {
      if (route.request().method() === "POST") await dialog.getByText(notice, { exact: true }).waitFor();
      await route.continue();
    });
    const before = await credential();
    const [created] = await Promise.all([
      page.waitForResponse(posted(url)),
      dialog.getByRole("button", { name: button, exact: true }).click(),
    ]);
    await page.unroute(url);
    const stored = await readBack({ created, path, content });
    await dialog.waitFor({ state: "hidden" });
    const after = await credential();
    assert.equal(after.credentialId, before.credentialId);
    assert.equal(after.signCount - before.signCount, 1, "one submit must produce exactly one passkey assertion");
    assert.equal(signedCount(stored), after.signCount, "stored signature must match the submitted assertion counter");
    console.log(`POST ${path} signed once (${before.signCount} → ${after.signCount}) and verified by GET`);
    return stored;
  }

  // One submit signs the topic, then proposes its question. Each POST is held
  // until the dialog's notice names the record its prompt signed.
  const topicPath = `${apiPrefix}/topic`;
  const before = await credential();
  const topicURL = new URL(topicPath, origin).href;
  const isQuestion = (url) => url.href.startsWith(`${topicURL}/`) && url.href.endsWith("/prop");
  for (const [matches, notice] of [[(url) => url.href === topicURL, "Signing the topic."], [isQuestion, "Signing its question."]]) {
    await page.route(matches, async (route) => {
      if (route.request().method() === "POST") await dialog.getByText(notice, { exact: true }).waitFor();
      await route.continue();
    });
  }
  const [createdTopic, createdQuestion] = await Promise.all([
    page.waitForResponse(posted(topicURL)),
    page.waitForResponse((response) =>
      response.request().method() === "POST" && response.url().startsWith(`${topicURL}/`) && response.url().endsWith("/prop")),
    dialog.getByRole("button", { name: "Create topic", exact: true }).click(),
  ]);
  const topic = await readBack({ created: createdTopic, path: topicPath, content: { name, description } });
  const questionPath = `${topicPath}/${encodeURIComponent(topic.id)}/prop`;
  assert.equal(new URL(createdQuestion.url()).pathname, questionPath, "the question must be proposed on the new topic");
  const topicQuestion = await readBack({
    created: createdQuestion, path: questionPath, content: { topicId: topic.id, type: "TopicQuestion", description: question },
  });
  await dialog.waitFor({ state: "hidden" });
  const after = await credential();
  assert.equal(after.credentialId, before.credentialId);
  assert.equal(after.signCount - before.signCount, 2, "creating a topic must produce exactly two passkey assertions");
  assert.equal(signedCount(topic), before.signCount + 1, "the topic's signature must be the first assertion");
  assert.equal(signedCount(topicQuestion), after.signCount, "the question's signature must be the second assertion");
  await page.unrouteAll();
  console.log(`POST ${topicPath} and its question signed twice (${before.signCount} → ${after.signCount}) and verified by GET`);

  const topicID = encodeURIComponent(topic.id);
  await page.goto(new URL(`/topics/${topicID}/topic-consensus-statements`, origin).href);
  await page.getByRole("button", { name: "Propose a statement", exact: true }).click();
  const statement = "Review the evidence for this topic.";
  await dialog.getByLabel("Statement", { exact: true }).fill(statement);
  const proposal = await submitSignedRecord({
    path: `${topicPath}/${topicID}/prop`, notice: "Signing the statement.",
    button: "Propose", content: { topicId: topic.id, type: "Statement", description: statement },
  });

  // The topic is new, so its one statement holds the page's one Vote button.
  await page.getByRole("button", { name: "Vote", exact: true }).click();
  await dialog.getByRole("radio", { name: /^For\b/ }).check();
  const explanation = "I support this statement.";
  await dialog.getByLabel("Explanation", { exact: true }).fill(explanation);
  // A Windows double-click can select the trailing space. Drag just inside the word's edges.
  const cited = "evidence";
  const start = statement.indexOf(cited);
  const end = start + cited.length;
  await page.evaluate(() => document.fonts.ready);
  const { left, right, y } = await dialog.getByText(statement, { exact: true }).evaluate((node, { start, end }) => {
    const range = document.createRange();
    range.setStart(node.firstChild, start);
    range.setEnd(node.firstChild, end);
    const { left, right, top, height } = range.getBoundingClientRect();
    return { left, right, y: top + height / 2 };
  }, { start, end });
  await page.mouse.move(left + 1, y);
  await page.mouse.down();
  await page.mouse.move(right - 1, y, { steps: 5 });
  await page.mouse.up();
  await dialog.getByText(`Citing “${cited}”`, { exact: true }).waitFor();
  await submitSignedRecord({
    path: `${topicPath}/${topicID}/prop/${encodeURIComponent(proposal.id)}/vote`,
    notice: "Signing the vote.",
    button: "Cast vote",
    content: {
      topicId: topic.id, propId: proposal.id, userId, position: "For", explanation,
      citations: [{ start, end }],
    },
  });
}
