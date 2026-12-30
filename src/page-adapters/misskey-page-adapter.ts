import type { ActionTarget, ButtonKind, ExtractedAccount, ExtractedPost } from "../core";
import type { AccountExtractor, ActionButtonReplacer, PageAdapter } from "../core";
import {
  extensionButtonKind,
  isExtensionButton,
  isSubstituteInPlace,
  restoreHostButtons,
  substituteHostButton,
} from "./host-button-substitution";
import { extractMisskeyAccounts, setMisskeyFollowButtonActive } from "./misskey-account-follow";

/**
 * Selects what Misskey's server writes into the head of every page
 * (`server/web/views/base.tsx`). Operators cannot change the value: the name of
 * the instance goes into `og:site_name` instead.
 */
const APPLICATION_NAME_SELECTOR = 'meta[name="application-name"][content="Misskey"]';

/**
 * Keys under which Misskey's client keeps the signed-in account in the page's
 * `localStorage`. The client takes the viewer from nothing else: current versions
 * keep the account under `account` (`i.ts`), version 11 kept only its token under
 * `i`.
 */
const ACCOUNT_STORAGE_KEYS = ["account", "i"] as const;

/**
 * Selects the link to a note around its time, whose target is the note's page.
 *
 * The time is what tells it from the other links to notes: the arrow leading to
 * the note being replied to, and links inside the text.
 */
const NOTE_TIME_SELECTOR = 'a[href^="/notes/"] > time';

/** Class of the outlined heart, as on a note that accepts nothing but likes. */
const HEART_CLASS = "ti-heart";

/** Class of the filled heart Misskey shows on such a note once it is liked. */
const HEART_FILLED_CLASS = "ti-heart-filled";

/** The color Misskey gives the filled heart, in an inline style of its own. */
const HEART_FILLED_COLOR = "var(--MI_THEME-love)";

/**
 * Tabler Icons classes on the icon of each action button, mapped to the action.
 *
 * A note that cannot be renoted has a disabled button with `ti-ban` in place of
 * the renote button, so leaving that icon out is what leaves such a note without
 * a boost button.
 */
const ICON_CLASS_TO_BUTTON_KIND: ReadonlyMap<string, ButtonKind> = new Map([
  ["ti-arrow-back-up", "reply"],
  ["ti-repeat", "boost"],
  // The reaction button. `ti-plus` opens the reaction picker, and a heart stands
  // in for it where only likes are accepted.
  ["ti-plus", "favourite"],
  [HEART_CLASS, "favourite"],
  ["ti-dots", "more"],
]);

/**
 * Font Awesome icon names on the action buttons of Misskey 11, which draws its
 * icons as inline SVG carrying the name in `data-icon`, mapped to the action.
 *
 * As with the Tabler icons, a note that cannot be renoted has `ban` in place of
 * the renote button and so gets no boost button.
 */
const FA_ICON_TO_BUTTON_KIND: ReadonlyMap<string, ButtonKind> = new Map([
  ["reply", "reply"],
  // Shown in place of `reply` on a note that is itself a reply.
  ["reply-all", "reply"],
  ["retweet", "boost"],
  // The reaction button, and the button undoing one's own reaction that takes its
  // place once the viewer has reacted.
  ["plus", "favourite"],
  ["minus", "favourite"],
  ["ellipsis-h", "more"],
]);

/** Selects the Font Awesome icon of a Misskey 11 button. */
const FA_ICON_SELECTOR = "svg.svg-inline--fa[data-icon]";

/** Class Misskey 11 puts on the reaction button while the viewer has reacted. */
const FA_REACTED_CLASS = "reacted";

function buttonKindOf(button: HTMLButtonElement): ButtonKind | undefined {
  const icon = button.querySelector("i.ti");
  if (icon !== null) {
    for (const cls of icon.classList) {
      const kind = ICON_CLASS_TO_BUTTON_KIND.get(cls);
      if (kind !== undefined) return kind;
    }
    return undefined;
  }
  const name = button.querySelector(FA_ICON_SELECTOR)?.getAttribute("data-icon");
  return name == null ? undefined : FA_ICON_TO_BUTTON_KIND.get(name);
}

