import type { ButtonKind, ExtractedPost } from "../core";
import type { ActionButtonReplacer, PageAdapter } from "../core";
import {
  isExtensionButton,
  isSubstituteInPlace,
  restoreHostButtons,
  substituteHostButton,
} from "./host-button-substitution";

/**
 * Matches the end of the class the server puts on the body of every page it
 * renders (`buildBodyClass`, `src/middleware/helpers.js`): the response's status,
 * the theme, and whether the user is signed in, always in that order. A theme
 * may add classes of its own after them, as Harmony adds its skin.
 *
 * Read from the body rather than from the scripts the server has the page load,
 * because Cloudflare's Rocket Loader, which community.nodebb.org runs behind,
 * takes those scripts out of the document while the page loads and puts them
 * back only after the content script has picked its adapter.
 */
const BODY_CLASS_PATTERN = /(?:^|\s)page-status-\d+\s+theme-\S*\s+user-(?:loggedin|guest)(?:\s|$)/;

/**
 * Path, below the forum's own, of the web app manifest the server links in the
 * head of every page (`src/meta/tags.js`). The forum can be served below a path
 * of its site (`relative_path`), which then comes before this.
 */
const MANIFEST_PATH = "/manifest.webmanifest";

/** Selects the link to the manifest, with the attributes NodeBB writes on it. */
const MANIFEST_SELECTOR = `link[rel="manifest"][href$="${MANIFEST_PATH}"][crossorigin="use-credentials"]`;

/**
 * Class the server puts on the body of a page rendered for a signed-in user
 * (`buildBodyClass`, `src/middleware/helpers.js`). A visitor's page carries
 * `user-guest` in its place.
 */
const SIGNED_IN_BODY_CLASS = "user-loggedin";

/**
 * Selects the posts of the topic being shown. Each carries its id in `data-pid`:
 * a number for a post of this forum, or the post's own URL for one that reached
 * the forum from another server.
 */
const POST_SELECTOR = '[component="topic"] [component="post"][data-pid]';

/** Selects a post's action bar, under its content. */
const ACTION_BAR_SELECTOR = '[component="post/actions"]';

/**
 * Component names of the buttons that are replaced. NodeBB's own buttons have no
 * counterpart for boosting or bookmarking: the share count stands only on a post
 * already shared and lists who did, and bookmarking is in a menu the client
 * fills when it is opened.
 */
const BUTTON_COMPONENTS: ReadonlyArray<readonly [ButtonKind, string]> = [
  ["reply", "post/reply"],
  ["favourite", "post/upvote"],
];

/**
 * Class NodeBB puts on the upvote button while the viewer upvotes the post. Its
 * look is given by a rule that also asks for the button's `component`, which the
 * copy does not keep, so {@link showUpvoted} gives it the same background itself.
 */
const UPVOTED_CLASS = "upvoted";

/** The theme's colour for a ghost button that is in effect, as Harmony upvotes. */
const ACTIVE_BACKGROUND = "var(--btn-ghost-active-color)";

/**
 * Bootstrap's class hiding an element. NodeBB puts it on a post's reply button
 * for a visitor who may not reply, which on most forums is every visitor who is
 * not signed in, and on the reply button of a deleted post.
 */
const HIDDEN_CLASS = "hidden";

/** Class NodeBB puts on a post that is deleted. */
const DELETED_POST_CLASS = "deleted";

/**
 * Page adapter for NodeBB's web client, with the Harmony theme it ships with.
 *
 * Covers the posts of a topic: the upvote button stands for favouriting, which
 * NodeBB counts as an upvote when the favourite reaches it as an ActivityPub
 * `Like`, and the reply button for replying.
 *
 * A post can be acted on only if the forum hands it out over ActivityPub, which
 * an administrator can turn off; the buttons are offered all the same, as the page
 * does not say whether it is, and the action then fails at the home instance.
 *
 * Written against the sources of NodeBB's `master` branch and of Harmony's
 * `main` one, and checked on community.nodebb.org (4.17.4) and galgame.dev
 * (4.17.0).
 */
export class NodeBBPageAdapter implements PageAdapter, ActionButtonReplacer {
  /** The substitutes standing for an upvote button, the only kind with a look of its own. */
  private readonly upvoteSubstitutes = new WeakSet<HTMLElement>();

  isSupportedPage(): boolean {
    return (
      BODY_CLASS_PATTERN.test(document.body.className) &&
      document.querySelector(MANIFEST_SELECTOR) !== null
    );
  }

  /**
   * Read from the body's class, which the server writes for the user the page is
   * rendered for. Moving to another page, the client swaps that class for the one
   * the server gives the next page (`public/src/ajaxify.js`), which is rendered
   * for the same session.
   */
  hasSignedInSession(): boolean {
    return document.body.classList.contains(SIGNED_IN_BODY_CLASS);
  }

