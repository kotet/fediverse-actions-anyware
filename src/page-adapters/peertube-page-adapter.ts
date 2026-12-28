import type { ButtonKind, ExtractedPost } from "../core";
import type { ActionButtonReplacer, PageAdapter } from "../core";
import {
  isExtensionButton,
  isSubstituteInPlace,
  restoreHostButtons,
  substituteHostButton,
} from "./host-button-substitution";

/**
 * Selects what PeerTube's client writes into the head of every page
 * (`client/src/index.html`), which the server delivers as is. Operators cannot
 * change the value: the name of the instance goes into `og:site_name` instead.
 */
const PLATFORM_SELECTOR = 'meta[property="og:platform"][content="PeerTube"]';

/**
 * Key under which PeerTube's client keeps the signed-in user's access token in the
 * page's `localStorage` (`root-helpers/users/user-local-storage-keys.ts`). The
 * client's own OAuth client id and secret are kept there too, signed in or not,
 * so they tell nothing.
 */
const ACCESS_TOKEN_STORAGE_KEY = "access_token";

/**
 * Selects the action bar under the player of a video's page. Since version 4 it
 * sits inside a component of its own (`my-action-buttons`), which versions 2
 * and 3 did not have, but its class has stayed the same.
 */
const ACTION_BAR_SELECTOR = ".video-actions-rates";

/** Selects the like button in the action bar. */
const LIKE_BUTTON_SELECTOR = "button.action-button-like";

/** Class PeerTube puts on the like button while the viewer likes the video. */
const ACTIVATED_CLASS = "activated";

/**
 * Matches the path of a video's own page: `/w/<id>` and the older
 * `/videos/watch/<id>`, which still works. A playlist being played is at
 * `/w/p/<id>` (formerly `/videos/watch/playlist/<id>`), whose URL names the
 * playlist rather than the video, so it is left out.
 */
const VIDEO_PATH_PATTERN = /^\/(?:w|videos\/watch)\/(?!p\/|playlist\/)[^/]+$/;

/**
 * The URL of the video the page is showing, or `null` when the page shows none
 * this adapter can name.
 *
 * Read from the location rather than from the markup, because PeerTube's client
 * keeps the whole watch page, `og:url` included, when it moves to another video:
 * only the location and the contents change. The query (a start time, a playlist
 * position) is dropped, as it does not name another video.
 */
function currentVideoUrl(): string | null {
  if (!VIDEO_PATH_PATTERN.test(location.pathname)) return null;
  return `${location.origin}${location.pathname}`;
}

/** What a substitute was made from, for {@link PeerTubePageAdapter.isSubstituteInPlace}. */
interface SubstituteOrigin {
  readonly postUrl: string;
  /** The host button's text, its count of likes, when the copy was made. */
  readonly hostText: string;
}

/**
 * Page adapter for PeerTube's web client.
 *
 * Covers the page of a single video, the only one with a like button. Comments
 * have no such button, and a playlist being played is not covered (see
 * {@link VIDEO_PATH_PATTERN}).
 *
 * The like button stands for favouriting: a favourite reaches PeerTube as an
 * ActivityPub `Like`, which it counts as a like of the video. Nothing else in the
 * action bar has a counterpart among the extension's actions, so only that button
 * is replaced.
 *
 * Written against the sources of PeerTube's `develop` branch, and checked on
 * peertube.org (9.0.1), video.retroedge.tech (5.2.1), hpstube.fr (4.2.2) and
 * peertube.communecter.org (3.2.1). The like button has kept its markup since
 * video.veloma.org's 2.3.0.
 */
export class PeerTubePageAdapter implements PageAdapter, ActionButtonReplacer {
  private signedIn: boolean | undefined;

  /**
   * The video and count each substitute was made for. Kept here because PeerTube
   * reuses the same action bar, and the same like button, for the next video it
   * shows, so a substitute still in place may stand for a video no longer shown.
   */
  private readonly substituteOrigins = new WeakMap<HTMLElement, SubstituteOrigin>();

  isSupportedPage(): boolean {
    return document.querySelector(PLATFORM_SELECTOR) !== null;
  }

  /**
   * Read once and kept, as the client does: it reads the token when it starts,
   * so signing in from another tab leaves this page signed out until it is
   * reloaded.
   */
  hasSignedInSession(): boolean {
    if (this.signedIn === undefined) {
      try {
        this.signedIn = Boolean(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY));
      } catch {
        // The browser can be set to deny a site its storage, and then the client
        // has nowhere to keep a token either.
        this.signedIn = false;
      }
    }
    return this.signedIn;
  }

  extractPosts(): ExtractedPost[] {
    const postUrl = currentVideoUrl();
    if (postUrl === null) return [];
    const actionBar = document.querySelector(ACTION_BAR_SELECTOR);
    if (!(actionBar instanceof HTMLElement)) return [];
    const existingButtons: Partial<Record<ButtonKind, HTMLElement>> = {};
    const like = findHostLikeButton(actionBar);
    if (like !== null) existingButtons.favourite = like;
    return [{ postUrl, existingButtons, insertionTarget: actionBar }];
  }

  replaceActionButton(post: ExtractedPost, kind: ButtonKind): HTMLElement | null {
    const original = post.existingButtons[kind];
    if (original === undefined) return null;
    const substitute = substituteHostButton(original, kind, (copy) => {
      // The copy says nothing about whether the home account likes the video, so
      // it starts out as not liked whatever the host showed.
      showLiked(copy, false);
    });
    if (substitute !== null) {
      this.substituteOrigins.set(substitute, {
        postUrl: post.postUrl,
        hostText: original.textContent ?? "",
      });
    }
    return substitute;
  }

  /** Gives the button the look PeerTube gives a video the viewer likes. */
  setActionButtonActive(button: HTMLElement, active: boolean): void {
    showLiked(button, active);
  }

  /**
   * Also requires the page to show the video, and the host button the count, the
   * substitute was made for: moving to another video changes both without
   * replacing the button.
   */
  isSubstituteInPlace(post: ExtractedPost, kind: ButtonKind, button: HTMLElement): boolean {
    const original = post.existingButtons[kind];
    if (original === undefined || !isSubstituteInPlace(original, button)) return false;
    const origin = this.substituteOrigins.get(button);
    return (
      origin !== undefined &&
      origin.postUrl === post.postUrl &&
      origin.hostText === (original.textContent ?? "")
    );
  }

  restoreActionButtons(post: ExtractedPost): void {
    restoreHostButtons(post);
  }
}

/**
 * Finds the host's like button, passing over a substitute placed in front of it,
 * which is a copy and matches as well.
 */
function findHostLikeButton(actionBar: HTMLElement): HTMLElement | null {
  for (const button of actionBar.querySelectorAll(LIKE_BUTTON_SELECTOR)) {
    if (button instanceof HTMLElement && !isExtensionButton(button)) return button;
  }
  return null;
}

function showLiked(button: HTMLElement, liked: boolean): void {
  button.classList.toggle(ACTIVATED_CLASS, liked);
  button.setAttribute("aria-pressed", String(liked));
}
