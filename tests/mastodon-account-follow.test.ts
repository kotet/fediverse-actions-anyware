// @vitest-environment-options {"url": "https://mastodon.social"}
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtractedAccount } from "../src/core";
import { MastodonPageAdapter } from "../src/page-adapters/mastodon-page-adapter";
import {
  V44_PROFILE_HEADER,
  V46_HOVER_CARD,
  V46_INITIAL_STATE,
  V46_LIST_ITEM,
  V46_PROFILE_HEADER,
  V5_DIRECTORY_CARD,
  V5_INITIAL_STATE,
  V5_LIST_ITEM_DISABLED,
  V5_LIST_ITEM_LOCAL,
  V5_LIST_ITEM_REMOTE,
  V5_PROFILE_HEADER,
  V5_SEARCH_ACCOUNT_LOCAL,
  V5_SEARCH_ACCOUNT_REMOTE,
} from "./fixtures/mastodon-account-markup";

/** The web client's mount point, which every page of it carries. */
const MOUNT_POINT = '<div id="mastodon"></div>';

function show(...markup: string[]): void {
  document.body.innerHTML = MOUNT_POINT + markup.join("");
}

function extract(): ExtractedAccount[] {
  return new MastodonPageAdapter().extractAccounts();
}

function only(accounts: ExtractedAccount[]): ExtractedAccount {
  expect(accounts).toHaveLength(1);
  const [account] = accounts;
  if (account === undefined) throw new Error("no account was extracted");
  return account;
}

function followTextOf(account: ExtractedAccount): string | undefined {
  return account.existingButtons.follow?.textContent?.trim();
}

