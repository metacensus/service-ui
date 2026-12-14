import { ApiError, apiPrefix } from "@metacensus/library-api";

import { apiClient } from "@/lib/apiClient";
import { passkeySigner } from "@/lib/passkeySigner";
import type { Protocol } from "../model/protocol";

// Every protocol read and write, under the names and request shapes the
// generated Client gives C2–C4 of metacensus/library-api#209. Until that Client
// serves them, the bodies are written here as it would write them;
// metacensus/service-ui-app#67 replaces each body with its `apiClient` call.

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
