import type { ActionTarget, ButtonKind, ExtractedAccount, ExtractedPost } from "../core";
import type { AccountExtractor, ActionButtonReplacer, PageAdapter } from "../core";
import { extractMastodonAccounts } from "./mastodon-account-follow";
import {
  extensionButtonKind,
  isExtensionButton,
  isSubstituteInPlace,
  restoreHostButtons,
  substituteHostButton,
} from "./host-button-substitution";
import {
  initialStateHasSignedInViewer,
  initialStateLocalDomain,
} from "./mastodon-initial-state";
import {
  extractV5Posts,
  isV5Button,
  neutralizeV5Button,
  setV5ButtonActive,
} from "./mastodon-v5-status";

const ICON_CLASS_TO_BUTTON_KIND: ReadonlyMap<string, ButtonKind> = new Map([
  ["icon-reply", "reply"],
  ["icon-retweet", "boost"],
  ["icon-star", "favourite"],
  ["icon-bookmark", "bookmark"],
  ["icon-ellipsis-h", "more"],
]);

/** Attributes Mastodon uses to disable a button, which a usable copy must not carry. */
const DISABLING_ATTRIBUTES: readonly string[] = ["disabled", "aria-disabled"];

/** Class Mastodon adds to a button it has disabled, e.g. bookmark for anonymous viewers. */
const DISABLED_CLASS = "disabled";

/**
 * Class Mastodon puts on an icon button whose action is in effect on the post.
 *
 * Its own client sets it the same way for every action (`icon-button.tsx` builds
 * the class list from an `active` prop), and the color that follows comes from the
 * stylesheet alone (`.icon-button.star-icon.active`, `.bookmark-icon.active`, and
 * `.icon-button.active` for the rest), so a substituted button carrying the class
 * takes on the client's own look with nothing else to copy.
 */
const ACTIVE_CLASS = "active";

function collectButtonsByKind(
  actionBar: HTMLElement,
): Readonly<Partial<Record<ButtonKind, HTMLElement>>> {
  const result: Partial<Record<ButtonKind, HTMLElement>> = {};
  for (const button of actionBar.querySelectorAll("button")) {
    if (!(button instanceof HTMLElement)) continue;
    if (isExtensionButton(button)) continue;
    const svg = button.querySelector("svg");
    if (!svg) continue;
    for (const cls of svg.classList) {
      const kind = ICON_CLASS_TO_BUTTON_KIND.get(cls);
      if (kind !== undefined) {
        result[kind] = button;
        break;
      }
    }
  }
  return result;
}

/** Strips the host's disabled state and identity from a copied button. */
function neutralizeHostButton(button: HTMLElement): void {
  // Mastodon disables buttons that an anonymous viewer cannot use, via both the
  // attribute and a class. The copy acts through the home account instead, so
  // every trace of that disabled state has to go.
  for (const attribute of DISABLING_ATTRIBUTES) {
    button.removeAttribute(attribute);
  }
  button.classList.remove(DISABLED_CLASS);
  if (button instanceof HTMLButtonElement) {
    button.disabled = false;
  }
  // A visitor logged in to the target instance sees its own buttons marked for the
  // actions it has taken there. The copy acts as the home account, whose state is
  // a different one, so it starts out unmarked either way.
  button.classList.remove(ACTIVE_CLASS);
  // The copy would otherwise duplicate the host's id.
  button.removeAttribute("id");
}

/**
 * Page adapter for the standard Mastodon web client, which Mastodon 4.x serves to
 * signed-out visitors as well.
 *
 * Targets individual status pages (e.g. `/@user/123`) which display
 * one detailed status followed by thread replies.
 *
 * Supports action button replacement: Mastodon's buttons carry their icon as
 * inline SVG, so cloning one reproduces the host's appearance exactly.
 *
 * Mastodon 5 rewrote the post component with markup of its own, handled in
 * `mastodon-v5-status.ts`. Both mount on `#mastodon`, and which markup a page
 * carries is told apart post by post rather than by the version the server
 * reports in its boot payload, since a server can serve a version string of its
 * own that says nothing about which client it runs.
 *
 * Also extracts the accounts the client offers to follow (profile headers, hover
 * cards, account lists, the directory), whose follow buttons are substituted the
 * same way. The client gives a followed account's button another label and,
 * from 4.3 on, another variant of its button style; the label is the render
 * mode's to change, and the style is left as the host drew it, since what the
 * button's classes mean differs from one version to the next.
 */
export class MastodonPageAdapter
  implements PageAdapter, ActionButtonReplacer, AccountExtractor
{
  isSupportedPage(): boolean {
    return document.querySelector("#mastodon") !== null;
  }

  hasSignedInSession(): boolean {
    return initialStateHasSignedInViewer();
  }

  extractPosts(): ExtractedPost[] {
    const posts: ExtractedPost[] = [];

    // Main (detailed) status: appears once at the top of a status page.
    const detailedWrapper = document.querySelector(".detailed-status__wrapper");
    if (detailedWrapper instanceof HTMLElement) {
      const urlLink = detailedWrapper.querySelector(".detailed-status__datetime");
      const actionBar = detailedWrapper.querySelector(".detailed-status__action-bar");
      if (urlLink instanceof HTMLAnchorElement && actionBar instanceof HTMLElement) {
        posts.push({
          postUrl: urlLink.href,
          existingButtons: collectButtonsByKind(actionBar),
          insertionTarget: actionBar,
        });
      }
    }

    // Thread / reply statuses listed below the detailed status.
    for (const wrapper of document.querySelectorAll(".status__wrapper")) {
      const urlLink = wrapper.querySelector(".status__relative-time");
      const actionBar = wrapper.querySelector(".status__action-bar");
      if (urlLink instanceof HTMLAnchorElement && actionBar instanceof HTMLElement) {
        posts.push({
          postUrl: urlLink.href,
          existingButtons: collectButtonsByKind(actionBar),
          insertionTarget: actionBar,
        });
      }
    }

    posts.push(...extractV5Posts());

    return posts;
  }

  extractAccounts(): ExtractedAccount[] {
    return extractMastodonAccounts(initialStateLocalDomain());
  }

  replaceActionButton(post: ActionTarget, kind: ButtonKind): HTMLElement | null {
    const original = post.existingButtons[kind];
    if (original === undefined) return null;
    return substituteHostButton(
      original,
      kind,
      isV5Button(original) ? neutralizeV5Button : neutralizeHostButton,
    );
  }

  setActionButtonActive(button: HTMLElement, active: boolean): void {
    // See the class doc: a follow button's look is left to the render mode.
    if (extensionButtonKind(button) === "follow") return;
    if (isV5Button(button)) {
      setV5ButtonActive(button, active);
      return;
    }
    button.classList.toggle(ACTIVE_CLASS, active);
  }

  isSubstituteInPlace(post: ActionTarget, kind: ButtonKind, button: HTMLElement): boolean {
    const original = post.existingButtons[kind];
    return original !== undefined && isSubstituteInPlace(original, button);
  }

  restoreActionButtons(post: ActionTarget): void {
    restoreHostButtons(post);
  }
}
