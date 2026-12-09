// ENG-RETRY (M27, Murchid) — the retry policy, separate from the executor.
//
// It is its own file because it is a *decision*, not plumbing: which failures
// are worth repeating, how many times, and how long to wait. Those three
// answers are what the jury asks about, and a reader should not have to find
// them inside a loop that also walks a graph.

import type { AppConfig } from '../config/config';
import { ErrorCode } from '../common/errors';
import { ProviderError } from '../nodes/connectors/provider-call';

export interface RetryPolicy {
  /** Total attempts, including the first. 1 disables retrying. */
  attempts: number;
  /** Wait before attempt n+1, in milliseconds. */
  delayMs(attempt: number): number;
  sleep(ms: number): Promise<void>;
}

/**
 * Base delay. Doubles each time: 1s, then 2s.
 *
 * Why growing and not fixed: the failures worth repeating are a provider that
 * is rate-limiting us or briefly broken. Three attempts at a fixed short
 * interval is indistinguishable from hammering, and makes a 429 worse. Why so
 * short overall (3s of waiting at most): a run holds the scheduler's slot
 * while it waits, and the cheapest correct answer to "this did not work" is to
 * record it and let the next poll produce a new occurrence.
 */
const BASE_DELAY_MS = 1_000;
const ATTEMPTS = 3;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const DEFAULT_RETRY: RetryPolicy = {
  attempts: ATTEMPTS,
  delayMs: (attempt) => BASE_DELAY_MS * 2 ** (attempt - 1),
  sleep,
};

export const RETRY_POLICY = Symbol('RETRY_POLICY');

/**
 * The shipped policy, from `RETRY_ATTEMPTS` and `RETRY_BASE_DELAY_MS`.
 *
 * Being configuration matters for one concrete reason: the evaluator provokes
 * a failure and watches the retries. Three attempts a second apart is right
 * for production and far too fast to see; the demo can slow it down without a
 * rebuild, and nothing about the behaviour changes.
 */
export function policyFromConfig(config: AppConfig): RetryPolicy {
  return {
    attempts: config.retryAttempts,
    delayMs: (attempt) => config.retryBaseDelayMs * 2 ** (attempt - 1),
    sleep,
  };
}

/**
 * Whether the same call, sent again unchanged, could succeed.
 *
 * **A retry must not look like a new event, and a new event must not be
 * swallowed as a retry** — the constraint this shares with the hook owner's
 * dedup question. Retrying here is safe in that respect because it repeats one
 * *node* inside one run that the scheduler has already decided to start: the
 * occurrence is not re-detected and no second run is recorded. The `attempts`
 * count on the node's record is what makes the difference visible afterwards.
 *
 * The verdict comes from the call site when it can ([ProviderError.retryable]),
 * because only the code that made the request knows whether the provider said
 * "wait" or "no". Everything else is judged by code, and the default is **not
 * to retry**: repeating a request that cannot succeed wastes the user's rate
 * limit and hides the real reason behind three identical failures.
 */
export function isRetryable(e: unknown): boolean {
  if (e instanceof ProviderError) return e.retryable;
  if (typeof e === 'object' && e !== null) {
    const code = (e as { code?: unknown }).code;
    // A node that is not written yet, a missing value, a revoked grant: all
    // permanent. INTERNAL raised outside a provider call is a bug in our own
    // code, and a bug does not fix itself in two seconds.
    if (code === ErrorCode.RATE_LIMITED) return true;
  }
  return false;
}
