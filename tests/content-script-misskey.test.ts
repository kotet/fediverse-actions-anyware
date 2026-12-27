import { beforeAll, describe, expect, it, vi } from "vitest";
import { MISSKEY_META, MISSKEY_NOTE_PAGE } from "./fixtures/misskey-markup";

const RENDER_SETTLE_MS = 600;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function placedButtons(): Element[] {
  return [...document.querySelectorAll("[data-faa-action]")];
}

type StorageChangeListener = (changes: object, areaName: string) => void;
const storageChangeListeners: StorageChangeListener[] = [];

/**
 * Only the head is in place when the script loads: Misskey's server sends an empty
 * body, and the client draws the note after fetching it.
 *
 * The content script is a module with side effects, so it is imported once and
 * the assertions below run in order against shared state.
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
        onChanged: {
          addListener: (listener: StorageChangeListener) => {
            storageChangeListeners.push(listener);
          },
        },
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
    const placed = placedButtons().map((element) =>
      element.getAttribute("data-faa-action"),
    );
    expect(placed.sort()).toEqual(["boost", "favourite", "reply"]);
  });

  // Misskey redraws parts of the page all the time, such as relative timestamps
  // and animated icons. Rebuilding every note's buttons on each of those kept the
  // page busy for as long as it was open.
  it("keeps its buttons while the client redraws other parts of the page", async () => {
    const before = placedButtons();
    for (let i = 0; i < 3; i += 1) {
      const redrawn = document.createElement("span");
      document.body.append(redrawn);
      await wait(RENDER_SETTLE_MS);
      redrawn.remove();
      await wait(RENDER_SETTLE_MS);
    }
    const after = placedButtons();
    expect(after).toHaveLength(before.length);
    expect(after.every((element, i) => element === before[i])).toBe(true);
  });

  it("puts a button back when the client drops it", async () => {
    placedButtons().find((element) => element.getAttribute("data-faa-action") === "reply")
      ?.remove();
    await wait(RENDER_SETTLE_MS);
    const placed = placedButtons().map((element) =>
      element.getAttribute("data-faa-action"),
    );
    expect(placed.sort()).toEqual(["boost", "favourite", "reply"]);
  });

  it("rebuilds its buttons when the extension's storage changes", async () => {
    const before = placedButtons();
    for (const listener of storageChangeListeners) listener({}, "local");
    await wait(RENDER_SETTLE_MS);
    const after = placedButtons();
    expect(after).toHaveLength(before.length);
    expect(after.some((element) => before.includes(element))).toBe(false);
  });
});
