import { beforeAll, describe, expect, it, vi } from "vitest";
import { PEERTUBE_META, PEERTUBE_VIDEO_PAGE } from "./fixtures/peertube-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedButtons(): Element[] {
  return [...document.querySelectorAll("[data-faa-action]")];
}

/**
 * Only the head and an empty `my-app` are in place when the script loads: the
 * client draws the video's page after fetching the video.
 *
 * The content script is a module with side effects, so it is imported once and
 * the assertions below run in order against shared state.
 */
describe("PeerTube video pages", () => {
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
    history.replaceState({}, "", "/w/2oUuzr3vw5NXMytuWtxcBh");
    document.head.innerHTML = PEERTUBE_META;
    document.body.innerHTML = "<my-app></my-app>";
    await import("../src/content/content");
    document.body.innerHTML = PEERTUBE_VIDEO_PAGE;
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces the like button alone", () => {
    const placed = placedButtons().map((element) =>
      element.getAttribute("data-faa-action"),
    );
    expect(placed).toEqual(["favourite"]);
    expect(placedButtons()[0]?.classList).toContain("action-button-like");
  });

  it("puts a new button in when the client moves to another video", async () => {
    const [before] = placedButtons();
    // What PeerTube does on moving to another video: the location changes, and
    // the contents of the page it keeps are drawn again.
    history.pushState({}, "", "/w/2Xcjg9E1KXJLkLgXrb1os8");
    const description = document.createElement("div");
    document.querySelector(".video-info")?.append(description);
    await wait(RENDER_SETTLE_MS);
    const after = placedButtons();
    expect(after).toHaveLength(1);
    expect(after[0]).not.toBe(before);
    expect(before?.isConnected).toBe(false);
  });
});
