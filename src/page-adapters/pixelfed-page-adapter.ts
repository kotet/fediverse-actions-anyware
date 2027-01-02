import type { ActionTarget, ButtonKind, ExtractedAccount, ExtractedPost } from "../core";
import type { AccountExtractor, ActionButtonReplacer, PageAdapter } from "../core";
import { actionTargetKey } from "../core";
import {
  isExtensionButton,
  isSubstituteInPlace,
  restoreHostButtons,
  substituteHostButton,
} from "./host-button-substitution";
import { extractPixelfedAccounts, setPixelfedFollowButtonActive } from "./pixelfed-account-follow";

/**
 * Selects the mount point Pixelfed's server writes into the body of every page of
 * its web client (`resources/views/webui.blade.php`). `data-guest` is written by
 * the server from the session, and `data-remote-kits` (whether starter kits from
 * other servers are on) is a name of Pixelfed's own, which tells the mount point
 * apart from other clients' `#app`.
 */
const APP_SELECTOR = "div#app[data-guest][data-remote-kits]";

/** Value of `data-guest` on a page served to a visitor who is not signed in. */
const GUEST_VALUE = "1";

/**
 * Matches the path of a post's own page, `/p/<username>/<id>`. The username of an
 * account on another server carries its domain after an `@`.
 */
const POST_PATH_PATTERN = /^\/p\/([^/]+)\/[^/]+$/;

/**
 * Selects the like button of the post. Pixelfed's client writes its labels in
 * English whatever the language of the page, and puts `Unlike` there while the
 * viewer likes the post. A like button of a comment says `Like comment` instead,
 * and a post only people in a circle can like says so instead, so neither matches.
 */
const LIKE_BUTTON_SELECTOR = 'button[aria-label="Like"], button[aria-label="Unlike"]';

/**
 * Selects the comment button of a post's action bar (`Comment`, followed by the
 * count when there are comments) and the reply button of a text post's
 * (`Reply`). A post whose comments are turned off marks the button with
 * `data-comments-off`: there is nothing to reply to there, so it is left alone.
 */
const REPLY_BUTTON_SELECTOR = [
  'button[aria-label="Comment"]:not([data-comments-off])',
  'button[aria-label^="Comment, "]:not([data-comments-off])',
  'button[aria-label="Reply"]:not([data-comments-off])',
].join(", ");

/**
 * Selects the share button, which is Pixelfed's boost. On a post's action bar it
 * opens a menu offering to share or to quote; on a text post's it shares at
 * once. Neither is there for a post that is not public.
 */
const BOOST_BUTTON_SELECTOR = "button[data-share-menu], button[data-conversation-share]";

/** Selects the bookmark button, which a text post's action bar does not have. */
const BOOKMARK_BUTTON_SELECTOR =
  'button[aria-label="Bookmark"], button[aria-label="Remove bookmark"]';

/** Selects a modal the client has open (`ModalShell.vue`), the post modal among them. */
const MODAL_SELECTOR = '[role="dialog"][aria-modal="true"]';

/** The selector each replaceable button is found by in the action bar. */
const BUTTON_SELECTORS: ReadonlyArray<readonly [ButtonKind, string]> = [
  ["reply", REPLY_BUTTON_SELECTOR],
  ["boost", BOOST_BUTTON_SELECTOR],
  ["favourite", LIKE_BUTTON_SELECTOR],
  ["bookmark", BOOKMARK_BUTTON_SELECTOR],
];

/**
 * Attributes that tie a copy of a host button to the host's own behaviour: the
 * menu the share button opens, and the markers the client's scripts find the
 * buttons by.
 */
const HOST_BEHAVIOUR_ATTRIBUTES = [
  "aria-haspopup",
  "aria-expanded",
  "aria-disabled",
  "data-share-menu",
  "data-conversation-share",
];

/**
 * The class the client colours a button with while its action is in effect on
 * the post. The bookmark button has none: only its icon changes.
 */
const ACTIVE_CLASSES: Readonly<Partial<Record<ButtonKind, string>>> = {
  favourite: "text-like",
  boost: "text-accent",
};

