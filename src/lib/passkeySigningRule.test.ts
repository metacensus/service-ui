import { Client, type Interpretation, Prop_Type, type Signature, Vote_Position } from "@metacensus/library-api";
import {
  assert,
  authenticatorData,
  encodePublicKey,
  FLAG_UP,
  FLAG_UV,
  generateKeyPair,
  participantPolicy,
  TYPE_GET,
  verifyUser,
} from "@metacensus/library-api/signing";
import { QueryClient } from "@tanstack/react-query";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createProtocol, updateProtocol } from "@/features/protocol/data/protocolApi";
import { newProtocol } from "@/features/protocol/model/protocol";
import { createTopicMutation } from "@/features/topics/data/createTopic";
import { apiClient } from "./apiClient";
import type { Passkey } from "./passkey";

const { getPasskey } = vi.hoisted(() => ({
  getPasskey: vi.fn<() => Promise<Passkey | undefined>>(),
}));
vi.mock("./passkey", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./passkey")>()),
  getPasskey,
}));

const ORIGIN = "http://localhost:5173";
const get = vi.fn<CredentialsContainer["get"]>();
const fetchMock = vi.fn<typeof fetch>();
const buffer = (base64url: string) => new Uint8Array(Buffer.from(base64url, "base64url")).buffer;

let keys: CryptoKeyPair;

beforeAll(async () => {
  keys = await generateKeyPair();
});

beforeEach(async () => {
  getPasskey.mockReset().mockResolvedValue({
    credentialId: new Uint8Array([1]).buffer,
    publicKey: await encodePublicKey(keys.publicKey),
  });
  get.mockReset().mockImplementation(async (options) => {
    const assertion = await assert(
      keys.privateKey,
      options?.publicKey?.challenge as Uint8Array<ArrayBuffer>,
      await authenticatorData("localhost", FLAG_UP | FLAG_UV),
      { type: TYPE_GET, origin: ORIGIN }
    );
    return {
      response: {
        authenticatorData: buffer(assertion.authenticatorData),
        clientDataJSON: buffer(assertion.clientDataJson),
        signature: buffer(assertion.signature),
      },
    } as unknown as PublicKeyCredential;
  });
  fetchMock
    .mockReset()
    .mockImplementation(
      async () => new Response(JSON.stringify({ id: "topic:1", token: "t", expiresIn: 900, refreshToken: "", items: [] }))
    );
  vi.stubGlobal("navigator", { credentials: { get } });
  vi.stubGlobal("fetch", fetchMock);
});

/** The bodies the writes posted, each with whether its own signature verifies over its own content. */
const posted = () =>
  Promise.all(
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === "POST")
      .map(async ([, init]) => {
        const body = JSON.parse(String(init?.body));
        return { body, verifies: await verifies(body.content, body) };
      })
  );

const verifies = (content: unknown, { interpretation, userSignature }: { interpretation: Interpretation; userSignature: Signature }) =>
  verifyUser(keys.publicKey, content, interpretation, userSignature, participantPolicy(ORIGIN));

const signed = {
  // As sign-up does: with the passkey it enrols, not the stored one.
  signUp: async () =>
    apiClient.signUp(
      { content: { name: "Ada", email: "ada@example.com", country: "GB" }, password: "pw" },
      { credentialId: new Uint8Array([2]).buffer, publicKey: await encodePublicKey(keys.publicKey) }
    ),
  createTopic: () => apiClient.createTopic({ content: { name: "Sleep", description: "" } }),
  createProp: () =>
    apiClient.createProp({ topicId: "t", content: { topicId: "t", type: Prop_Type.Statement, description: "" } }),
  setVote: () =>
    apiClient.setVote({
      topicId: "t",
      propId: "p",
      content: { topicId: "t", propId: "p", userId: "u", position: Vote_Position.For, explanation: "", citations: [] },
    }),
  createPaper: () => apiClient.createPaper({ topicId: "t", content: { topicId: "t", publicationId: "pub" } }),
  createPublicationFile: () =>
    apiClient.createPublicationFile({
      publicationVersionId: "v",
      content: { publicationVersionId: "v", sha256: "00" },
      bytes: new Uint8Array([1, 2, 3]),
    }),
  // Signed beside the Client until metacensus/service-ui-app#67 moves them onto it.
  createProtocol: () => createProtocol({ topicId: "t", content: newProtocol("t") }),
  updateProtocol: () => updateProtocol({ topicId: "t", protocolId: "p", content: newProtocol("t") }),
};