describe("MastodonPageAdapter.extractAccounts", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  describe("on the Mastodon 5 client", () => {
    it("extracts both copies of the profile header's follow button", () => {
      show(V5_INITIAL_STATE, V5_PROFILE_HEADER);
      const accounts = extract();
      expect(accounts.map((account) => account.acct)).toEqual([
        "Gargron@mastodon.social",
        "Gargron@mastodon.social",
      ]);
      expect(accounts.map((account) => account.insertionTarget.className)).toEqual([
        "_comp_account_header__buttonsDesktop",
        "_comp_account_header__buttonsMobile",
      ]);
      for (const account of accounts) {
        expect(account.existingButtons.follow?.classList).toContain(
          "_comp_account_header__followButton",
        );
      }
    });

    it("leaves the menu button next to the follow button alone", () => {
      show(V5_INITIAL_STATE, V5_PROFILE_HEADER);
      for (const account of extract()) {
        expect(Object.keys(account.existingButtons)).toEqual(["follow"]);
        expect(account.existingButtons.follow?.hasAttribute("aria-haspopup")).toBe(false);
      }
    });

    it("adds the page's own domain to an account of the page's own server", () => {
      show(V5_INITIAL_STATE, V5_LIST_ITEM_LOCAL);
      expect(only(extract()).acct).toBe("hudsonmike211@mastodon.social");
    });

    it("keeps the domain of an account of another server", () => {
      show(V5_INITIAL_STATE, V5_LIST_ITEM_REMOTE);
      const account = only(extract());
      expect(account.acct).toBe("Mr_pit@hachyderm.io");
      expect(followTextOf(account)).toBe("Follow");
      expect(account.insertionTarget.className).toBe("_comp_account_list_item__button");
    });

    it("leaves a follow button the client disabled to the host", () => {
      show(V5_INITIAL_STATE, V5_LIST_ITEM_DISABLED);
      expect(extract()).toEqual([]);
    });

    it("extracts a search result's follow button", () => {
      show(V5_INITIAL_STATE, V5_SEARCH_ACCOUNT_LOCAL);
      const account = only(extract());
      expect(account.acct).toBe("Gargron@mastodon.social");
      expect(account.insertionTarget.className).toBe("account__relationship");
    });

    it("picks the follow button, not the menu before it, in a search result", () => {
      show(V5_INITIAL_STATE, V5_SEARCH_ACCOUNT_REMOTE);
      const account = only(extract());
      expect(account.acct).toBe("expensive@shitpost.trade");
      expect(followTextOf(account)).toBe("Follow");
    });

    it("extracts a directory card's follow button", () => {
      show(V5_INITIAL_STATE, V5_DIRECTORY_CARD);
      const account = only(extract());
      expect(account.acct).toBe("pkmnframes@mastodon.social");
      expect(account.insertionTarget.className).toBe("account-card__actions__button");
    });

    it("extracts every account on a page showing several", () => {
      show(V5_INITIAL_STATE, V5_LIST_ITEM_LOCAL, V5_LIST_ITEM_REMOTE, V5_DIRECTORY_CARD);
      expect(extract().map((account) => account.acct)).toEqual([
        "hudsonmike211@mastodon.social",
        "Mr_pit@hachyderm.io",
        "pkmnframes@mastodon.social",
      ]);
    });

    it("does not pick up its own substitute as a host button", () => {
      show(V5_INITIAL_STATE, V5_LIST_ITEM_REMOTE);
      const adapter = new MastodonPageAdapter();
      const [account] = adapter.extractAccounts();
      if (account === undefined) throw new Error("fixture broken");
      adapter.replaceActionButton(account, "follow");
      expect(adapter.extractAccounts().map((found) => found.existingButtons.follow)).toEqual([
        account.existingButtons.follow,
      ]);
    });
  });

  describe("on the Mastodon 4.6 client", () => {
    it("reads the profile header's handle, with the server's own domain", () => {
      show(V46_INITIAL_STATE, V46_PROFILE_HEADER);
      expect(extract().map((account) => account.acct)).toEqual([
        "internetarchive@mastodon.archive.org",
        "internetarchive@mastodon.archive.org",
      ]);
    });

    it("extracts a followers list row", () => {
      show(V46_INITIAL_STATE, V46_LIST_ITEM);
      expect(only(extract()).acct).toBe("Deerfoxe@sunny.garden");
    });

    it("extracts the hover card's follow button with the domain from the boot payload", () => {
      show(V46_INITIAL_STATE, V46_HOVER_CARD);
      const account = only(extract());
      expect(account.acct).toBe("internetarchive@mastodon.archive.org");
      expect(account.insertionTarget.classList).toContain("hover-card");
    });
  });

  describe("on the client before 4.5", () => {
    it("reads the profile header's handle written in two parts", () => {
      show(V46_INITIAL_STATE, V44_PROFILE_HEADER);
      const account = only(extract());
      expect(account.acct).toBe("someone@remote.example");
      expect(followTextOf(account)).toBe("Follow");
    });
  });

  it("falls back on the page's host when the boot payload names no domain", () => {
    show(V5_LIST_ITEM_LOCAL);
    expect(only(extract()).acct).toBe("hudsonmike211@mastodon.social");
  });

  it("ignores a link to another site where a profile link is expected", () => {
    show(
      V5_INITIAL_STATE,
      V5_DIRECTORY_CARD.replace('href="/@pkmnframes"', 'href="https://elsewhere.example/@pkmnframes"'),
    );
    expect(extract()).toEqual([]);
  });
});

describe("MastodonPageAdapter with a substituted follow button", () => {
  beforeEach(() => {
    show(V5_INITIAL_STATE, V5_PROFILE_HEADER);
  });

  it("leaves the follow button's look to the render mode", () => {
    const adapter = new MastodonPageAdapter();
    const [account] = adapter.extractAccounts();
    if (account === undefined) throw new Error("fixture broken");
    const substitute = adapter.replaceActionButton(account, "follow");
    if (substitute === null) throw new Error("nothing was substituted");
    const classesBefore = substitute.className;
    adapter.setActionButtonActive(substitute, true);
    expect(substitute.className).toBe(classesBefore);
  });

  it("hides the host's button behind the substitute and restores it", () => {
    const adapter = new MastodonPageAdapter();
    const [account] = adapter.extractAccounts();
    if (account === undefined) throw new Error("fixture broken");
    const host = account.existingButtons.follow;
    const substitute = adapter.replaceActionButton(account, "follow");
    expect(substitute?.nextElementSibling).toBe(host);
    expect(host?.style.display).toBe("none");
    adapter.restoreActionButtons(account);
    expect(substitute?.isConnected).toBe(false);
    expect(host?.style.display).toBe("");
  });
});
