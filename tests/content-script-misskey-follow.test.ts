// @vitest-environment-options {"url": "https://misskey.io"}
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  MISSKEY_FOLLOWER_LIST,
  MISSKEY_META,
  MISSKEY_PROFILE_HEADER,
} from "./fixtures/misskey-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedFollowButtons(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-faa-action="follow"]')];
}

/**
 * A Misskey profile header and a list of followers, acted on through a mock
 * account, which follows whatever it is asked to without a home instance behind it.
 *
 * The script is imported once and the page then driven through its lifecycle,
 * so the assertions below run in order against shared state.
 */
describe("content script on a Misskey page offering to follow accounts", () => {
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
    document.head.innerHTML = MISSKEY_META;
    await import("../src/content/content");
    document.body.innerHTML = MISSKEY_PROFILE_HEADER + MISSKEY_FOLLOWER_LIST;
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces the header's follow button and those of the cards", () => {
    expect(placedFollowButtons().map((button) => button.textContent?.trim())).toEqual([
      "フォロー",
      "",
      "",
    ]);
  });

  it("follows through the home account and shows it on the button", async () => {
    const [header] = placedFollowButtons();
    header?.click();
    await wait(0);
    expect(header?.textContent?.trim()).toBe("followButtonTextFollowing");
    expect(header?.hasAttribute("data-faa-active")).toBe(true);
    expect(header?.querySelector("i")?.className).toBe("ti ti-minus");
  });

  it("does not re-render over and over once in step", async () => {
    await wait(RENDER_SETTLE_MS);
    const before = placedFollowButtons();
    await wait(RENDER_SETTLE_MS);
    expect(placedFollowButtons()).toEqual(before);
  });
});