const unsigned = {
  token: () => apiClient.token,
  login: () => apiClient.login({ email: "ada@example.com", password: "pw" }),
  refresh: () => apiClient.refresh(),
  logout: () => apiClient.logout(),
};

const reads = {
  healthcheck: () => apiClient.healthcheck({}),
  listPapers: () => apiClient.listPapers({ topicId: "t" }),
  listPapersSigned: () => apiClient.listPapersSigned({ topicId: "t" }),
  getPaper: () => apiClient.getPaper({ topicId: "t", paperId: "p" }),
  getPaperSigned: () => apiClient.getPaperSigned({ topicId: "t", paperId: "p" }),
  listProps: () => apiClient.listProps({ topicId: "t" }),
  listPropsSigned: () => apiClient.listPropsSigned({ topicId: "t" }),
  getProp: () => apiClient.getProp({ topicId: "t", propId: "p" }),
  getPropSigned: () => apiClient.getPropSigned({ topicId: "t", propId: "p" }),
  listVotes: () => apiClient.listVotes({ topicId: "t", propId: "p" }),
  listVotesSigned: () => apiClient.listVotesSigned({ topicId: "t", propId: "p" }),
  listTopicVotes: () => apiClient.listTopicVotes({ topicId: "t" }),
  listTopicVotesSigned: () => apiClient.listTopicVotesSigned({ topicId: "t" }),
  listPublicationFiles: () => apiClient.listPublicationFiles({ publicationId: "pub" }),
  listPublicationFilesSigned: () => apiClient.listPublicationFilesSigned({ publicationId: "pub" }),
  getPublicationFile: () => apiClient.getPublicationFile({ publicationId: "pub", publicationFileId: "f" }),
  listTopics: () => apiClient.listTopics({}),
  listTopicsSigned: () => apiClient.listTopicsSigned({}),
  getTopic: () => apiClient.getTopic({ topicId: "t" }),
  getTopicSigned: () => apiClient.getTopicSigned({ topicId: "t" }),
  listMembers: () => apiClient.listMembers({ topicId: "t" }),
  getMember: () => apiClient.getMember({ topicId: "t", userId: "u" }),
  listUsers: () => apiClient.listUsers({}),
  listUsersSigned: () => apiClient.listUsersSigned({}),
  getUser: () => apiClient.getUser({ userId: "u" }),
  getUserSigned: () => apiClient.getUserSigned({ userId: "u" }),
  getSelf: () => apiClient.getSelf({}),
  getSelfSigned: () => apiClient.getSelfSigned({}),
};

const clientWrites = Object.keys(signed).filter((name) => name in Client.prototype);

describe("the signing rule: one assertion per verified write, nothing batched", () => {
  it("names every Client method a read, an unsigned session call, or a signed write", () => {
    const methods = Object.getOwnPropertyNames(Client.prototype).filter((name) => name !== "constructor");

    expect(methods.sort()).toEqual([...clientWrites, ...Object.keys(unsigned), ...Object.keys(reads)].sort());
  });

  it.each(Object.entries(signed))("%s asks for one assertion, over its own record", async (_, write) => {
    await write();

    expect(get).toHaveBeenCalledOnce();
    const bodies = await posted();
    expect(bodies).toHaveLength(1);
    const [{ body, verifies }] = bodies;
    expect(body.userSignature.assertion).toBeDefined();
    expect(verifies).toBe(true);
  });

  it.each(Object.entries({ ...unsigned, ...reads }))("%s asks for none", async (_, call) => {
    await call();

    expect(get).not.toHaveBeenCalled();
  });

  it("create topic signs its two records with two assertions, each over its own record", async () => {
    const { mutationFn } = createTopicMutation(new QueryClient(), () => {}, () => {});

    await mutationFn!({ name: "Sleep", description: "How sleep shapes memory.", question: "Does sleep help?" }, {} as never);

    expect(get).toHaveBeenCalledTimes(2);
    const bodies = await posted();
    expect(bodies).toHaveLength(2);
    const [topic, question] = bodies;
    expect([topic.verifies, question.verifies]).toEqual([true, true]);
    expect(topic.body.userSignature.assertion).not.toEqual(question.body.userSignature.assertion);
    expect(await verifies(question.body.content, topic.body)).toBe(false);
    expect(await verifies(topic.body.content, question.body)).toBe(false);
  });
});
