import type { ExtractedAccount } from "../core";
import { isExtensionButton } from "./host-button-substitution";

/**
 * Reads the accounts the Mastodon web client offers to follow, and the follow
 * buttons it offers them with.
 *
 * Every follow button the client draws comes from one component
 * (`components/follow_button.tsx` from 4.3 on) that carries nothing naming the
 * account it follows, so each place it is drawn in is described here by the
 * element holding the account it belongs to and by where that element names the
 * account.
 */

/** One place the client draws a follow button in. */
interface FollowButtonLayout {
  /** Selects the follow button. Matching it says nothing yet about whose it is. */
  readonly button: string;
  /** Selects, from the button upwards, the element showing the account it follows. */
  readonly container: string;
  /** Reads the address of the account `container` shows, `null` if it cannot. */
  readonly acct: (container: Element, localDomain: string) => string | null;
}

/**
 * Reads an account's address out of the path of a link to its profile on the
 * page's own server: `/@username` for one of the server's own accounts, and
 * `/@username@domain` for one of another server.
 *
 * The client links every account it shows this way (`/@${account.acct}`), and
 * the address the server writes into `acct` is the one it found the account
 * under, so it is good for resolving the account elsewhere.
 *
 * @param localDomain The domain the page's server addresses its own accounts
 *   under, appended to an address that has none.
 */
export function acctFromProfileLink(
  link: Element | null,
  localDomain: string,
): string | null {
  if (!(link instanceof HTMLAnchorElement)) return null;
  let url: URL;
  try {
    url = new URL(link.href);
  } catch {
    return null;
  }
  // A link to another site says nothing about how this server names the account.
  if (url.origin !== location.origin) return null;
  const match = /^\/@([^/@]+)(?:@([^/@]+))?\/?$/.exec(url.pathname);
  if (match === null) return null;
  const username = decodeURIComponent(match[1] ?? "");
  const domain = match[2] === undefined ? localDomain : decodeURIComponent(match[2]);
  return `${username}@${domain}`;
}

/**
 * Reads an account's address out of the handle the page shows for it, such as
 * `@username@domain`.
 *
 * @param localDomain Appended to a handle that names no domain.
 */
export function acctFromHandleText(
  element: Element | null,
  localDomain: string,
): string | null {
  const text = element?.textContent?.trim() ?? "";
  const match = /^@?([^\s@]+)(?:@([^\s@]+))?/.exec(text);
  if (match === null) return null;
  return `${match[1]}@${match[2] ?? localDomain}`;
}

/** Marks of a button that is not a follow button even where one is expected. */
const NOT_A_FOLLOW_BUTTON = [
  // Icon-only buttons next to it: a menu, a bell, a share button.
  ".icon-button",
  "._comp_button__iconOnly",
  "[aria-haspopup]",
  "[aria-expanded]",
].join(", ");

const LAYOUTS: readonly FollowButtonLayout[] = [
  // The profile header, from 4.5 on (`components/account_header/`). The client
  // draws its buttons twice, in a row shown on wide screens and in one shown on
  // narrow ones, and the handle once for both.
  {
    button: "button._comp_account_header__followButton",
    container: "._comp_account_header__barWrapper",
    acct: (container, localDomain) =>
      acctFromHandleText(
        container.querySelector("._comp_account_header__handleHelpButton"),
        localDomain,
      ),
  },
  // The profile header before that (`features/account/components/header.jsx` in
  // 4.2, `features/account_timeline/components/account_header.tsx` in 4.4). The
  // handle is written as `@username` with the domain in a span of its own (4.4)
  // or as the full address (4.2), and reads the same either way.
  {
    button: ".account__header__tabs__buttons > button.button",
    container: ".account__header",
    acct: (container, localDomain) =>
      acctFromHandleText(
        container.querySelector(".account__header__tabs__name small > span"),
        localDomain,
      ),
  },
  // The card shown while hovering over an account's name, from 4.3 on.
  {
    button: ".hover-card > button",
    container: ".hover-card",
    acct: (container, localDomain) =>
      acctFromProfileLink(container.querySelector("a.hover-card__name"), localDomain),
  },
  // A row of an account list, such as a profile's followers, from 4.5 on
  // (`components/account_list_item/`).
  {
    button: "._comp_account_list_item__button button",
    container: "._comp_account_list_item__wrapper",
    acct: (container, localDomain) =>
      acctFromProfileLink(container.querySelector("a[href*='/@']"), localDomain),
  },
  // A row of the older account component (`components/account/`), such as a
  // search result.
  {
    button: ".account__relationship > button",
    container: ".account",
    acct: (container, localDomain) =>
      acctFromProfileLink(container.querySelector("a.account__display-name"), localDomain),
  },
  // A card of the profile directory (`features/directory/components/account_card.tsx`).
  {
    button: ".account-card__actions__button button",
    container: ".account-card",
    acct: (container, localDomain) =>
      acctFromProfileLink(container.querySelector("a.account-card__permalink"), localDomain),
  },
];

/**
 * Whether `button` is a follow button the extension can stand in for.
 *
 * A disabled one is left to the host: the client disables it for an account that
 * moved or was suspended, which the home instance would refuse to follow too.
 */
function isUsableFollowButton(button: Element): button is HTMLElement {
  return (
    button instanceof HTMLElement &&
    !isExtensionButton(button) &&
    !button.matches(NOT_A_FOLLOW_BUTTON) &&
    !(button instanceof HTMLButtonElement && button.disabled) &&
    (button.textContent ?? "").trim() !== ""
  );
}

/**
 * Extracts every follow button on the page that the extension can stand in for,
 * with the account it follows.
 *
 * @param localDomain The domain the page's server addresses its own accounts under.
 */
export function extractMastodonAccounts(localDomain: string): ExtractedAccount[] {
  const accounts: ExtractedAccount[] = [];
  for (const layout of LAYOUTS) {
    for (const button of document.querySelectorAll(layout.button)) {
      if (!isUsableFollowButton(button)) continue;
      const container = button.closest(layout.container);
      const insertionTarget = button.parentElement;
      if (container === null || insertionTarget === null) continue;
      const acct = layout.acct(container, localDomain);
      if (acct === null) continue;
      accounts.push({ acct, existingButtons: { follow: button }, insertionTarget });
    }
  }
  return accounts;
}
