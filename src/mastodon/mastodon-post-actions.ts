import type {
  ActionDirection,
  ActionResult,
  ApiActionKind,
  AuthState,
  ResolveResult,
} from "../core/types";
import { forgetRememberedAccountResolutions } from "./mastodon-account-actions";
import { loadMastodonCredentials } from "./mastodon-credentials";
import { ResolutionCache } from "./mastodon-resolution-cache";
import {
  readActionState,
  requestStatusAction,
  searchStatus,
  toActionError,
} from "./mastodon-api-client";

/**
 * Home instance operations that talk to the Mastodon API.
 *
 * These run in the background script only. A content script cannot issue them:
 * the host page's `connect-src` directive covers requests made from content
 * scripts, and Mastodon serves a CSP that allows its own origin alone.
 *
 * Reading the stored credentials is part of each operation, which keeps the
 * access token inside the background script.
 */

/** Error returned before any request when the account has no access token. */
const UNAUTHENTICATED_ERROR = {
  kind: "unauthenticated",
  message: "Not authenticated",
} as const;

/** Error returned when the home instance does not know the post. */
const NOT_FOUND_ERROR = {
  kind: "not-found",
  message: "Post not found",
} as const;

/** Where a post of another instance turned out to live on the home instance. */
interface ResolvedStatus {
  readonly id: string;
  readonly acct: string;
}

/** Posts already resolved, or being resolved, on each account's home instance. */
const statusResolutions = new ResolutionCache<ResolvedStatus>();

/**
 * Forgets every remembered resolution of a post or an account.
 *
 * The caches only save a round trip, so emptying them changes nothing but
 * latency. Exists so that a test can start from a cold cache.
 */
export function forgetRememberedResolutions(): void {
  statusResolutions.clear();
  forgetRememberedAccountResolutions();
}

/**
 * Finds where `postUrl` lives on the home instance, reusing a resolution that has
 * already been made or is being made right now.
 *
 * Throws whatever the search throws, so the caller classifies it as it would any
 * other failed request.
 */
async function resolveStatus(
  instance: string,
  accessToken: string,
  accountId: string,
  postUrl: string,
): Promise<ResolvedStatus | null> {
  // Keyed by account as well as post, since each account resolves to its own instance.
  return await statusResolutions.resolve(`${accountId}\n${postUrl}`, async () => {
    const status = await searchStatus(instance, accessToken, postUrl);
    return status === null ? null : { id: status.id, acct: status.account.acct };
  });
}

/** Reports whether an access token is stored for the account. Performs no network access. */
export async function getMastodonAuthState(
  accountId: string,
): Promise<AuthState> {
  const credentials = await loadMastodonCredentials(accountId);
  if (!credentials?.accessToken) return "unauthenticated";
  return "authenticated";
}

/**
 * Executes an API action against the post on the home instance.
 *
 * Resolves `postUrl` on the home instance first, so the action applies to the
 * home instance's own copy of a post that lives elsewhere.
 *
 * Never throws: failures are returned as {@link ActionResult} errors.
 */
export async function performMastodonAction(
  instance: string,
  accountId: string,
  action: ApiActionKind,
  direction: ActionDirection,
  postUrl: string,
): Promise<ActionResult> {
  const credentials = await loadMastodonCredentials(accountId);
  if (!credentials?.accessToken) {
    return { ok: false, error: UNAUTHENTICATED_ERROR };
  }

  try {
    const resolved = await resolveStatus(
      instance,
      credentials.accessToken,
      accountId,
      postUrl,
    );
    if (resolved === null) {
      return { ok: false, error: NOT_FOUND_ERROR };
    }

    const updated = await requestStatusAction(
      instance,
      credentials.accessToken,
      action,
      direction,
      resolved.id,
    );
    // What the instance reports is preferred over what was asked for, so that a
    // post already in this state answers with the state it is really in. The
    // direction stands in only for an instance that omits the field.
    return {
      ok: true,
      active: readActionState(action, updated) ?? direction === "apply",
    };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Resolves a remote post URL to its URL on the home instance.
 *
 * Never throws: a post that cannot be resolved is reported as an error rather
 * than by handing back the original URL, which would take the user to the target
 * instance while claiming to open the post on their own.
 */
export async function resolveMastodonPost(
  instance: string,
  accountId: string,
  postUrl: string,
): Promise<ResolveResult> {
  const credentials = await loadMastodonCredentials(accountId);
  if (!credentials?.accessToken) {
    return { ok: false, error: UNAUTHENTICATED_ERROR };
  }

  try {
    const resolved = await resolveStatus(
      instance,
      credentials.accessToken,
      accountId,
      postUrl,
    );
    if (resolved === null) {
      return { ok: false, error: NOT_FOUND_ERROR };
    }
    return {
      ok: true,
      url: `https://${instance}/@${resolved.acct}/${resolved.id}`,
    };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Resolves the post ahead of the action that will need it.
 *
 * Reports nothing, not even that it failed: it is called on a press that may
 * never become a click, and the action that follows makes the same call and
 * reports for itself.
 */
export async function startResolvingMastodonPost(
  instance: string,
  accountId: string,
  postUrl: string,
): Promise<void> {
  const credentials = await loadMastodonCredentials(accountId);
  if (!credentials?.accessToken) return;
  try {
    await resolveStatus(instance, credentials.accessToken, accountId, postUrl);
  } catch {
    // Left for the action to report.
  }
}
