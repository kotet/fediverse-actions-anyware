import type { ExtractedAccount } from "../core";
import { isExtensionButton } from "./host-button-substitution";

/**
 * Reads the video channels PeerTube's web client offers a signed-out visitor to
 * subscribe to, and the subscribe buttons it offers them with.
 *
 * Every subscribe button comes from one component (`my-subscribe-button`). For a
 * signed-out visitor it is a single button opening a menu of ways to subscribe
 * (an account on the instance, a remote account, a feed), which carries nothing
 * naming the channel. A channel is an ActivityPub `Group` that any account can
 * follow, and following it is what subscribing from another server does, so the
 * extension stands in for the button with a follow of the channel.
 *
 * The client shows the component on a channel's page, under the player on a
 * video's page, in the list of an account's channels and among the channels a
 * search finds. The account's page shows it too, to subscribe to every channel
 * of the account at once: following the account is something else, so that one
 * is left alone.
 *
 * Written against the sources of PeerTube's `develop` branch, and checked on
 * peertube.org (9.0.1) and peertube.communecter.org (3.2.1).
 */

/**
 * Selects the button that opens the menu, for a signed-out visitor the only
 * button the component shows outside it. The attribute is the directive's own
 * selector, which Angular leaves on the element; the menu's entries do not have
 * it, and neither does the signed-in visitor's subscribe button.
 */
const SUBSCRIBE_BUTTON_SELECTOR = "my-subscribe-button button[ngbdropdowntoggle]";

/**
 * Matches the path of a channel's pages: `/c/<handle>` since version 4, and
 * `/video-channels/<handle>`, which version 3 had and later ones still answer.
 * The handle is `name` for one of the server's own channels and `name@host` for
 * another server's, with the host in ASCII (`Actor.CREATE_BY_STRING`).
 */
const CHANNEL_PATH_PATTERN = /^\/(?:c|video-channels)\/([^/]+)/;

/** Selects a link to a channel's page, inside one of the components below. */
const CHANNEL_LINK_SELECTOR = 'a[href*="/c/"], a[href*="/video-channels/"]';

/** One place the client draws a subscribe button in. */
interface SubscribeButtonLayout {
  /** Selects, from the button upwards, the element showing the channel it subscribes to. */
  readonly container: string;
  /** Reads the address of the channel `container` shows, `null` if it cannot. */
  readonly acct: (container: Element) => string | null;
}

/**
 * Reads a channel's address out of the URL of its page, with `host` for the
 * domain when the handle names none.
 */
function acctFromChannelUrl(url: URL): string | null {
  const match = CHANNEL_PATH_PATTERN.exec(url.pathname);
  if (match === null) return null;
  let handle: string;
  try {
    handle = decodeURIComponent(match[1] ?? "");
  } catch {
    return null;
  }
  const parts = /^([^\s@]+)(?:@([^\s@/]+))?$/.exec(handle);
  if (parts === null) return null;
  return `${parts[1]}@${parts[2] ?? url.host}`;
}

/**
 * Reads the address of the channel a link inside `container` leads to.
 *
 * A link can lead to another server's page (the search shows channels from a
 * search index that way), whose host is then the channel's own.
 */
function acctFromChannelLink(container: Element): string | null {
  for (const link of container.querySelectorAll(CHANNEL_LINK_SELECTOR)) {
    if (!(link instanceof HTMLAnchorElement)) continue;
    let url: URL;
    try {
      url = new URL(link.href);
    } catch {
      continue;
    }
    const acct = acctFromChannelUrl(url);
    if (acct !== null) return acct;
  }
  return null;
}

const LAYOUTS: readonly SubscribeButtonLayout[] = [
  // A channel's page (`video-channels.component.html`), which draws the button
  // twice, in a row shown on wide screens and in one shown on narrow ones. The
  // page links nowhere to itself, so the channel is read from the location: the
  // client keeps the page when it moves to another channel, and the location is
  // what changes with it.
  {
    container: ".channel-buttons",
    acct: () => acctFromChannelUrl(new URL(location.href)),
  },
  // Under the player of a video's page (`video-watch.component.html`), next to
  // the links to the channel and its account. A channel with the name PeerTube
  // gives an account's first one gets no link of its own there, and is left alone.
  {
    container: ".video-info-channel",
    acct: acctFromChannelLink,
  },
  // A channel in the list of an account's channels
  // (`account-video-channels.component.html`).
  {
    container: "my-account-video-channels .channel",
    acct: acctFromChannelLink,
  },
  // A channel the search found (`search.component.html`).
  {
    container: ".entry.video-channel",
    acct: acctFromChannelLink,
  },
];

/**
 * Extracts every subscribe button on the page that the extension can stand in
 * for, with the address of the channel it subscribes to.
 */
export function extractPeerTubeChannels(): ExtractedAccount[] {
  const accounts: ExtractedAccount[] = [];
  for (const button of document.querySelectorAll(SUBSCRIBE_BUTTON_SELECTOR)) {
    if (!(button instanceof HTMLButtonElement) || isExtensionButton(button)) continue;
    const insertionTarget = button.parentElement;
    if (insertionTarget === null) continue;
    for (const layout of LAYOUTS) {
      const container = button.closest(layout.container);
      if (container === null) continue;
      const acct = layout.acct(container);
      if (acct !== null) {
        accounts.push({ acct, existingButtons: { follow: button }, insertionTarget });
      }
      break;
    }
  }
  return accounts;
}

/**
 * Turns a copy of the subscribe button into a plain button: it no longer opens
 * the host's menu, so it loses the marks of a menu's toggle.
 *
 * The caret is drawn by `.dropdown-toggle::after`, the pseudo-element the
 * extension draws its underline with, whose borders would deform the underline.
 * Without the class, Bootstrap squares the right corners of a button that is not
 * the last in its group (the hidden original follows it), which the client's
 * `last-in-group` rounds again, as on its own signed-in button.
 */
export function neutralizePeerTubeSubscribeButton(copy: HTMLElement): void {
  copy.classList.remove("dropdown-toggle", "dropdown-toggle-split");
  copy.classList.add("last-in-group");
  copy.removeAttribute("ngbdropdowntoggle");
  copy.removeAttribute("aria-expanded");
}

/**
 * Gives a subscribe button the look the client gives its signed-in visitor's
 * button for a channel subscribed to or not (`subscribe-button.component.ts`):
 * filled in the primary colour, and in the secondary one once subscribed.
 *
 * Versions before the `peertube-button` classes (3.x) are left as they look.
 * The words are the render mode's to change.
 */
export function setPeerTubeSubscribeButtonActive(button: HTMLElement, active: boolean): void {
  const classes = button.classList;
  button.setAttribute("aria-pressed", String(active));
  if (!classes.contains("peertube-button")) return;
  classes.toggle("primary-button", !active);
  classes.toggle("secondary-button", active);
}
