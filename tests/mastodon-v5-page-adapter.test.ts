// @vitest-environment-options {"url": "https://mastodon.social"}
import { readFileSync } from "fs";
import { resolve } from "path";
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtractedPost } from "../src/core";
import { MastodonPageAdapter } from "../src/page-adapters/mastodon-page-adapter";

/**
 * A status page of the Mastodon 5 web client, captured from mastodon.social
 * (v5.0.4) as served to a signed-out visitor, cut down to the detailed post and
 * its first two replies.
 */
const v5StatusPageFixture = readFileSync(
  resolve(import.meta.dirname, "fixtures/mastodon-v5-status-page.html"),
  "utf8",
);

/** The label the host gives `button`, as a screen reader would read it. */
function hostLabel(button: HTMLElement | undefined): string | null | undefined {
  if (button === undefined) return undefined;
  const labelledBy = button.getAttribute("aria-labelledby");
  if (labelledBy !== null) return document.getElementById(labelledBy)?.textContent;
  return button.querySelector(".sr-only")?.textContent;
}

function firstPost(adapter: MastodonPageAdapter): ExtractedPost {
  const post = adapter.extractPosts()[0];
  if (post === undefined) throw new Error("fixture broken");
  return post;
}

describe("MastodonPageAdapter on the Mastodon 5 client", () => {
  beforeEach(() => {
    document.body.innerHTML = v5StatusPageFixture;
  });

  it("detects the page", () => {
    expect(new MastodonPageAdapter().isSupportedPage()).toBe(true);
  });

  it("judges the captured page as signed out", () => {
    expect(new MastodonPageAdapter().hasSignedInSession()).toBe(false);
  });

  describe("extractPosts", () => {
    it("extracts the detailed post and both replies", () => {
      expect(new MastodonPageAdapter().extractPosts().map((post) => post.postUrl)).toEqual([
        "https://mastodon.social/@Mastodon/117717532634152564",
        "https://mastodon.social/@tewha@appdot.net/117717541146227358",
        "https://mastodon.social/@moellus@wandzeitung.xyz/117717548747092493",
      ]);
    });

    it("puts the buttons into the post's action bar", () => {
      for (const post of new MastodonPageAdapter().extractPosts()) {
        expect(post.insertionTarget.classList).toContain("_comp_status__actions");
      }
    });

    it("tells each button's kind apart by its place in the action bar", () => {
      for (const post of new MastodonPageAdapter().extractPosts()) {
        const buttons = post.existingButtons;
        // The labels are in English in the capture; the adapter does not read them.
        expect(hostLabel(buttons.reply)).toMatch(/^Reply/);
        expect(hostLabel(buttons.boost)).toBe("Boost or quote");
        expect(hostLabel(buttons.favourite)).toBe("Like");
        expect(hostLabel(buttons.bookmark)).toBe("Save post");
        expect(hostLabel(buttons.more)).toBe("More");
      }
    });

    it("finds the bookmark button of a post that has no copy URL button", () => {
      // Mastodon leaves the copy URL button out on posts that are not public.
      for (const button of document.querySelectorAll("._comp_status__actions > button")) {
        if (button.querySelector(".sr-only")?.textContent === "Copy URL") button.remove();
      }
      const buttons = firstPost(new MastodonPageAdapter()).existingButtons;
      expect(hostLabel(buttons.bookmark)).toBe("Save post");
      expect(hostLabel(buttons.more)).toBe("More");
    });

    it("skips an action bar whose buttons are not where it expects them", () => {
      const firstBar = document.querySelector("._comp_status__actions");
      firstBar?.querySelector(":scope > button")?.remove();
      expect(new MastodonPageAdapter().extractPosts()).toHaveLength(2);
    });

    it("skips a post rendered without its content, as off-screen posts are", () => {
      const article = document.querySelector("article[data-variant]");
      if (article === null) throw new Error("fixture broken");
      article.replaceChildren(Object.assign(document.createElement("span"), {
        textContent: "Mastodon",
      }));
      expect(new MastodonPageAdapter().extractPosts()).toHaveLength(2);
    });

    it("does not take a button the extension put in for a host button", () => {
      const adapter = new MastodonPageAdapter();
      const original = firstPost(adapter).existingButtons.favourite;
      adapter.replaceActionButton(firstPost(adapter), "favourite");
      expect(firstPost(adapter).existingButtons.favourite).toBe(original);
    });
  });

  describe("replaceActionButton", () => {
    it("hides the original button and puts a copy in front of it", () => {
      const adapter = new MastodonPageAdapter();
      const post = firstPost(adapter);
      const original = post.existingButtons.favourite;
      const substitute = adapter.replaceActionButton(post, "favourite");
      expect(substitute).not.toBe(original);
      expect(substitute?.nextElementSibling).toBe(original);
      expect(original?.style.display).toBe("none");
    });

    it("drops what ties the boost button to the host's menu and label", () => {
      const adapter = new MastodonPageAdapter();
      const post = firstPost(adapter);
      const original = post.existingButtons.boost;
      expect(original?.hasAttribute("aria-haspopup")).toBe(true);

      const substitute = adapter.replaceActionButton(post, "boost");
      for (const attribute of ["id", "aria-haspopup", "aria-expanded", "aria-labelledby"]) {
        expect(substitute?.hasAttribute(attribute)).toBe(false);
      }
    });

    it("makes a disabled button usable", () => {
      const adapter = new MastodonPageAdapter();
      const post = firstPost(adapter);
      const original = post.existingButtons.boost as HTMLButtonElement;
      original.disabled = true;
      original.setAttribute("aria-disabled", "true");

      const substitute = adapter.replaceActionButton(post, "boost") as HTMLButtonElement;
      expect(substitute.disabled).toBe(false);
      expect(substitute.hasAttribute("aria-disabled")).toBe(false);
    });

    it("does not carry over the host's look for an action already taken", () => {
      const adapter = new MastodonPageAdapter();
      const post = firstPost(adapter);
      post.existingButtons.favourite?.setAttribute("aria-pressed", "true");
      post.existingButtons.favourite?.setAttribute("data-like-burst", "true");

      const substitute = adapter.replaceActionButton(post, "favourite");
      expect(substitute?.getAttribute("aria-pressed")).toBe("false");
      expect(substitute?.hasAttribute("data-like-burst")).toBe(false);
    });
  });

  describe("setActionButtonActive", () => {
    it("shows an action in effect with the host's own attribute", () => {
      const adapter = new MastodonPageAdapter();
      const substitute = adapter.replaceActionButton(firstPost(adapter), "bookmark");
      if (substitute === null) throw new Error("fixture broken");

      adapter.setActionButtonActive(substitute, true);
      expect(substitute.getAttribute("aria-pressed")).toBe("true");
      expect(substitute.classList).not.toContain("active");

      adapter.setActionButtonActive(substitute, false);
      expect(substitute.getAttribute("aria-pressed")).toBe("false");
    });

    it("leaves the reply button, which the host does not make a toggle, without the attribute", () => {
      const adapter = new MastodonPageAdapter();
      const substitute = adapter.replaceActionButton(firstPost(adapter), "reply");
      if (substitute === null) throw new Error("fixture broken");

      adapter.setActionButtonActive(substitute, false);
      expect(substitute.hasAttribute("aria-pressed")).toBe(false);
    });
  });

  describe("restoreActionButtons", () => {
    it("removes the copies and shows the original buttons again", () => {
      const adapter = new MastodonPageAdapter();
      const post = firstPost(adapter);
      const substitute = adapter.replaceActionButton(post, "reply");
      adapter.restoreActionButtons(post);
      expect(substitute?.isConnected).toBe(false);
      expect(post.existingButtons.reply?.style.display).toBe("");
    });
  });
});
