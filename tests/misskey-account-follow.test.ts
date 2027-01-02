// @vitest-environment-options {"url": "https://misskey.io"}
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtractedAccount } from "../src/core";
import { MisskeyPageAdapter } from "../src/page-adapters";
import {
  MISSKEY_FOLLOWER_LIST,
  MISSKEY_NOTE_PAGE,
  MISSKEY_PROFILE_HEADER,
  MISSKEY_TIMELINE_PAGE,
} from "./fixtures/misskey-markup";

function extract(): ExtractedAccount[] {
  return new MisskeyPageAdapter().extractAccounts();
}

function only(accounts: ExtractedAccount[]): ExtractedAccount {
  expect(accounts).toHaveLength(1);
  const [account] = accounts;
  if (account === undefined) throw new Error("no account was extracted");
  return account;
}

describe("MisskeyPageAdapter.extractAccounts", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("extracts the profile header's follow button, not the menu next to it", () => {
    document.body.innerHTML = MISSKEY_PROFILE_HEADER;
    const account = only(extract());
    expect(account.acct).toBe("alice@misskey.io");
    expect(Object.keys(account.existingButtons)).toEqual(["follow"]);
    expect(account.existingButtons.follow?.classList).toContain("koudoku");
    expect(account.insertionTarget.className).toBe("actions");
  });

  it("extracts each card of a list, leaving out one still fetching its state", () => {
    document.body.innerHTML = MISSKEY_FOLLOWER_LIST;
    const accounts = extract();
    expect(accounts.map((account) => account.acct)).toEqual([
      "bob@misskey.io",
      "carol@example.social",
    ]);
    for (const account of accounts) {
      expect(account.insertionTarget.classList).toContain("_panel");
    }
  });

  it("finds no follow button among the reaction buttons of notes", () => {
    document.body.innerHTML = MISSKEY_NOTE_PAGE + MISSKEY_TIMELINE_PAGE;
    expect(extract()).toEqual([]);
  });

  it("gives the domain of the page's own accounts in ASCII", () => {
    document.body.innerHTML = MISSKEY_PROFILE_HEADER.replaceAll("@misskey.io", "@ミスキー.example");
    expect(only(extract()).acct).toBe("alice@xn--nckxa7i0e.example");
  });

  it("swaps the icon of a substituted follow button with its state", () => {
    document.body.innerHTML = MISSKEY_FOLLOWER_LIST;
    const adapter = new MisskeyPageAdapter();
    const [account] = adapter.extractAccounts();
    if (account === undefined) throw new Error("no account was extracted");
    const button = adapter.replaceActionButton(account, "follow");
    if (button === null) throw new Error("nothing was substituted");
    const iconClasses = (): string[] => [...(button.querySelector("i")?.classList ?? [])];

    adapter.setActionButtonActive(button, true);
    expect(iconClasses()).toEqual(["ti", "ti-minus"]);
    adapter.setActionButtonActive(button, false);
    expect(iconClasses()).toEqual(["ti", "ti-plus"]);
    // The host's own button keeps its icon.
    expect(account.existingButtons.follow?.querySelector("i")?.className).toBe("ti ti-plus");
  });
});

describe("MisskeyPageAdapter.replaceActionButton on a follow button", () => {
  it("keeps a card's follow button pinned where the host pins it", () => {
    document.head.innerHTML = "<style>.xCbzz { position: absolute; top: 8px; right: 8px; }</style>";
    document.body.innerHTML = MISSKEY_FOLLOWER_LIST;
    const adapter = new MisskeyPageAdapter();
    const [account] = adapter.extractAccounts();
    if (account === undefined) throw new Error("no account was extracted");
    const button = adapter.replaceActionButton(account, "follow");
    expect(button?.style.getPropertyValue("position")).toBe("absolute");
    expect(button?.style.getPropertyPriority("position")).toBe("important");
    document.head.innerHTML = "";
  });

  it("leaves the positioning of a button in the flow to the stylesheet", () => {
    document.body.innerHTML = MISSKEY_PROFILE_HEADER;
    const adapter = new MisskeyPageAdapter();
    const [account] = adapter.extractAccounts();
    if (account === undefined) throw new Error("no account was extracted");
    const button = adapter.replaceActionButton(account, "follow");
    expect(button?.style.getPropertyValue("position")).toBe("");
  });
});