function collectButtonsByKind(
  actionBar: HTMLElement,
): Readonly<Partial<Record<ButtonKind, HTMLElement>>> {
  const result: Partial<Record<ButtonKind, HTMLElement>> = {};
  // Children only: on a note's own page the footer also holds the list of
  // reactions, which are buttons as well.
  for (const button of actionBar.children) {
    if (!(button instanceof HTMLButtonElement)) continue;
    if (isExtensionButton(button)) continue;
    const kind = buttonKindOf(button);
    if (kind !== undefined) result[kind] = button;
  }
  return result;
}

/**
 * Finds the footer of the note `article` shows.
 *
 * Misskey 11 draws a link preview as an `article` of its own, footer included,
 * inside the note's, and ahead of the note's footer in document order. So the
 * footer must be one whose nearest article is this one.
 */
function findOwnFooter(article: Element): HTMLElement | null {
  for (const footer of article.querySelectorAll("footer")) {
    if (footer.closest("article") === article) return footer;
  }
  return null;
}

/**
 * Finds the link to the page of the note `article` shows.
 *
 * A note's own page has it in the footer, a timeline in the header. The footer is
 * asked first because a quoted note sits between the two with a header of its own,
 * and the first match in the whole article would be the quoted note's.
 */
function findNoteLink(article: Element, footer: Element): HTMLAnchorElement | null {
  const time =
    footer.querySelector(NOTE_TIME_SELECTOR) ?? article.querySelector(NOTE_TIME_SELECTOR);
  const link = time?.parentElement;
  return link instanceof HTMLAnchorElement ? link : null;
}

/**
 * Gives a copied reaction button the heart Misskey uses for a plain like.
 *
 * The host's plus sign promises a choice of reactions, while the copy can only
 * favourite, which reaches Misskey as a like.
 */
