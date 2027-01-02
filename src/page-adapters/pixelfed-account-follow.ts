import type { ExtractedAccount } from "../core";
import { isExtensionButton } from "./host-button-substitution";
import { acctFromHandleText, acctFromProfileLink } from "./mastodon-account-follow";

/**
 * Reads the accounts Pixelfed's web client offers a signed-out visitor to
 * follow, and the follow buttons it offers them with.
 *
 * Every follow button comes from one component (`FollowButton.vue`), which
 * carries nothing naming the account. A signed-out visitor is shown it in the
 * profile header, in the header of a post, in the card shown while hovering
 * over an account's name, and among the members of a starter kit. The lists of
 * followers and of those who liked a post show it to a signed-in viewer alone.
 *
 * Written against the sources of Pixelfed's `dev` branch, and checked on
 * pixelfed.social.
 */

/**
 * The words the client labels a follow button with in each state
 * (`composables/useFollow.ts`), in English whatever the language of the page.
 * Other buttons carry `aria-pressed` as well (the tag filters of the starter
 * kits' page), so the label is what tells a follow button apart.
 */
const FOLLOW_LABELS: ReadonlySet<string> = new Set(["Follow", "Following", "Requested"]);

/** One place the client draws a follow button in. */
interface FollowButtonLayout {
  /** Selects the follow button, together with {@link isUsableFollowButton}. */
  readonly button: string;
  /** Selects, from the button upwards, the element showing the account it follows. */
  readonly container: string;
  /** Reads the address of the account `container` shows, `null` if it cannot. */
  readonly acct: (container: Element, localDomain: string) => string | null;
}

/**
 * Completes an `acct` as the client has it, `username` for one of the server's
 * own accounts and `username@domain` for another server's, into an address.
 */
function fullAcct(acct: string | null | undefined, localDomain: string): string | null {
  const match = /^([^\s@]+)(?:@([^\s@]+))?$/.exec(acct?.trim() ?? "");
  if (match === null) return null;
  return `${match[1]}@${match[2] ?? localDomain}`;
}

const LAYOUTS: readonly FollowButtonLayout[] = [
  // The profile header, in each of its layouts (`components/profile/Header*.vue`).
  // Its handle is `@acct` (`ProfileName.vue`), the first thing under the name.
  {
    button: "header[data-hero-detail] button[aria-pressed]",
    container: "header[data-hero-detail]",
    acct: (container, localDomain) =>
      acctFromHandleText(container.querySelector("h1 + p > span:first-child"), localDomain),
  },
  // The header of a post (`PostDetailHeader.vue`), whose link to the author
  // carries the author's `acct`.
  {
    button: "header[data-post-header] > button[aria-pressed]",
    container: "header[data-post-header]",
    acct: (container, localDomain) =>
      fullAcct(
        container.querySelector("a[data-account-hover][data-acct]")?.getAttribute("data-acct"),
        localDomain,
      ),
  },
  // The card shown while hovering over an account's name (`profile/AccountCard.vue`).
  // A card of an account that moved links to the account it moved to first; the
  // home instance would follow that one rather than the one shown, so such a card
  // is left alone.
  {
    button: "[data-account-card] button[aria-pressed]",
    container: "[data-account-card]",
    acct: (container, localDomain) =>
      container.querySelector("[data-account-card-moved]") === null
        ? acctFromProfileLink(container.querySelector("a[href^='/@']"), localDomain)
        : null,
  },
  // A member of a starter kit, as a card or a row (`KitMemberCard.vue`,
  // `KitMemberRow.vue`).
  {
    button: "[data-kit-member] button[aria-pressed]",
    container: "[data-kit-member]",
    acct: (container, localDomain) =>
      acctFromProfileLink(container.querySelector("a[href^='/@']"), localDomain),
  },
];

/** Whether `button` is a follow button the extension can stand in for. */
function isUsableFollowButton(button: Element): button is HTMLButtonElement {
  return (
    button instanceof HTMLButtonElement &&
    !isExtensionButton(button) &&
    FOLLOW_LABELS.has(button.textContent?.trim() ?? "")
  );
}

/**
 * Extracts every follow button on the page that the extension can stand in for,
 * with the account it follows.
 *
 * @param localDomain The domain the page's server addresses its own accounts under.
 */
export function extractPixelfedAccounts(localDomain: string): ExtractedAccount[] {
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

/**
 * Gives a follow button the look the client gives one for an account followed
 * or not (`FollowButton.vue`), in whichever of its three variants it is.
 *
 * The words are the render mode's to change.
 */
export function setPixelfedFollowButtonActive(button: HTMLElement, active: boolean): void {
  const classes = button.classList;
  button.setAttribute("aria-pressed", String(active));
  if (classes.contains("text-accent") || classes.contains("text-mute")) {
    // Text: an accent colour, muted once followed.
    classes.toggle("text-accent", !active);
    classes.toggle("text-mute", active);
    return;
  }
  // Pill and small: filled, outlined once followed. The pill (in the profile
  // header) is outlined in the ink colour, the small one in the line colour.
  classes.toggle("bg-ink", !active);
  classes.toggle("text-bg", !active);
  classes.toggle("border-[1.5px]", active);
  classes.toggle(classes.contains("h-touch") ? "border-ink" : "border-line", active);
}
