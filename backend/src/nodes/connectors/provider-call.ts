// One place where this server talks to a third party's HTTP API.
//
// Why it is shared (M22, Murchid): every REAction needs the same four things,
// and each one is a decision we have to defend rather than a detail.
//
//  1. **A timeout.** `fetch` has none. A provider that accepts the connection
//     and never answers would otherwise hold a workflow run open forever, and
//     the hook scheduler (M19) would keep queueing behind it.
//  2. **A stable error code**, because the executor records a code on the run
//     and both clients translate it (contract section 4). A provider's own
//     JSON message is English prose and is never shown to a user.
//  3. **A retryable/not-retryable verdict**, which ENG-RETRY (M27) reads. This
//     is the part that cannot be guessed later: only the call site knows that
//     429 is worth retrying and 400 never is.
//  4. **No token in a log, ever.** The token is in a header we build here and
//     nowhere else, and errors carry the status and the provider's code only.

import { ErrorCode } from '../../common/errors';

/** A failed call to a third-party API, as the executor will record it. */
export class ProviderError extends Error {
  constructor(
    readonly code: string,
    /** Whether trying the exact same call again could succeed (M27). */
    readonly retryable: boolean,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export const PROVIDER_TIMEOUT_MS = 10_000;

export interface ProviderCall {
  /** The service id, for the message only. Never a token. */
  service: string;
  url: string;
  /**
   * Required, with no default. It used to default to POST, and every read
   * call that forgot to say so was quietly sent as a POST — which is how
   * `GET /gmail/v1/users/me/messages` became Gmail's SEND endpoint and
   * answered 400 for a week. A default here cannot be safe in both
   * directions, so there is none: the compiler asks instead.
   */
  method: 'GET' | 'POST' | 'PATCH' | 'PUT';
  accessToken: string;
  /**
   * How the token is presented. OAuth2 bearer tokens are the norm, but
   * Discord's message endpoints refuse them: they take the application's BOT
   * token under the `Bot` scheme instead. Defaults to Bearer, because that is
   * what every other provider here wants.
   */
  authScheme?: 'Bearer' | 'Bot';
  /** Sent as JSON when present. */
  body?: unknown;
  headers?: Record<string, string>;
}

/**
 * Calls a provider and returns its parsed JSON body (`{}` when it sends none).
 *
 * Throws [ProviderError]. The mapping, and why each line is what it is:
 *
 * | Status | Code | Retried? | Why |
 * | ------ | ---- | -------- | --- |
 * | 401, 403 | `SERVICE_NOT_CONNECTED` | no | The grant is gone or was revoked. Our own refresh already ran before this call, so a second attempt sends the same dead token. The user has to reconnect the service, and both clients already have that message |
 * | 429 | `RATE_LIMITED` | **yes** | The provider is asking us to wait, which is exactly what a growing delay does |
 * | 408, 5xx, network, timeout | `INTERNAL` | **yes** | Their side or the network, not our request. The request was well-formed and is worth sending again |
 * | any other 4xx | `VALIDATION_FAILED` | no | Our request is wrong: a bad channel id, a label that does not exist. Sending it again cannot change the answer, and retrying a rejected request only burns the user's rate limit |
 *
 * The 401 line is the one worth defending. Retrying it is the intuitive choice
 * and it is wrong: it turns a "reconnect your Google account" into three
 * identical failures spread over five seconds, and the user still sees nothing
 * useful.
 */
export async function callProvider(call: ProviderCall): Promise<Record<string, unknown>> {
  const { service, url, method, accessToken, authScheme = 'Bearer', body, headers = {} } = call;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      signal: controller.signal,
      headers: {
        Authorization: `${authScheme} ${accessToken}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (e) {
    // Includes the abort above: a timeout is indistinguishable from a network
    // failure from here, and both deserve the same verdict.
    const reason = e instanceof Error && e.name === 'AbortError' ? 'timed out' : 'could not be reached';
    throw new ProviderError(ErrorCode.INTERNAL, true, `${service} ${reason}`);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => '');
  if (response.ok) {
    if (!text) return {};
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      // A 200 that is not JSON is a provider we have misunderstood, not a
      // transient fault: sending the same call again would parse the same way.
      throw new ProviderError(ErrorCode.INTERNAL, false, `${service} answered ${response.status} with a non-JSON body`);
    }
  }

  const { code, retryable } = verdict(response.status);
  throw new ProviderError(code, retryable, `${service} answered ${response.status}: ${detail(text)}`, response.status);
}

function verdict(status: number): { code: string; retryable: boolean } {
  if (status === 401 || status === 403) return { code: ErrorCode.SERVICE_NOT_CONNECTED, retryable: false };
  if (status === 429) return { code: ErrorCode.RATE_LIMITED, retryable: true };
  if (status === 408 || status >= 500) return { code: ErrorCode.INTERNAL, retryable: true };
  return { code: ErrorCode.VALIDATION_FAILED, retryable: false };
}

/**
 * A short, bounded excerpt of the provider's body, for our logs.
 *
 * Capped because some providers echo the request back, and an unbounded error
 * body ends up in a log line and in a run record. 200 characters is enough to
 * name the field a provider rejected.
 */
function detail(text: string): string {
  return text.replace(/\s+/g, ' ').slice(0, 200);
}
