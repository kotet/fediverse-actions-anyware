import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtractedPost } from "../src/core";
import { supportsActionButtonReplacement } from "../src/core";
import { MisskeyPageAdapter } from "../src/page-adapters";
import {
  MISSKEY_META,
  MISSKEY_NOTE_PAGE,
  MISSKEY_TIMELINE_PAGE,
  MISSKEY_V11_NOTE_PAGE,
  MISSKEY_V11_TIMELINE_PAGE,
} from "./fixtures/misskey-markup";
import { APP_SHELL } from "./fixtures/status-page-markup";
import { V3_STATUS_PAGE } from "./fixtures/v3-public-layout-markup";

/** The path of each post's URL with the kinds of host button found on it. */
function summarize(posts: ExtractedPost[]): [string, string[]][] {
  return posts.map((post) => [
    new URL(post.postUrl).pathname,
    Object.keys(post.existingButtons).sort(),
  ]);
}

function onlyPost(adapter: MisskeyPageAdapter): ExtractedPost {
  document.body.innerHTML = MISSKEY_NOTE_PAGE;
  const [post] = adapter.extractPosts();
  if (post === undefined) throw new Error("no post extracted");
  return post;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("MisskeyPageAdapter", () => {
  it.each([
    ["Misskey", MISSKEY_META, "", true],
    ["another application", `<meta name="application-name" content="Other">`, "", false],
    ["the Mastodon 4.x web client", "", APP_SHELL, false],
    ["a Mastodon 3.x public page", "", V3_STATUS_PAGE, false],
  ])("isSupportedPage: %s", (_case, head, body, expected) => {
    document.head.innerHTML = head;
    document.body.innerHTML = body;
    expect(new MisskeyPageAdapter().isSupportedPage()).toBe(expected);
  });

  it("tells a signed-in page by the account its client keeps", () => {
    expect(new MisskeyPageAdapter().hasSignedInSession()).toBe(false);
    localStorage.setItem("account", '{"id":"1","token":"t"}');
    expect(new MisskeyPageAdapter().hasSignedInSession()).toBe(true);
  });

  it("keeps its answer when another tab signs in", () => {
    const adapter = new MisskeyPageAdapter();
    expect(adapter.hasSignedInSession()).toBe(false);
    localStorage.setItem("account", '{"id":"1","token":"t"}');
    expect(adapter.hasSignedInSession()).toBe(false);
  });

  it("counts as signed out where the browser denies the page its storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
      clear: () => {},
    });
    expect(new MisskeyPageAdapter().hasSignedInSession()).toBe(false);
  });

  it("extracts only the main note of a note page, by its own URL", () => {
    document.body.innerHTML = MISSKEY_NOTE_PAGE;
    expect(summarize(new MisskeyPageAdapter().extractPosts())).toEqual([
      ["/notes/main0001", ["boost", "favourite", "more", "reply"]],
    ]);
  });

  it("extracts every note of a timeline, without a boost where it is not allowed", () => {
    document.body.innerHTML = MISSKEY_TIMELINE_PAGE;
    expect(summarize(new MisskeyPageAdapter().extractPosts())).toEqual([
      ["/notes/first0001", ["boost", "favourite", "more", "reply"]],
      ["/notes/second0001", ["favourite", "more", "reply"]],
    ]);
  });

  it("replaces the reaction button with a heart that fills in while active", () => {
    const adapter = new MisskeyPageAdapter();
    expect(supportsActionButtonReplacement(adapter)).toBe(true);
    const post = onlyPost(adapter);
    const original = post.existingButtons.favourite;
    const copy = adapter.replaceActionButton(post, "favourite");
    const icon = copy?.querySelector("i");
    if (copy == null || icon == null) throw new Error("no copy placed");

    expect(original?.style.display).toBe("none");
    expect(original?.querySelector("i")?.className).toBe("ti ti-plus");
    expect(icon.className).toBe("ti ti-heart");

    adapter.setActionButtonActive(copy, true);
    expect([...icon.classList]).toEqual(["ti", "ti-heart-filled"]);
    expect(icon.style.color).toBe("var(--MI_THEME-love)");

    adapter.setActionButtonActive(copy, false);
    expect([...icon.classList]).toEqual(["ti", "ti-heart"]);
    expect(icon.style.color).toBe("");
  });

  it("leaves the icon of the boost button alone", () => {
    const adapter = new MisskeyPageAdapter();
    const copy = adapter.replaceActionButton(onlyPost(adapter), "boost");
    if (copy === null) throw new Error("no copy placed");
    adapter.setActionButtonActive(copy, true);
    expect(copy.querySelector("i")?.className).toBe("ti ti-repeat");
  });

  it("finds the host's buttons again after replacing them, and restores them", () => {
    const adapter = new MisskeyPageAdapter();
    const post = onlyPost(adapter);
    const before = document.body.innerHTML;
    adapter.replaceActionButton(post, "reply");
    adapter.replaceActionButton(post, "favourite");

    const [again] = adapter.extractPosts();
    expect(again?.existingButtons.reply).toBe(post.existingButtons.reply);
    expect(again?.existingButtons.favourite).toBe(post.existingButtons.favourite);

    adapter.restoreActionButtons(post);
    expect(document.querySelectorAll("[data-faa-action]")).toHaveLength(0);
    expect(document.body.innerHTML.replaceAll(' style=""', "")).toBe(before);
  });

  describe("isSubstituteInPlace", () => {
    function substituteReply(adapter: MisskeyPageAdapter): {
      post: ExtractedPost;
      substitute: HTMLElement;
    } {
      const post = onlyPost(adapter);
      const substitute = adapter.replaceActionButton(post, "reply");
      if (substitute === null) throw new Error("no reply button");
      return { post, substitute };
    }

    it("holds for a substitute left as it was placed, on a fresh extraction too", () => {
      const adapter = new MisskeyPageAdapter();
      const { post, substitute } = substituteReply(adapter);
      expect(adapter.isSubstituteInPlace(post, "reply", substitute)).toBe(true);
      const [again] = adapter.extractPosts();
      if (again === undefined) throw new Error("no post extracted");
      expect(adapter.isSubstituteInPlace(again, "reply", substitute)).toBe(true);
    });

    it("fails once the client drops the substitute", () => {
      const adapter = new MisskeyPageAdapter();
      const { post, substitute } = substituteReply(adapter);
      substitute.remove();
      expect(adapter.isSubstituteInPlace(post, "reply", substitute)).toBe(false);
    });

    it("fails once the client shows its own button again", () => {
      const adapter = new MisskeyPageAdapter();
      const { post, substitute } = substituteReply(adapter);
      const original = post.existingButtons.reply;
      if (original === undefined) throw new Error("no reply button");
      original.style.display = "";
      expect(adapter.isSubstituteInPlace(post, "reply", substitute)).toBe(false);
    });
  });

  describe("on Misskey 11", () => {
    function v11Post(adapter: MisskeyPageAdapter, markup = MISSKEY_V11_NOTE_PAGE): ExtractedPost {
      document.body.innerHTML = markup;
      const post = adapter.extractPosts().at(-1);
      if (post === undefined) throw new Error("no post extracted");
      return post;
    }

    it("tells a signed-in page by the token its client keeps", () => {
      localStorage.setItem("i", "token");
      expect(new MisskeyPageAdapter().hasSignedInSession()).toBe(true);
    });

    it("extracts the note of a note page by its own footer, past a link preview", () => {
      document.body.innerHTML = MISSKEY_V11_NOTE_PAGE;
      const posts = new MisskeyPageAdapter().extractPosts();
      expect(summarize(posts)).toEqual([
        ["/notes/v11main01", ["boost", "favourite", "more", "reply"]],
      ]);
      expect(posts[0]?.insertionTarget.querySelector(".replyButton")).not.toBeNull();
    });

    it("extracts every note of a timeline, without a boost where it is not allowed", () => {
      document.body.innerHTML = MISSKEY_V11_TIMELINE_PAGE;
      expect(summarize(new MisskeyPageAdapter().extractPosts())).toEqual([
        ["/notes/v11first1", ["boost", "favourite", "more", "reply"]],
        ["/notes/v11second", ["favourite", "more", "reply"]],
      ]);
    });

    it("replaces the reaction button with a drawn heart that fills in while active", () => {
      const adapter = new MisskeyPageAdapter();
      const post = v11Post(adapter);
      const copy = adapter.replaceActionButton(post, "favourite");
      const path = copy?.querySelector("svg[data-faa-heart] > path");
      if (copy == null || path == null) throw new Error("no heart drawn");
      expect(copy.querySelector("svg")?.getAttribute("class")).toBe(
        "svg-inline--fa fa-plus fa-w-16",
      );
      expect(post.existingButtons.favourite?.querySelector("svg")?.dataset.icon).toBe("plus");
      expect(path.getAttribute("fill")).toBe("none");

      adapter.setActionButtonActive(copy, true);
      expect(path.getAttribute("fill")).toBe("currentColor");
      expect(copy.classList.contains("reacted")).toBe(true);

      adapter.setActionButtonActive(copy, false);
      expect(path.getAttribute("fill")).toBe("none");
      expect(copy.classList.contains("reacted")).toBe(false);
    });

    it("drops the host's reacted look from the copy of an undo button", () => {
      const adapter = new MisskeyPageAdapter();
      const post = v11Post(adapter, MISSKEY_V11_TIMELINE_PAGE);
      const copy = adapter.replaceActionButton(post, "favourite");
      if (copy === null) throw new Error("no copy placed");
      expect(copy.classList.contains("reacted")).toBe(false);
      expect(copy.querySelector("svg[data-faa-heart]")).not.toBeNull();
      expect(post.existingButtons.favourite?.classList.contains("reacted")).toBe(true);
    });

    it("finds the host's buttons again after replacing them, and restores them", () => {
      const adapter = new MisskeyPageAdapter();
      const post = v11Post(adapter);
      const before = document.body.innerHTML;
      adapter.replaceActionButton(post, "reply");
      adapter.replaceActionButton(post, "favourite");

      const [again] = adapter.extractPosts();
      expect(again?.existingButtons.reply).toBe(post.existingButtons.reply);
      expect(again?.existingButtons.favourite).toBe(post.existingButtons.favourite);

      adapter.restoreActionButtons(post);
      expect(document.querySelectorAll("[data-faa-action]")).toHaveLength(0);
      expect(document.body.innerHTML.replaceAll(' style=""', "")).toBe(before);
    });
  });
});
