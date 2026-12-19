import { beforeAll, describe, expect, it, vi } from "vitest";
import { MISSKEY_META, MISSKEY_NOTE_PAGE } from "./fixtures/misskey-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Only the head is in place when the script loads: Misskey's server sends an empty
 * body, and the client draws the note after fetching it.
 */
describe("Misskey note pages", () => {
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
    document.head.innerHTML = MISSKEY_META;
    await import("../src/content/content");
    document.body.innerHTML = MISSKEY_NOTE_PAGE;
    await wait(RENDER_SETTLE_MS);
  });

  it("replaces the buttons of the note", () => {
    const placed = [...document.querySelectorAll("[data-faa-action]")].map((element) =>
      element.getAttribute("data-faa-action"),
    );
    expect(placed.sort()).toEqual(["boost", "favourite", "reply"]);
  });
});
