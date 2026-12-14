import {
  ApiError,
  apiPrefix,
  Client,
  type LoginRequest,
  type LogoutRequest,
  type LogoutResponse,
  type RefreshRequest,
  type Session,
} from "@metacensus/library-api";

import type { Passkey } from "@/lib/passkey";
import { passkeySigner, signWith } from "@/lib/passkeySigner";
import { LOGIN_PATH } from "@/lib/session";

/** A 401 from these is the caller's: a wrong password, or no session left. */
const exempt = new Set(
  ["/login", "/signup", "/refresh"].map((path) => apiPrefix + path)
);

export const is4xx = (error: unknown): boolean =>
  error instanceof ApiError && error.status >= 400 && error.status < 500;

/**
 * A route the API does not serve: 501, or 503 coded `unavailable` while it has no store behind it.
 * `unmounted` also reads a 404 as unserved, for the routes whose path staging answers 404 until the API mounts it
 * (metacensus/library-api#204 is where the working set's goes); every other 404 names a record that is not there.
 */
export const isUnserved = (error: unknown, unmounted = false): boolean =>
  error instanceof ApiError &&
  (error.status === 501 ||
    (error.status === 503 && error.failure?.code === "unavailable") ||
    (unmounted && error.status === 404));

/** The API's refusal for rate: a 429, with `Retry-After` when it says when to try again. */
export class RateLimitedError extends ApiError {
  readonly retryAfterSeconds?: number;

  constructor(method: string, url: string, body: string, seconds?: number) {
    super(method, url, 429, body);
    this.name = "RateLimitedError";
    this.retryAfterSeconds = seconds;
  }
}

/** `Retry-After` as seconds: a count of seconds or an HTTP date; anything else is unsaid. */
const retryAfterSeconds = (value: string | null): number | undefined => {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : undefined;
};

const afterWords = (seconds: number): string =>
  seconds < 90
    ? `${seconds} second${seconds === 1 ? "" : "s"}`
    : `${Math.ceil(seconds / 60)} minutes`;

/**
 * What a rate refusal says for the action it stopped, naming the limit and
 * when to try again if the server said when; undefined for any other error.
 */
export const rateLimitMessage = (error: unknown, action: string): string | undefined => {
  if (!(error instanceof RateLimitedError)) return undefined;
  const when = error.retryAfterSeconds !== undefined
    ? `Try again in ${afterWords(error.retryAfterSeconds)}.`
    : "Try again in a few minutes.";
  return `Too many attempts to ${action}: the rate limit is reached. ${when}`;
};

/** A request's limit: the base, plus its body at the floor rate, since an upload's bytes travel in the body. */
const TIMEOUT_BASE_MS = 10_000;
const TIMEOUT_BYTES_PER_SECOND = 256 * 1024;

const timeoutFor = (body: BodyInit | null | undefined): number =>
  TIMEOUT_BASE_MS +
  (typeof body === "string"
    ? Math.ceil((body.length / TIMEOUT_BYTES_PER_SECOND) * 1000)
    : 0);

const send: typeof globalThis.fetch = (input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(timeoutFor(init?.body)) });

/** `send`, with a 429 thrown as a RateLimitedError: the generated Client reads only the status and body, so the header travels in the error. */
const sendLimited: typeof globalThis.fetch = async (input, init) => {
  const response = await send(input, init);
  if (response.status === 429)
    throw new RateLimitedError(
      init?.method ?? "GET",
      String(input),
      await response.text(),
      retryAfterSeconds(response.headers.get("Retry-After"))
    );
  return response;
};

/**
 * The seam under the generated Client. A 401 refreshes once and retries with
 * the new token. A refresh the server rejects, or a second 401, ends the
 * session; any other failed refresh fails the request.
 */
const apiTransport: typeof globalThis.fetch = async (input, init) => {
  const response = await sendLimited(input, init);
  if (response.status !== 401 || exempt.has(String(input))) return response;
  const retried = await apiClient.refresh().then(
    () => {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${apiClient.token}`);
      return sendLimited(input, { ...init, headers });
    },
    (error) => {
      if (is4xx(error)) return response;
      throw error;
    }
  );
  if (retried.status === 401) window.location.assign(LOGIN_PATH);
  return retried;
};

/** The passkey the sign-up in flight signs with, before it is stored. */
let enrolling: Passkey | undefined;

/**
 * The Client, plus how long its session lives: the token is opaque, so
 * `expiresIn` is the only expiry signal.
 */
class SessionClient extends Client {
  #expiresAt = 0;
  #refreshing?: Promise<Session>;

  #record = (session: Session): Session => {
    this.#expiresAt = Date.now() + session.expiresIn * 1000;
    return session;
  };

  login(req: LoginRequest): Promise<Session> {
    return super.login(req).then(this.#record);
  }

  /** Signs with `passkey`, not the stored one: sign-up stores it only once this resolves. */
  async signUp(req: Parameters<Client["signUp"]>[0], passkey?: Passkey): Promise<Session> {
    enrolling = passkey;
    try {
      return this.#record(await super.signUp(req));
    } finally {
      enrolling = undefined;
    }
  }

  /** `mc_refresh` rotates on use, so concurrent callers share one call. */
  refresh(req: RefreshRequest = { refreshToken: "" }): Promise<Session> {
    this.#refreshing ??= super
      .refresh(req)
      .then(this.#record)
      .finally(() => {
        this.#refreshing = undefined;
      });
    return this.#refreshing;
  }

  async logout(
    req: LogoutRequest = { refreshToken: "" }
  ): Promise<LogoutResponse> {
    await this.#refreshing?.catch(() => {});
    const response = await super.logout(req);
    this.#expiresAt = 0;
    return response;
  }

  async resume(): Promise<boolean> {
    if (Date.now() < this.#expiresAt) return true;
    return this.refresh().then(
      () => true,
      (error) => {
        if (is4xx(error)) return false;
        throw error;
      }
    );
  }
}

/**
 * The one `@metacensus/library-api` Client the SPA calls the API through, on the SPA's
 * own origin: `credentials` stays at fetch's `same-origin`, which carries
 * `mc_refresh`.
 */
export const apiClient = new SessionClient({
  baseUrl: "",
  fetch: apiTransport,
  signer: (content, contentType) =>
    (enrolling ? signWith(enrolling) : passkeySigner)(content, contentType),
});

/**
 * The session's token as headers for a fetch of an API url outside the Client;
 * a session that can't be resumed goes to log in.
 */
export async function sessionHeaders(): Promise<HeadersInit> {
  if (await apiClient.resume()) return { Authorization: `Bearer ${apiClient.token}` };
  window.location.assign(LOGIN_PATH);
  return {};
}
