import type {
  AccountActionKind,
  ActionDirection,
  ActionResult,
} from "../core/types";
import { loadMastodonCredentials } from "./mastodon-credentials";
import {
  requestAccountAction,
  searchAccounts,
  toActionError,
  type MastodonSearchedAccount,
} from "./mastodon-api-client";
import { ResolutionCache } from "./mastodon-resolution-cache";

/**
 * Home instance operations on accounts of other instances, such as following
 * them.
 *
 * Run in the background script only, for the same reasons as the operations on
 * posts in `mastodon-post-actions.ts`.
 */

/** Error returned before any request when the account has no access token. */
const UNAUTHENTICATED_ERROR = {
  kind: "unauthenticated",
  message: "Not authenticated",
} as const;

/** Error returned when the home instance cannot find the account. */
const NOT_FOUND_ERROR = {
  kind: "not-found",
  message: "Account not found",
} as const;

/**
 * Ids accounts of other instances turned out to have on each home instance,
 * keyed by the home account and the address.
 */
const accountResolutions = new ResolutionCache<string>();

/**
 * Forgets every remembered account resolution.
 *
 * Called through `forgetRememberedResolutions`, which empties every cache.
 */
export function forgetRememberedAccountResolutions(): void {
  accountResolutions.clear();
}

/** Splits an address into its username and domain, both in lower case. */
function splitAcct(acct: string): { username: string; domain: string | null } {
  const at = acct.indexOf("@");
  if (at < 0) return { username: acct.toLowerCase(), domain: null };
  return {
    username: acct.slice(0, at).toLowerCase(),
    domain: acct.slice(at + 1).toLowerCase(),
  };
}

/**
 * Picks the account that is really `acct` out of what the search reported.
 *
 * The search matches loosely (a username alone, or a display name, can match),
 * and following whichever account came first could follow someone else, so
 * nothing but the exact address is taken. Usernames and domains are both
 * matched without regard to case, as Mastodon does.
 *
 * The home instance writes its own accounts without a domain. Such an account is
 * taken when the address names the home instance itself, which is its domain
 * unless the instance serves its accounts under a domain of its own.
 */
function pickExactAccount(
  instance: string,
  acct: string,
  candidates: readonly MastodonSearchedAccount[],
): MastodonSearchedAccount | null {
  const wanted = splitAcct(acct);
  for (const candidate of candidates) {
    const found = splitAcct(candidate.acct);
    if (found.username !== wanted.username) continue;
    const domain = found.domain ?? instance.toLowerCase();
    if (domain === wanted.domain) return candidate;
  }
  return null;
}

/**
 * Finds the id `acct` has on the home instance, reusing a resolution that has
 * already been made or is being made right now.
 *
 * Throws whatever the search throws.
 */
async function resolveAccount(
  instance: string,
  accessToken: string,
  accountId: string,
  acct: string,
): Promise<string | null> {
  return await accountResolutions.resolve(`${accountId}\n${acct}`, async () => {
    const accounts = await searchAccounts(instance, accessToken, acct);
    return pickExactAccount(instance, acct, accounts)?.id ?? null;
  });
}

/**
 * Executes an action on the account at `acct`, through the home instance.
 *
 * Never throws: failures are returned as {@link ActionResult} errors.
 */
export async function performMastodonAccountAction(
  instance: string,
  accountId: string,
  action: AccountActionKind,
  direction: ActionDirection,
  acct: string,
): Promise<ActionResult> {
  const credentials = await loadMastodonCredentials(accountId);
  if (!credentials?.accessToken) {
    return { ok: false, error: UNAUTHENTICATED_ERROR };
  }

  try {
    const resolvedId = await resolveAccount(
      instance,
      credentials.accessToken,
      accountId,
      acct,
    );
    if (resolvedId === null) {
      return { ok: false, error: NOT_FOUND_ERROR };
    }

    const relationship = await requestAccountAction(
      instance,
      credentials.accessToken,
      action,
      direction,
      resolvedId,
    );
    // What the instance reports is preferred over what was asked for, as with
    // actions on posts. The direction stands in only for an instance that leaves
    // both fields out.
    const following = relationship.following;
    const requested = relationship.requested;
    if (following === undefined && requested === undefined) {
      return { ok: true, active: direction === "apply" };
    }
    const pendingApproval = following !== true && requested === true;
    return {
      ok: true,
      active: following === true || pendingApproval,
      pendingApproval,
    };
  } catch (error) {
    return { ok: false, error: toActionError(error) };
  }
}

/**
 * Resolves the account ahead of the action that will need it.
 *
 * Reports nothing, not even that it failed, for the same reasons as
 * `startResolvingMastodonPost`.
 */
export async function startResolvingMastodonAccount(
  instance: string,
  accountId: string,
  acct: string,
): Promise<void> {
  const credentials = await loadMastodonCredentials(accountId);
  if (!credentials?.accessToken) return;
  try {
    await resolveAccount(instance, credentials.accessToken, accountId, acct);
  } catch {
    // Left for the action to report.
  }
}
