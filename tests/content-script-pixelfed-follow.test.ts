// @vitest-environment-options {"url": "https://pixelfed.social"}
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  PIXELFED_PROFILE_PAGE,
  pixelfedApp,
  pixelfedProfileHeader,
} from "./fixtures/pixelfed-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedFollowButtons(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-faa-action="follow"]')];
}

/**
 * A Pixelfed profile, acted on through a mock account, which follows whatever it
 * is asked to without a home instance behind it.
 *
 * The script is imported once and the page then driven through its lifecycle,
 * so the assertions below run in order against shared state.
 */
describe("content script on a Pixelfed profile", () => {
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
    history.replaceState({}, "", "/@arcturus");
    document.body.innerHTML = pixelfedApp();
    await import("../src/content/content");
    document
      .getElementById("app")
      ?.insertAdjacentHTML("beforeend", pixelfedProfileHeader() + PIXELFED_PROFILE_PAGE);
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces the header's follow button", () => {
    expect(placedFollowButtons().map((button) => button.textContent?.trim())).toEqual([
      "Follow",
    ]);
  });

  it("follows through the home account and shows it on the button", async () => {
    const [button] = placedFollowButtons();
    button?.click();
    await wait(0);
    expect(button?.textContent?.trim()).toBe("followButtonTextFollowing");
    expect(button?.hasAttribute("data-faa-active")).toBe(true);
    expect(button?.classList).toContain("border-ink");
    expect(button?.classList).not.toContain("bg-ink");
  });

  it("does not re-render over and over once in step", async () => {
    await wait(RENDER_SETTLE_MS);
    const before = placedFollowButtons();
    await wait(RENDER_SETTLE_MS);
    expect(placedFollowButtons()).toEqual(before);
  });
});