/**
 * Kinds whose icon the client fills in while the action is in effect. Their
 * outlined icons are a single closed path, which filled gives the filled icon's
 * shape.
 */
const FILLED_WHEN_ACTIVE: ReadonlySet<ButtonKind> = new Set(["favourite", "bookmark"]);

/**
 * The URL of the post the page is showing, or `null` when the page shows none
 * this adapter can name.
 *
 * The server writes the post's own URL into the head as the ActivityPub
 * alternate (`app/Services/WebUiMeta.php`). The client leaves the head as it is
 * when it moves to another post, though, so that is used only while the
 * canonical link beside it still names the page being shown. Otherwise a post
 * of this server is named by its location, which is its URL. A post from
 * another server cannot be named from the page: its URL there is in neither,
 * as pixelfed.social writes neither link on such a post's page.
 */
function currentPostUrl(): string | null {
  const match = POST_PATH_PATTERN.exec(location.pathname);
  if (match === null) return null;
  const here = `${location.origin}${location.pathname}`;
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  const activity = document
    .querySelector('link[rel="alternate"][type="application/activity+json"]')
    ?.getAttribute("href");
  if (canonical === here && activity) return activity;
  const username = decodeURIComponent(match[1] ?? "");
  return username.includes("@") ? null : here;
}

/** What a substitute was made from, for {@link PixelfedPageAdapter}. */
interface SubstituteOrigin {
  /** The {@link actionTargetKey} of the post or account it was made for. */
  readonly target: string;
  readonly kind: ButtonKind;
}

/**
 * Page adapter for Pixelfed's web client, the one its server has served since
 * 0.16.
 *
 * Covers a single post, both the layout for a post with media and the one for a
 * text post or a comment, whether shown as a page of its own or in the modal the
 * client opens it in (see {@link shownPostRoot}). The other pages a visitor can
 * open (a profile, a hashtag) show posts as a grid of pictures without action
 * buttons.
 *
 * Also extracts the accounts the client offers to follow (see
 * {@link extractPixelfedAccounts}), whose follow buttons are substituted the
 * same way.
 *
 * Written against the sources of Pixelfed's `dev` branch, and checked on
 * pixelfed.social (0.16.0-beta.1).
 */
export class PixelfedPageAdapter
  implements PageAdapter, ActionButtonReplacer, AccountExtractor
{
  /**
   * The post or account, and the kind, each substitute was made for. Kept
   * because the client keeps the action bar, and the buttons in it, when it
   * moves to another post of the same layout, so a substitute still in place may
   * stand for a post no longer shown. The same goes for the profile header when
   * it moves to another profile.
   */
  private readonly substituteOrigins = new WeakMap<HTMLElement, SubstituteOrigin>();

  isSupportedPage(): boolean {
    return document.querySelector(APP_SELECTOR) !== null;
  }

  /**
   * Written by the server into the document, so it holds for the life of the
   * document as the content script expects.
   */
  hasSignedInSession(): boolean {
    const app = document.querySelector(APP_SELECTOR);
    return app instanceof HTMLElement && app.dataset.guest !== GUEST_VALUE;
  }

  extractPosts(): ExtractedPost[] {
    const postUrl = currentPostUrl();
    if (postUrl === null) return [];
    const root = shownPostRoot();
    if (root === null) return [];
    const like = findHostButton(root, LIKE_BUTTON_SELECTOR);
    // The like button sits one or two levels of `span` down from the action bar,
    // which is the nearest `div`.
    const actionBar = like?.closest("div");
    if (!(actionBar instanceof HTMLElement)) return [];
    const existingButtons: Partial<Record<ButtonKind, HTMLElement>> = {};
    for (const [kind, selector] of BUTTON_SELECTORS) {
      const button = findHostButton(actionBar, selector);
      if (button !== null) existingButtons[kind] = button;
    }
    return [{ postUrl, existingButtons, insertionTarget: actionBar }];
  }

  extractAccounts(): ExtractedAccount[] {
    const app = document.querySelector(APP_SELECTOR);
    const domain = app instanceof HTMLElement ? app.dataset.domain : undefined;
    return extractPixelfedAccounts(domain || location.host);
  }

  replaceActionButton(post: ActionTarget, kind: ButtonKind): HTMLElement | null {
    const original = post.existingButtons[kind];
    if (original === undefined) return null;
    const substitute = substituteHostButton(original, kind, (copy) => {
      for (const attribute of HOST_BEHAVIOUR_ATTRIBUTES) copy.removeAttribute(attribute);
      // The copy says nothing about the home account's state, so it starts out as
      // not in effect whatever the host showed.
      showActive(copy, kind, false);
    });
    if (substitute !== null) {
      this.substituteOrigins.set(substitute, { target: actionTargetKey(post), kind });
    }
    return substitute;
  }

  /**
   * Gives the button the colour and icon Pixelfed gives an action in effect, or
   * the look of a followed account's follow button.
   */
  setActionButtonActive(button: HTMLElement, active: boolean): void {
    const origin = this.substituteOrigins.get(button);
    if (origin !== undefined) showActive(button, origin.kind, active);
  }

  /**
   * Also requires the page to show the post or account the substitute was made
   * for: moving to another post changes the location without replacing the
   * button, and moving to another profile changes the header without replacing
   * it.
   */
  isSubstituteInPlace(post: ActionTarget, kind: ButtonKind, button: HTMLElement): boolean {
    const original = post.existingButtons[kind];
    if (original === undefined || !isSubstituteInPlace(original, button)) return false;
    return this.substituteOrigins.get(button)?.target === actionTargetKey(post);
  }

  restoreActionButtons(post: ActionTarget): void {
    restoreHostButtons(post);
  }
}

