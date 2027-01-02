// @vitest-environment-options {"url": "https://peertube.org"}
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PEERTUBE_META, peerTubeChannelHeader } from "./fixtures/peertube-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedFollowButtons(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-faa-action="follow"]')];
}

/**
 * A PeerTube channel's page, acted on through a mock account, which follows
 * whatever it is asked to without a home instance behind it.
 *
 * The script is imported once and the page then driven through its lifecycle,
 * so the assertions below run in order against shared state.
 */
describe("content script on a PeerTube channel's page", () => {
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
    history.replaceState({}, "", "/c/funfacts.de@tube.funfacts.de/videos");
    document.head.innerHTML = PEERTUBE_META;
    document.body.innerHTML = "<my-app></my-app>";
    await import("../src/content/content");
    document
      .querySelector("my-app")
      ?.insertAdjacentHTML("beforeend", peerTubeChannelHeader("funfacts.de@tube.funfacts.de"));
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces both of the header's subscribe buttons", () => {
    expect(placedFollowButtons().map((button) => button.textContent?.trim())).toEqual([
      "Subscribe",
      "Subscribe",
    ]);
  });

  it("follows the channel through the home account and shows it on the button used", async () => {
    const [wide] = placedFollowButtons();
    wide?.click();
    await wait(0);
    expect(wide?.textContent?.trim()).toBe("followButtonTextFollowing");
    expect(wide?.hasAttribute("data-faa-active")).toBe(true);
    expect(wide?.classList).toContain("secondary-button");
  });

  it("brings the header's other copy into step", async () => {
    await wait(RENDER_SETTLE_MS);
    expect(placedFollowButtons().map((button) => button.textContent?.trim())).toEqual([
      "followButtonTextFollowing",
      "followButtonTextFollowing",
    ]);
  });

  it("does not re-render over and over once in step", async () => {
    const before = placedFollowButtons();
    await wait(RENDER_SETTLE_MS);
    expect(placedFollowButtons()).toEqual(before);
  });
});
