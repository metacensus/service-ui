import { ApiError, apiPrefix } from "@metacensus/library-api";

import { apiClient } from "@/lib/apiClient";
import { passkeySigner } from "@/lib/passkeySigner";
import type { Protocol } from "../model/protocol";

// Every protocol read and write, under the names and request shapes the
// generated Client gives C2–C4 of metacensus/library-api#209. Until that Client
// serves them, the bodies are written here as it would write them;
// metacensus/service-ui-app#67 replaces each body with its `apiClient` call.

/** The kinds of the ids a protocol's content names. */
export const ID_KINDS = {
  protocol: "prtc",
  section: "psec",
  element: "pelm",
} as const;
export type IdKind = (typeof ID_KINDS)[keyof typeof ID_KINDS];

/** A fresh `<kind>:<UUIDv7>` id, which sorts by when it was minted. */
export function newId(kind: IdKind): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let ms = Date.now();
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${kind}:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A protocol as the Client returns it: its content, and when it was recorded. */
export type ProtocolRecord = { recorded?: string } & Protocol;

type ProtocolSigned = { recorded?: string; content?: Protocol };

const param = (v: string) => encodeURIComponent(v);

async function request<T>(method: string, path: string, body?: string): Promise<T> {
  await apiClient.resume();
  const url = apiPrefix + path;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (apiClient.token !== undefined)
    headers["Authorization"] = `Bearer ${apiClient.token}`;
  const res = await fetch(url, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status < 200 || res.status >= 300)
    throw new ApiError(method, url, res.status, await res.text());
  const text = await res.text();
  return (text === "" ? {} : JSON.parse(text)) as T;
}

const flatten = (r: ProtocolSigned): ProtocolRecord => ({
  recorded: r.recorded,
  ...(r.content as Protocol),
});

const signed = async (content: Protocol) => {
  const { interpretation, signature } = await passkeySigner(
    content,
    "metacensus.v1.Protocol"
  );
  return JSON.stringify({ content, interpretation, userSignature: signature });
};

/** C2. A topic with no protocol is an `ApiError` of status 404. */
export const getProtocol = (req: { topicId: string }) =>
  request<ProtocolSigned>("GET", `/topic/${param(req.topicId)}/protocol`).then(
    flatten
  );

/** C3. A topic that already has one is a 409. */
export const createProtocol = async (req: {
  topicId: string;
  content: Protocol;
}) =>
  flatten(
    await request<ProtocolSigned>(
      "POST",
      `/topic/${param(req.topicId)}/protocol`,
      await signed(req.content)
    )
  );

/** C4. A `protocolId` that is not the topic's protocol is a 404. */
export const updateProtocol = async (req: {
  topicId: string;
  protocolId: string;
  content: Protocol;
}) =>
  flatten(
    await request<ProtocolSigned>(
      "POST",
      `/topic/${param(req.topicId)}/protocol/${param(req.protocolId)}`,
      await signed(req.content)
    )
  );
