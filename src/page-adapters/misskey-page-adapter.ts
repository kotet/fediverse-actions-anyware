import type { ButtonKind, ExtractedPost } from "../core";
import type { ActionButtonReplacer, PageAdapter } from "../core";
import {
  isExtensionButton,
  isSubstituteInPlace,
  restoreHostButtons,
  substituteHostButton,
} from "./host-button-substitution";

/**
 * Selects what Misskey's server writes into the head of every page
 * (`server/web/views/base.tsx`). Operators cannot change the value: the name of
 * the instance goes into `og:site_name` instead.
 */
const APPLICATION_NAME_SELECTOR = 'meta[name="application-name"][content="Misskey"]';

/**
 * Key under which Misskey's client keeps the signed-in account in the page's
 * `localStorage`. The client takes the viewer from nothing else (`i.ts`).
 */
const ACCOUNT_STORAGE_KEY = "account";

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

function collectButtonsByKind(
  actionBar: HTMLElement,
): Readonly<Partial<Record<ButtonKind, HTMLElement>>> {
  const result: Partial<Record<ButtonKind, HTMLElement>> = {};
  // Children only: on a note's own page the footer also holds the list of
  // reactions, which are buttons as well.
  for (const button of actionBar.children) {
    if (!(button instanceof HTMLButtonElement)) continue;
    if (isExtensionButton(button)) continue;
    const icon = button.querySelector("i.ti");
    if (!icon) continue;
    for (const cls of icon.classList) {
      const kind = ICON_CLASS_TO_BUTTON_KIND.get(cls);
      if (kind !== undefined) {
        result[kind] = button;
        break;
      }
    }
  }
  return result;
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
  if (icon === null) return;
  icon.className = `ti ${HEART_CLASS}`;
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
 * branches, and checked on misskey.io (2026.7.0-io.4a).
 *
 * There is no bookmark button to replace, so notes here get none.
 */
export class MisskeyPageAdapter implements PageAdapter, ActionButtonReplacer {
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
        this.signedIn = Boolean(localStorage.getItem(ACCOUNT_STORAGE_KEY));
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
      const footer = article.querySelector("footer");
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

  replaceActionButton(post: ExtractedPost, kind: ButtonKind): HTMLElement | null {
    const original = post.existingButtons[kind];
    if (original === undefined) return null;
    return substituteHostButton(original, kind, (copy) => {
      if (kind === "favourite") showHeart(copy);
    });
  }

  /**
   * Fills the heart in. Misskey has no look for a note that has been renoted, so
   * other buttons are left to the render mode's own underline.
   */
  setActionButtonActive(button: HTMLElement, active: boolean): void {
    const heart = button.querySelector(`i.${HEART_CLASS}, i.${HEART_FILLED_CLASS}`);
    if (!(heart instanceof HTMLElement)) return;
    heart.classList.toggle(HEART_CLASS, !active);
    heart.classList.toggle(HEART_FILLED_CLASS, active);
    heart.style.color = active ? HEART_FILLED_COLOR : "";
  }

  isSubstituteInPlace(post: ExtractedPost, kind: ButtonKind, button: HTMLElement): boolean {
    const original = post.existingButtons[kind];
    return original !== undefined && isSubstituteInPlace(original, button);
  }

  restoreActionButtons(post: ExtractedPost): void {
    restoreHostButtons(post);
  }
}
