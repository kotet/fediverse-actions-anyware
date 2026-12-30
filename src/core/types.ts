/**
 * Defines domain types shared across the three abstractions
 * (home account, page adapter, and button render mode).
 */

/** Authentication state of the home account. */
export type AuthState =
  /** Authenticated. Actions can be executed. */
  | "authenticated"
  /** Unauthenticated. Login is required; action buttons are not shown. */
  | "unauthenticated"
  /** Authentication error. Re-authentication flow is required. */
  | "error";

/**
 * Kinds of actions that can be executed on a post.
 *
 * `reply` is carried out by resolving the post onto the active account's home
 * instance and opening it there, rather than by an API call, because writing a
 * reply needs a composer this extension does not provide. Landing on the post
 * under the user's own account is also what "open it on my instance" means, so
 * no separate action is offered for that.
 */
export type PostActionKind = "favourite" | "boost" | "bookmark" | "reply";

/**
 * Kinds of actions that are carried out by an API call to the home instance.
 * {@link PostActionKind} excluding the one that opens the post instead.
 */
export type ApiActionKind = Exclude<PostActionKind, "reply">;

/**
 * Kinds of actions that can be executed on an account rather than on a post.
 *
 * Carried out by an API call to the home instance, like {@link ApiActionKind},
 * but aimed at the account the home instance resolves from a handle instead of
 * at a post.
 */
export type AccountActionKind = "follow";

/** Every kind of action a button can stand for, on a post or on an account. */
export type ActionKind = PostActionKind | AccountActionKind;

/**
 * Which way an action is being carried out on a post.
 *
 * A separate axis from {@link PostActionKind} rather than a kind of its own: the
 * user is offered one button per action, and which way that button acts follows
 * from the state it is showing.
 */
export type ActionDirection =
  /** Put the action into effect on the post. */
  | "apply"
  /** Take it back off the post. */
  | "undo";

/** Button render mode. Switched by user settings. */
export type ButtonRenderModeKind =
  /**
   * Replaces existing action buttons with the extension's buttons, each marked
   * with an accent underline so the changed behavior is visible.
   */
  | "replace-underline"
  /** Appends the extension's buttons alongside existing action buttons. */
  | "append"
  /** Displays as a popup menu. */
  | "popup";

/**
 * Kinds of existing action buttons on the page that can be identified by the page adapter.
 * Maps to the action labels used by the target client's UI.
 */
export type ButtonKind = "reply" | "boost" | "favourite" | "bookmark" | "more" | "follow";

/**
 * What the button render mode needs of anything it places buttons on: the host's
 * own buttons and where they sit.
 */
export interface ActionTargetElements {
  /** Existing action button elements keyed by their action kind. Empty object if there are no original buttons. */
  readonly existingButtons: Readonly<Partial<Record<ButtonKind, HTMLElement>>>;
  /** The element to insert the extension's buttons into. */
  readonly insertionTarget: HTMLElement;
}

/**
 * Information about a single post extracted by the page adapter.
 *
 * The button render mode uses this information to render action buttons.
 */
export interface ExtractedPost extends ActionTargetElements {
  /** Canonical URL of the target post (URL on the target instance). */
  readonly postUrl: string;
}

/**
 * Information about a single account whose follow button the page adapter found.
 *
 * The same account can be shown more than once on a page (Mastodon draws the
 * profile header's buttons twice, one copy for wide screens and one for narrow
 * ones), and each place is extracted as an account of its own.
 */
export interface ExtractedAccount extends ActionTargetElements {
  /**
   * The account's address, `username@domain` without a leading `@`, with the
   * domain the account's own server answers WebFinger for.
   *
   * An address rather than a profile URL because it is what the home instance can
   * resolve an account it has never seen from (`/api/v2/search` with
   * `resolve=true`), and because the target client shows one for every account,
   * where the URL of its profile page there says little about where it lives.
   */
  readonly acct: string;
}

/** Anything the button render mode places buttons on. */
export type ActionTarget = ExtractedPost | ExtractedAccount;

/**
 * A string telling one action target apart from every other, the same for every
 * place on the page that shows it.
 *
 * Distinct for a post and an account even if the strings were alike, because a
 * post's key is a URL and an account's is an address, which never contains `/`.
 */
export function actionTargetKey(target: ActionTarget): string {
  return "postUrl" in target ? target.postUrl : target.acct;
}

/** Result of an action execution. */
export type ActionResult =
  | {
      readonly ok: true;
      /**
       * Whether the action is in effect on the post now, or `null` for an action
       * that leaves no state on it (replying).
       *
       * Taken from what the home instance reports rather than assumed from the
       * direction that was asked for, so that a post already acted on outside this
       * extension ends up displayed as it really is.
       */
      readonly active: boolean | null;
      /**
       * Whether the action has been asked for but awaits the other side's
       * approval, which only following a locked account does. Only meaningful
       * when `active` is `true`, and taken as `false` when absent.
       *
       * Counted as active, because undoing it is what the next click should do,
       * as with an action in effect: unfollowing withdraws a pending request.
       */
      readonly pendingApproval?: boolean;
    }
  | { readonly ok: false; readonly error: ActionError };

/**
 * Result of resolving a post onto the home instance.
 *
 * Distinct from {@link ActionResult} because success carries the resolved URL.
 * Kept to plain JSON values, since a resolution runs in the background script and
 * its result crosses a `runtime.sendMessage` boundary.
 */
export type ResolveResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly error: ActionError };

/** Error kinds that can occur during action execution or post resolution. Corresponds to the error display in spec 3.8. */
export type ActionErrorKind =
  /** Active account is unauthenticated. */
  | "unauthenticated"
  /** Cannot connect to the home instance. */
  | "network"
  /** Post cannot be retrieved. */
  | "not-found"
  /** Insufficient permissions. */
  | "forbidden"
  /**
   * Too many requests in the allotted window.
   *
   * Kept apart from `failed` because it is the one failure that passes on its
   * own: the user only has to wait, which no other kind's remedy resembles.
   */
  | "rate-limited"
  /** Other operation failures. */
  | "failed";

/** Error representing a failure in action execution or post resolution. */
export interface ActionError {
  readonly kind: ActionErrorKind;
  readonly message: string;
}
