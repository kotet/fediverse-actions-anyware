import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  NODEBB_GUEST_BODY_CLASS,
  nodebbPost,
  nodebbHeadLinks,
  nodebbTopic,
} from "./fixtures/nodebb-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedButtons(): string[] {
  return [...document.querySelectorAll("[data-faa-action]")].map(
    (element) =>
      `${element.closest('[component="post"]')?.getAttribute("data-pid")} ${element.getAttribute("data-faa-action")}`,
  );
}

/**
 * The server renders the topic's first posts into the page, and the client adds
 * more as the visitor scrolls.
 *
 * The content script is a module with side effects, so it is imported once and
 * the assertions below run in order against shared state.
 */
describe("NodeBB topic pages", () => {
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
    history.replaceState({}, "", "/topic/19277/nodebb-inc");
    document.head.innerHTML = nodebbHeadLinks();
    document.body.className = NODEBB_GUEST_BODY_CLASS;
    document.body.innerHTML = nodebbTopic(nodebbPost("106963"));
    await import("../src/content/content");
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces the reply and upvote buttons of the post", () => {
    expect(placedButtons()).toEqual(["106963 reply", "106963 favourite"]);
  });

  it("replaces the buttons of posts the client adds as the visitor scrolls", async () => {
    document
      .querySelector('[component="topic"]')
      ?.insertAdjacentHTML("beforeend", nodebbPost("https://linux-nerds.org/post/4231"));
    await wait(RENDER_SETTLE_MS);
    expect(placedButtons()).toEqual([
      "106963 reply",
      "106963 favourite",
      "https://linux-nerds.org/post/4231 reply",
      "https://linux-nerds.org/post/4231 favourite",
    ]);
  });
});
