// @vitest-environment-options {"url": "https://mastodon.social"}
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  V5_INITIAL_STATE,
  V5_LIST_ITEM_REMOTE,
  V5_PROFILE_HEADER,
} from "./fixtures/mastodon-account-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedFollowButtons(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-faa-action="follow"]')];
}

function labelsOf(buttons: readonly HTMLElement[]): string[] {
  return buttons.map((button) => button.textContent?.trim() ?? "");
}

/**
 * A profile page of the Mastodon 5 client with its header and one row of its
 * followers, acted on through a mock account, which follows whatever it is asked
 * to without a home instance behind it.
 *
 * The script is imported once and the page then driven through its lifecycle,
 * so the assertions below run in order against shared state.
 */
describe("content script on a page offering to follow accounts", () => {
  beforeAll(async () => {
    vi.stubGlobal("browser", {
      storage: {
        local: {
          get: async () => ({
            homeAccountStore: {
              accounts: [{ id: "mock", software: "mock", label: "Mock" }],
              activeAccountId: "mock",
            },
          }),
        },
        onChanged: { addListener: () => {} },
      },
      runtime: { sendMessage: async () => undefined },
      i18n: { getMessage: (key: string) => key },
    });
    vi.spyOn(console, "log").mockImplementation(() => {});
    document.body.innerHTML =
      '<div id="mastodon"></div>' + V5_INITIAL_STATE + V5_PROFILE_HEADER + V5_LIST_ITEM_REMOTE;
    await import("../src/content/content");
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces every follow button, both copies of the header's included", () => {
    expect(placedFollowButtons()).toHaveLength(3);
    expect(labelsOf(placedFollowButtons())).toEqual(["Follow", "Follow", "Follow"]);
  });

  it("follows through the home account and shows it on the button used", async () => {
    const [desktop] = placedFollowButtons();
    desktop?.click();
    await wait(0);
    expect(desktop?.textContent?.trim()).toBe("followButtonTextFollowing");
    expect(desktop?.hasAttribute("data-faa-active")).toBe(true);
  });

  it("brings the header's other copy into step, and leaves the other account alone", async () => {
    await wait(RENDER_SETTLE_MS);
    expect(labelsOf(placedFollowButtons())).toEqual([
      "followButtonTextFollowing",
      "followButtonTextFollowing",
      "Follow",
    ]);
  });

  it("does not re-render over and over once in step", async () => {
    const before = placedFollowButtons();
    await wait(RENDER_SETTLE_MS);
    expect(placedFollowButtons()).toEqual(before);
  });
});
