import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  PIXELFED_CONVERSATION_ACTION_BAR,
  pixelfedApp,
  pixelfedPostLinks,
  pixelfedPostModal,
  pixelfedPostPage,
} from "./fixtures/pixelfed-markup";

const RENDER_SETTLE_MS = 600;
const POST_PATH = "/p/suburbanindividual/1038150017690889213";
const COMMENT_PATH = "/p/Alessa-Rae/1041927347358695258";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedButtons(): string[] {
  return [...document.querySelectorAll("[data-faa-action]")].map(
    (element) =>
      `${element.closest('[role="dialog"]') === null ? "page" : "modal"} ${element.getAttribute("data-faa-action")}`,
  );
}

/**
 * Only the head and the empty mount point are in place when the script loads:
 * the client draws the post after fetching it.
 *
 * The content script is a module with side effects, so it is imported once and
 * the assertions below run in order against shared state.
 */
describe("Pixelfed post pages", () => {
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
    history.replaceState({}, "", POST_PATH);
    document.head.innerHTML = pixelfedPostLinks(`${location.origin}${POST_PATH}`);
    document.body.innerHTML = pixelfedApp();
    await import("../src/content/content");
    document.getElementById("app")?.insertAdjacentHTML("beforeend", pixelfedPostPage());
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces the four buttons of the post", () => {
    expect(placedButtons()).toEqual(["page favourite", "page reply", "page boost", "page bookmark"]);
  });

  it("replaces the buttons of a comment opened in a modal over the post", async () => {
    history.pushState({ backgroundView: POST_PATH }, "", COMMENT_PATH);
    document
      .getElementById("app")
      ?.insertAdjacentHTML("beforeend", pixelfedPostModal(PIXELFED_CONVERSATION_ACTION_BAR));
    await wait(RENDER_SETTLE_MS);
    expect(placedButtons().filter((button) => button.startsWith("modal"))).toEqual([
      "modal favourite",
      "modal reply",
      "modal boost",
    ]);
  });
});
