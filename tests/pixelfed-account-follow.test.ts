// @vitest-environment-options {"url": "https://pixelfed.social"}
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtractedAccount } from "../src/core";
import { PixelfedPageAdapter } from "../src/page-adapters";
import {
  PIXELFED_KIT_PAGE,
  PIXELFED_POST_HEADER,
  pixelfedAccountHoverCard,
  pixelfedApp,
  pixelfedPostPage,
  pixelfedProfileHeader,
} from "./fixtures/pixelfed-markup";

/** Puts the page in place, the mount point naming `domain` as the server's. */
function serve(contents: string, domain = "pixelfed.social"): void {
  document.body.innerHTML = pixelfedApp(true, contents).replace(
    'data-domain="pixelfed.social"',
    `data-domain="${domain}"`,
  );
}

function extract(): ExtractedAccount[] {
  return new PixelfedPageAdapter().extractAccounts();
}

function only(accounts: ExtractedAccount[]): ExtractedAccount {
  expect(accounts).toHaveLength(1);
  const [account] = accounts;
  if (account === undefined) throw new Error("no account was extracted");
  return account;
}

describe("PixelfedPageAdapter.extractAccounts", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("extracts the profile header's follow button by the handle, not a link in the bio", () => {
    serve(pixelfedProfileHeader());
    const account = only(extract());
    expect(account.acct).toBe("arcturus@pixelfed.social");
    expect(account.existingButtons.follow?.textContent).toBe("Follow");
  });

  it("keeps the domain a profile of another server's account names", () => {
    serve(pixelfedProfileHeader("bluejay@ohai.social"));
    expect(only(extract()).acct).toBe("bluejay@ohai.social");
  });

  it("addresses the server's own accounts under the domain the server names", () => {
    serve(pixelfedProfileHeader(), "example.com");
    expect(only(extract()).acct).toBe("arcturus@example.com");
  });

  it("extracts the follow button of a post's header, not its action buttons", () => {
    serve(PIXELFED_POST_HEADER + pixelfedPostPage());
    const account = only(extract());
    expect(account.acct).toBe("arcturus@pixelfed.social");
    expect(account.insertionTarget.hasAttribute("data-post-header")).toBe(true);
  });

  it("extracts the follow button of the card shown on hover", () => {
    serve("");
    document.body.insertAdjacentHTML("beforeend", pixelfedAccountHoverCard());
    expect(only(extract()).acct).toBe("arcturus@pixelfed.social");
  });

  it("leaves alone the card of an account that moved", () => {
    serve("");
    document.body.insertAdjacentHTML(
      "beforeend",
      pixelfedAccountHoverCard("arcturus", "arcturus@mastodon.social"),
    );
    expect(extract()).toEqual([]);
  });

  it("extracts each member of a starter kit, passing over the tag filters", () => {
    serve(PIXELFED_KIT_PAGE);
    expect(extract().map((account) => account.acct)).toEqual([
      "ShoulderSeason@pixelfed.social",
      "bluejay@ohai.social",
    ]);
  });
});

describe("PixelfedPageAdapter on a substituted follow button", () => {
  /** Substitutes the only follow button of `contents`, and returns the adapter with it. */
  function substitute(contents: string): [PixelfedPageAdapter, HTMLElement, ExtractedAccount] {
    serve("");
    document.body.insertAdjacentHTML("beforeend", contents);
    const adapter = new PixelfedPageAdapter();
    const account = only(adapter.extractAccounts());
    const button = adapter.replaceActionButton(account, "follow");
    if (button === null) throw new Error("nothing was substituted");
    return [adapter, button, account];
  }

  it.each([
    ["pill of the profile header", pixelfedProfileHeader(), ["border-[1.5px]", "border-ink"], ["bg-ink", "text-bg"]],
    ["small button of the hover card", pixelfedAccountHoverCard(), ["border-[1.5px]", "border-line"], ["bg-ink", "text-bg"]],
    ["text button of a post's header", PIXELFED_POST_HEADER, ["text-mute"], ["text-accent"]],
  ])("gives the %s the look of the state", (_, contents, followed, notFollowed) => {
    const [adapter, button, account] = substitute(contents);
    const has = (names: readonly string[]): boolean =>
      names.every((name) => button.classList.contains(name));
    const hasNone = (names: readonly string[]): boolean =>
      names.every((name) => !button.classList.contains(name));

    expect(has(notFollowed) && hasNone(followed)).toBe(true);
    adapter.setActionButtonActive(button, true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(has(followed) && hasNone(notFollowed)).toBe(true);
    adapter.setActionButtonActive(button, false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(has(notFollowed) && hasNone(followed)).toBe(true);
    // The host's own button is left as it was.
    expect(account.existingButtons.follow?.getAttribute("aria-pressed")).toBe("false");
  });

  it("no longer stands in once the header shows another profile", () => {
    const [adapter, button, account] = substitute(pixelfedProfileHeader());
    expect(adapter.isSubstituteInPlace(account, "follow", button)).toBe(true);
    const handle = document.querySelector("h1 + p > span");
    if (handle === null) throw new Error("no handle");
    handle.textContent = "@ShoulderSeason";
    const [shown] = adapter.extractAccounts();
    if (shown === undefined) throw new Error("no account was extracted");
    expect(shown.acct).toBe("ShoulderSeason@pixelfed.social");
    expect(adapter.isSubstituteInPlace(shown, "follow", button)).toBe(false);
  });
});
