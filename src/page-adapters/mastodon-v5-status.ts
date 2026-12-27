import type { ButtonKind, ExtractedPost } from "../core";
import { isExtensionButton } from "./host-button-substitution";

/**
 * Markup of the post component Mastodon 5 rewrote (`components/status/`), as
 * checked against the v5.0.4 source and the live mastodon.social.
 *
 * The client's CSS modules are named after their source path, not hashed
 * (`generateScopedName` in `vite.config.mts` builds `_<dir>_<dir>__<class>`), so
 * the class names below stay the same across builds and instances as long as
 * the files keep their place.
 */

/**
 * Selector for the root of a rendered post. `data-variant` is set on every post
 * the component renders ("page" for the detailed one, "thread" for replies,
 * "feed" in timelines), and no earlier client writes it.
 */
const POST_SELECTOR = "article[data-variant]";

/** Action bar of a post (`classes.actions` in `components/status/styles.module.scss`). */
const ACTION_BAR_SELECTOR = "._comp_status__actions";

/**
 * Link to the post on the page's own instance, in the post's own header
 * (`classes.date` in `components/status/header.module.scss`). Its `href` is
 * `/@acct/id` (`statusLink` in `components/status/utils.ts`), and for a boost it
 * points to the boosted post, whose header the boost shows.
 */
const DATE_LINK_SELECTOR = ":scope > header a._comp_status_header__date";

/**
 * Class of the heart icon the like button carries, active or not
 * (`components/status/like_burst_icon.tsx`). Used to check that the buttons are
 * where {@link collectButtonsByKind} expects them.
 */
const LIKE_ICON_CLASS = "_comp_status_like_burst_icon__likeBurstIcon";

/**
 * Attributes that tie a copy to the host's state or to its other elements, none
 * of which the copy can honor.
 *
 * - `disabled`, `aria-disabled`: the host's disabled state, for actions an
 *   anonymous viewer cannot take. The copy acts through the home account.
 * - `id`: menu triggers carry one, which the copy would duplicate.
 * - `aria-haspopup`, `aria-expanded`: the boost button opens a boost-or-quote
 *   menu. The copy opens nothing.
 * - `aria-labelledby`: points to the host's label, and would override the
 *   `aria-label` the render mode writes to describe the action's state.
 * - `data-like-burst`: starts the like animation, which is the host's own
 *   response to its own click.
 */
const HOST_TIED_ATTRIBUTES: readonly string[] = [
  "disabled",
  "aria-disabled",
  "id",
  "aria-haspopup",
  "aria-expanded",
  "aria-labelledby",
  "data-like-burst",
];

/** Class that spins the boost icon once the host has boosted (`classes.boostSpin`). */
const BOOST_SPIN_CLASS = "_comp_status__boostSpin";

/**
 * Attribute the client's toggle buttons use for an action in effect on the post.
 * The button's stylesheet colors a button carrying `"true"` (`components/button/
 * styles.module.scss`), so a copy marked with it takes on the client's own look.
 */
const PRESSED_ATTRIBUTE = "aria-pressed";

/**
 * Sorts the buttons of an action bar by the action they serve, or returns `null`
 * when they are not laid out as expected.
 *
 * The buttons carry nothing that names their action other than localized labels
 * and icon paths, so they are told apart by position, which `StatusActionBar`
 * (`components/status/action_bar.tsx`) fixes as: reply, boost, like, copy URL
 * (public posts only), bookmark, more. Counting the last two from the end keeps
 * the optional copy button out of the way.
 */
function collectButtonsByKind(
  actionBar: HTMLElement,
): Partial<Record<ButtonKind, HTMLElement>> | null {
  const buttons = [...actionBar.querySelectorAll(":scope > button")].filter(
    (button): button is HTMLElement =>
      button instanceof HTMLElement && !isExtensionButton(button),
  );
  if (buttons.length !== 5 && buttons.length !== 6) return null;
  const [reply, boost, favourite] = buttons;
  // The one button with an icon of its own: if it has moved, so may the rest.
  if (!favourite?.querySelector(`svg.${LIKE_ICON_CLASS}`)) return null;
  return {
    reply,
    boost,
    favourite,
    bookmark: buttons.at(-2),
    more: buttons.at(-1),
  };
}

/** Extracts the posts the Mastodon 5 client has rendered. */
export function extractV5Posts(): ExtractedPost[] {
  const posts: ExtractedPost[] = [];
  for (const article of document.querySelectorAll(POST_SELECTOR)) {
    // Posts scrolled out of view are rendered as bare text with no action bar.
    const actionBar = article.querySelector(ACTION_BAR_SELECTOR);
    const dateLink = article.querySelector(DATE_LINK_SELECTOR);
    if (!(actionBar instanceof HTMLElement) || !(dateLink instanceof HTMLAnchorElement)) {
      continue;
    }
    // A post nested in this one (a quote) has an article of its own.
    if (actionBar.closest(POST_SELECTOR) !== article) continue;
    const existingButtons = collectButtonsByKind(actionBar);
    if (existingButtons === null) continue;
    posts.push({ postUrl: dateLink.href, existingButtons, insertionTarget: actionBar });
  }
  return posts;
}

/** Whether `button` belongs to a post the Mastodon 5 client rendered. */
export function isV5Button(button: HTMLElement): boolean {
  return button.closest(POST_SELECTOR) !== null;
}

/** Strips the host's state and identity from a copied button. */
export function neutralizeV5Button(button: HTMLElement): void {
  for (const attribute of HOST_TIED_ATTRIBUTES) {
    button.removeAttribute(attribute);
  }
  if (button instanceof HTMLButtonElement) {
    button.disabled = false;
  }
  button.classList.remove(BOOST_SPIN_CLASS);
  // A visitor logged in to the target instance sees its own actions marked. The
  // copy acts as the home account, so it starts out unmarked either way.
  if (button.hasAttribute(PRESSED_ATTRIBUTE)) {
    button.setAttribute(PRESSED_ATTRIBUTE, "false");
  }
}

/**
 * Marks a copied button with the client's own look for an action in effect.
 *
 * Only the client's toggle buttons carry the attribute. The reply button is a
 * plain one, and giving it the attribute would announce it as a toggle.
 */
export function setV5ButtonActive(button: HTMLElement, active: boolean): void {
  if (!button.hasAttribute(PRESSED_ATTRIBUTE)) return;
  button.setAttribute(PRESSED_ATTRIBUTE, String(active));
}