/**
 * Where the post the location names is shown.
 *
 * On a wide screen the client opens a post from a grid, or a comment from the
 * post it was left on, in a modal over the page it was opened from, and only
 * then puts the post's path in the location. The page behind may be another
 * post's, whose action bar would otherwise be taken for this one's. While a
 * modal is open, the post is looked for in the one on top, which is the last
 * the client has put into the document; a modal that shows no post (the list of
 * those who liked it, say) then yields none.
 *
 * The client marks the history entry of a post it opens in a modal with the
 * page behind (`backgroundView`, `composables/usePostModal.ts`), and puts the
 * path into the location before it draws the modal. Until the modal is there,
 * the post is not shown anywhere, and `null` says so. A narrow screen shows the
 * post as a page of its own even on such an entry, which then goes without
 * buttons: rare enough (the window has to be narrowed with the modal open) to
 * be left so.
 */
function shownPostRoot(): ParentNode | null {
  const modals = document.querySelectorAll(MODAL_SELECTOR);
  const top = modals[modals.length - 1];
  if (top !== undefined) return top;
  return opensInModal() ? null : document;
}

/** Whether the client opened the current history entry's post in a modal. */
function opensInModal(): boolean {
  const state: unknown = history.state;
  return (
    typeof state === "object" &&
    state !== null &&
    typeof (state as { backgroundView?: unknown }).backgroundView === "string"
  );
}

/**
 * Finds the host's button matching `selector` under `root`, passing over a
 * substitute placed in front of it, which is a copy and matches as well.
 */
function findHostButton(root: ParentNode, selector: string): HTMLElement | null {
  for (const button of root.querySelectorAll(selector)) {
    if (button instanceof HTMLElement && !isExtensionButton(button)) return button;
  }
  return null;
}

function showActive(button: HTMLElement, kind: ButtonKind, active: boolean): void {
  if (kind === "follow") {
    setPixelfedFollowButtonActive(button, active);
    return;
  }
  const activeClass = ACTIVE_CLASSES[kind];
  if (activeClass !== undefined) button.classList.toggle(activeClass, active);
  if (kind === "favourite" || kind === "bookmark") {
    button.setAttribute("aria-pressed", String(active));
  } else {
    button.removeAttribute("aria-pressed");
  }
  if (FILLED_WHEN_ACTIVE.has(kind)) {
    for (const path of button.querySelectorAll("svg path")) {
      path.setAttribute("fill", active ? "currentColor" : "none");
    }
  }
}