  extractPosts(): ExtractedPost[] {
    const forumUrl = forumBaseUrl();
    if (forumUrl === null) return [];
    const posts: ExtractedPost[] = [];
    for (const element of document.querySelectorAll(POST_SELECTOR)) {
      if (!(element instanceof HTMLElement)) continue;
      const postUrl = postUrlOf(element, forumUrl);
      if (postUrl === null) continue;
      const actionBar = ownElement(element, ACTION_BAR_SELECTOR);
      if (actionBar === null) continue;
      const existingButtons: Partial<Record<ButtonKind, HTMLElement>> = {};
      for (const [kind, component] of BUTTON_COMPONENTS) {
        const button = findHostButton(actionBar, component);
        if (button === null) continue;
        // A deleted post's reply button is hidden because there is nothing left
        // to reply to there, not because the visitor may not reply.
        if (kind === "reply" && element.classList.contains(DELETED_POST_CLASS)) continue;
        existingButtons[kind] = button;
      }
      posts.push({ postUrl, existingButtons, insertionTarget: actionBar });
    }
    return posts;
  }

  replaceActionButton(post: ExtractedPost, kind: ButtonKind): HTMLElement | null {
    const original = post.existingButtons[kind];
    if (original === undefined) return null;
    const substitute = substituteHostButton(original, kind, (copy) => {
      // The client finds the buttons by their component, both to handle their
      // clicks and to update them when a vote comes in.
      copy.removeAttribute("component");
      // The reply button is hidden from those who may not reply on the forum,
      // which says nothing of the home account.
      copy.classList.remove(HIDDEN_CLASS);
      // The copy says nothing about the home account's state, so it starts out
      // as not in effect whatever the host showed.
      if (kind === "favourite") showUpvoted(copy, false);
    });
    if (substitute !== null && kind === "favourite") this.upvoteSubstitutes.add(substitute);
    return substitute;
  }

  /** Gives the button the look NodeBB gives a post the viewer upvotes. */
  setActionButtonActive(button: HTMLElement, active: boolean): void {
    if (this.upvoteSubstitutes.has(button)) showUpvoted(button, active);
  }

  isSubstituteInPlace(post: ExtractedPost, kind: ButtonKind, button: HTMLElement): boolean {
    const original = post.existingButtons[kind];
    return original !== undefined && isSubstituteInPlace(original, button);
  }

  restoreActionButtons(post: ExtractedPost): void {
    restoreHostButtons(post);
  }
}

/**
 * The URL the forum is served at, without a trailing slash, or `null` if the
 * page does not link the manifest where this adapter expects.
 */
function forumBaseUrl(): string | null {
  const link = document.querySelector(MANIFEST_SELECTOR);
  if (!(link instanceof HTMLLinkElement)) return null;
  const url = new URL(link.href, location.href);
  if (!url.pathname.endsWith(MANIFEST_PATH)) return null;
  return `${url.origin}${url.pathname.slice(0, -MANIFEST_PATH.length)}`;
}

/**
 * The URL that names `post` over ActivityPub, or `null` if its id is neither of
 * the two forms NodeBB gives one.
 *
 * NodeBB hands out a post of its own at `/post/<pid>`, which the page links in
 * its head as the ActivityPub alternate of the topic's first post. A post from
 * another server keeps the URL it has there as its id.
 */
function postUrlOf(post: HTMLElement, forumUrl: string): string | null {
  const pid = post.dataset.pid ?? "";
  if (/^\d+$/.test(pid)) return `${forumUrl}/post/${pid}`;
  try {
    const url = new URL(pid);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * The first element under `post` matching `selector` that belongs to `post`
 * itself rather than to a post nested in it.
 */
function ownElement(post: HTMLElement, selector: string): HTMLElement | null {
  for (const element of post.querySelectorAll(selector)) {
    if (element instanceof HTMLElement && element.closest('[component="post"]') === post) {
      return element;
    }
  }
  return null;
}

/**
 * Finds the host's button with `component` in the action bar, passing over a
 * substitute placed in front of it.
 */
function findHostButton(actionBar: HTMLElement, component: string): HTMLElement | null {
  for (const button of actionBar.querySelectorAll(`[component="${component}"]`)) {
    if (button instanceof HTMLElement && !isExtensionButton(button)) return button;
  }
  return null;
}

function showUpvoted(button: HTMLElement, upvoted: boolean): void {
  button.classList.toggle(UPVOTED_CLASS, upvoted);
  button.style.backgroundColor = upvoted ? ACTIVE_BACKGROUND : "";
  button.setAttribute("aria-pressed", String(upvoted));
}