function showHeart(button: HTMLElement): void {
  const icon = button.querySelector("i.ti");
  if (icon !== null) {
    icon.className = `ti ${HEART_CLASS}`;
    return;
  }
  // Misskey 11 ships no heart of its own on the page to switch to, so one is drawn
  // here. It keeps the classes of the host's icon, which set its size.
  const faIcon = button.querySelector(FA_ICON_SELECTOR);
  if (faIcon === null) return;
  // The copy undoes nothing, so it must not look like the button that does.
  button.classList.remove(FA_REACTED_CLASS);
  faIcon.replaceWith(drawHeart(faIcon.getAttribute("class") ?? ""));
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Marks the heart {@link drawHeart} makes, for {@link setActionButtonActive}. */
const DRAWN_HEART_ATTRIBUTE = "data-faa-heart";

/** Stroke width of the outlined heart, in units of its 512-unit view box. */
const DRAWN_HEART_STROKE = "48";

/**
 * Draws an outlined heart in place of a Font Awesome icon.
 *
 * @param iconClass The `class` of the icon being replaced, which sizes it.
 */
function drawHeart(iconClass: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("class", iconClass);
  svg.setAttribute("viewBox", "0 0 512 512");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute(DRAWN_HEART_ATTRIBUTE, "");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  // Two half circles over a point, within the view box with room for the stroke.
  path.setAttribute("d", "M256 456 L76 272 A100 100 0 0 1 256 132 A100 100 0 0 1 436 272 Z");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  fillDrawnHeart(svg, false);
  return svg;
}

function fillDrawnHeart(svg: Element, filled: boolean): void {
  const path = svg.querySelector("path");
  if (path === null) return;
  path.setAttribute("fill", filled ? "currentColor" : "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", DRAWN_HEART_STROKE);
}

/**
 * Page adapter for the standard Misskey web client.
 *
 * Covers the page of a single note and every list of notes, such as timelines and
 * user pages. Replies listed below a note carry no action buttons, so they get none.
 *
 * Misskey's own class names are generated at build time and differ between
 * versions, so notes are found by element names and by the icons of their buttons.
 * Written against the sources of misskey-dev's `develop` and MisskeyIO's `io`
 * branches, and checked on misskey.io (2026.7.0-io.4a). The desktop client of
 * Misskey 11 is covered as well, checked on misskey.dev (11.37.1): its notes are
 * also articles with the buttons in a footer, but its icons are Font Awesome's.
 *
 * There is no bookmark button to replace, so notes here get none.
 *
 * Also extracts the accounts the client offers to follow (the profile header and
 * the cards of a list of accounts), whose follow buttons are substituted the same
 * way. Checked on misskey.io (2026.7.0-io.4a).
 */
export class MisskeyPageAdapter
  implements PageAdapter, ActionButtonReplacer, AccountExtractor
{
  private signedIn: boolean | undefined;

  isSupportedPage(): boolean {
    return document.querySelector(APPLICATION_NAME_SELECTOR) !== null;
  }

  /**
   * Read once and kept, as the client does: signing in from another tab changes
   * the storage at once, but this page goes on as signed out until it is reloaded.
   */
  hasSignedInSession(): boolean {
    if (this.signedIn === undefined) {
      try {
        this.signedIn = ACCOUNT_STORAGE_KEYS.some((key) => Boolean(localStorage.getItem(key)));
      } catch {
        // The browser can be set to deny a site its storage, and then the client
        // has nowhere to keep an account either.
        this.signedIn = false;
      }
    }
    return this.signedIn;
  }

  extractPosts(): ExtractedPost[] {
    const posts: ExtractedPost[] = [];
    for (const article of document.querySelectorAll("article")) {
      const footer = findOwnFooter(article);
      if (footer === null) continue;
      const link = findNoteLink(article, footer);
      if (link === null) continue;
      posts.push({
        // For a note from another instance this is still the URL on this one, which
        // answers an ActivityPub request with a redirect to the original.
        postUrl: link.href,
        existingButtons: collectButtonsByKind(footer),
        insertionTarget: footer,
      });
    }
    return posts;
  }

  extractAccounts(): ExtractedAccount[] {
    return extractMisskeyAccounts();
  }

  replaceActionButton(post: ActionTarget, kind: ButtonKind): HTMLElement | null {
    const original = post.existingButtons[kind];
    if (original === undefined) return null;
    return substituteHostButton(original, kind, (copy) => {
      if (kind === "favourite") showHeart(copy);
    });
  }

  /**
   * Fills the heart in, and on Misskey 11 gives it the reaction color as well.
   * Misskey has no look for a note that has been renoted, so
   * other buttons are left to the render mode's own underline. A follow button
   * gets the icon of a followed account.
   */
  setActionButtonActive(button: HTMLElement, active: boolean): void {
    if (extensionButtonKind(button) === "follow") {
      setMisskeyFollowButtonActive(button, active);
      return;
    }
    const drawnHeart = button.querySelector(`svg[${DRAWN_HEART_ATTRIBUTE}]`);
    if (drawnHeart !== null) {
      fillDrawnHeart(drawnHeart, active);
      // Misskey 11's own look for a note the viewer has reacted to: the reaction
      // color.
      button.classList.toggle(FA_REACTED_CLASS, active);
      return;
    }
    const heart = button.querySelector(`i.${HEART_CLASS}, i.${HEART_FILLED_CLASS}`);
    if (!(heart instanceof HTMLElement)) return;
    heart.classList.toggle(HEART_CLASS, !active);
    heart.classList.toggle(HEART_FILLED_CLASS, active);
    heart.style.color = active ? HEART_FILLED_COLOR : "";
  }

  isSubstituteInPlace(post: ActionTarget, kind: ButtonKind, button: HTMLElement): boolean {
    const original = post.existingButtons[kind];
    return original !== undefined && isSubstituteInPlace(original, button);
  }

  restoreActionButtons(post: ActionTarget): void {
    restoreHostButtons(post);
  }
}
