import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtractedPost } from "../src/core";
import { supportsActionButtonReplacement } from "../src/core";
import { PeerTubePageAdapter } from "../src/page-adapters";
import { MISSKEY_META } from "./fixtures/misskey-markup";
import {
  PEERTUBE_META,
  PEERTUBE_V3_VIDEO_PAGE,
  PEERTUBE_VIDEO_LIST_PAGE,
  PEERTUBE_VIDEO_PAGE,
  peerTubeActionBar,
} from "./fixtures/peertube-markup";
import { APP_SHELL } from "./fixtures/status-page-markup";

const VIDEO_PATH = "/w/2oUuzr3vw5NXMytuWtxcBh";

function onlyPost(adapter: PeerTubePageAdapter): ExtractedPost {
  history.replaceState({}, "", VIDEO_PATH);
  document.body.innerHTML = PEERTUBE_VIDEO_PAGE;
  const [post] = adapter.extractPosts();
  if (post === undefined) throw new Error("no post extracted");
  return post;
}

function substituteLike(adapter: PeerTubePageAdapter): {
  post: ExtractedPost;
  substitute: HTMLElement;
} {
  const post = onlyPost(adapter);
  const substitute = adapter.replaceActionButton(post, "favourite");
  if (substitute === null) throw new Error("no like button");
  return { post, substitute };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState({}, "", "/");
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("PeerTubePageAdapter", () => {
  it.each([
    ["PeerTube", PEERTUBE_META, "", true],
    ["another platform", `<meta property="og:platform" content="Other">`, "", false],
    ["Misskey", MISSKEY_META, "", false],
    ["the Mastodon 4.x web client", "", APP_SHELL, false],
  ])("isSupportedPage: %s", (_case, head, body, expected) => {
    document.head.innerHTML = head;
    document.body.innerHTML = body;
    expect(new PeerTubePageAdapter().isSupportedPage()).toBe(expected);
  });

  it("tells a signed-in page by the access token its client keeps", () => {
    // Kept by the client whether or not anyone is signed in.
    localStorage.setItem("client_id", "id");
    localStorage.setItem("client_secret", "secret");
    expect(new PeerTubePageAdapter().hasSignedInSession()).toBe(false);
    localStorage.setItem("access_token", "token");
    expect(new PeerTubePageAdapter().hasSignedInSession()).toBe(true);
  });

  it("keeps its answer when another tab signs in", () => {
    const adapter = new PeerTubePageAdapter();
    expect(adapter.hasSignedInSession()).toBe(false);
    localStorage.setItem("access_token", "token");
    expect(adapter.hasSignedInSession()).toBe(false);
  });

  it("counts as signed out where the browser denies the page its storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
      clear: () => {},
    });
    expect(new PeerTubePageAdapter().hasSignedInSession()).toBe(false);
  });

  it("extracts the video of its page, by the location without the query", () => {
    history.replaceState({}, "", `${VIDEO_PATH}?start=1m30s`);
    document.body.innerHTML = PEERTUBE_VIDEO_PAGE;
    const posts = new PeerTubePageAdapter().extractPosts();
    expect(posts.map((post) => [post.postUrl, Object.keys(post.existingButtons)])).toEqual([
      [`${location.origin}${VIDEO_PATH}`, ["favourite"]],
    ]);
    expect(posts[0]?.existingButtons.favourite?.classList).toContain("action-button-like");
  });

  it("extracts the video of a page from PeerTube 3.x, which has no action bar component", () => {
    history.replaceState({}, "", "/videos/watch/1b72937b-db12-4592-844e-925271403514");
    document.body.innerHTML = PEERTUBE_V3_VIDEO_PAGE;
    const adapter = new PeerTubePageAdapter();
    const [post] = adapter.extractPosts();
    if (post === undefined) throw new Error("no post extracted");
    expect(Object.keys(post.existingButtons)).toEqual(["favourite"]);
    const copy = adapter.replaceActionButton(post, "favourite");
    expect(copy?.nextElementSibling).toBe(post.existingButtons.favourite);
  });

  it("extracts the video by its older path as well", () => {
    history.replaceState({}, "", "/videos/watch/0b4bd9f3-a14e-441b-9258-2948a3b7dc52");
    document.body.innerHTML = PEERTUBE_VIDEO_PAGE;
    expect(new PeerTubePageAdapter().extractPosts()).toHaveLength(1);
  });

  it.each([
    ["a playlist being played", "/w/p/8fbzbfwkmuxn8zH3CWGbfG", PEERTUBE_VIDEO_PAGE],
    ["a playlist being played, by its older path", "/videos/watch/playlist/8fbzbfwkmuxn8zH3CWGbfG", PEERTUBE_VIDEO_PAGE],
    ["a list of videos", "/videos/browse", PEERTUBE_VIDEO_LIST_PAGE],
    ["a video page still loading", VIDEO_PATH, "<my-app></my-app>"],
  ])("extracts nothing from %s", (_case, path, body) => {
    history.replaceState({}, "", path);
    document.body.innerHTML = body;
    expect(new PeerTubePageAdapter().extractPosts()).toEqual([]);
  });

  it("offers no like button where the video has none", () => {
    history.replaceState({}, "", VIDEO_PATH);
    document.body.innerHTML = PEERTUBE_VIDEO_PAGE;
    document.querySelector(".action-button-like")?.remove();
    const [post] = new PeerTubePageAdapter().extractPosts();
    expect(post?.existingButtons).toEqual({});
  });

  it("replaces the like button with a copy that takes PeerTube's liked look while active", () => {
    const adapter = new PeerTubePageAdapter();
    expect(supportsActionButtonReplacement(adapter)).toBe(true);
    const post = onlyPost(adapter);
    const original = post.existingButtons.favourite;
    if (original === undefined) throw new Error("no like button");
    // A copy made while the host shows the video as liked must not claim it is.
    original.classList.add("activated");
    original.setAttribute("aria-pressed", "true");

    const copy = adapter.replaceActionButton(post, "favourite");
    if (copy === null) throw new Error("no copy placed");
    expect(original.style.display).toBe("none");
    expect(copy.nextElementSibling).toBe(original);
    expect(copy.querySelector(".feather-thumbs-up")).not.toBeNull();
    expect(copy.hasAttribute("_ngcontent-ng-c8676288")).toBe(true);
    expect(copy.classList).not.toContain("activated");
    expect(copy.getAttribute("aria-pressed")).toBe("false");

    adapter.setActionButtonActive(copy, true);
    expect(copy.classList).toContain("activated");
    expect(copy.getAttribute("aria-pressed")).toBe("true");

    adapter.setActionButtonActive(copy, false);
    expect(copy.classList).not.toContain("activated");
    expect(copy.getAttribute("aria-pressed")).toBe("false");
  });

  it("finds the host's button again after replacing it, and restores it", () => {
    const adapter = new PeerTubePageAdapter();
    const post = onlyPost(adapter);
    const before = document.body.innerHTML;
    adapter.replaceActionButton(post, "favourite");

    const [again] = adapter.extractPosts();
    expect(again?.existingButtons.favourite).toBe(post.existingButtons.favourite);

    adapter.restoreActionButtons(post);
    expect(document.querySelectorAll("[data-faa-action]")).toHaveLength(0);
    expect(document.body.innerHTML.replaceAll(' style=""', "")).toBe(before);
  });

  it("replaces nothing it has no host button for", () => {
    const adapter = new PeerTubePageAdapter();
    expect(adapter.replaceActionButton(onlyPost(adapter), "boost")).toBeNull();
  });

  describe("isSubstituteInPlace", () => {
    function extractAgain(adapter: PeerTubePageAdapter): ExtractedPost {
      const [again] = adapter.extractPosts();
      if (again === undefined) throw new Error("no post extracted");
      return again;
    }

    it("holds for a substitute left as it was placed, on a fresh extraction too", () => {
      const adapter = new PeerTubePageAdapter();
      const { post, substitute } = substituteLike(adapter);
      expect(adapter.isSubstituteInPlace(post, "favourite", substitute)).toBe(true);
      expect(adapter.isSubstituteInPlace(extractAgain(adapter), "favourite", substitute)).toBe(
        true,
      );
    });

    it("holds once the copy shows the video as liked", () => {
      const adapter = new PeerTubePageAdapter();
      const { post, substitute } = substituteLike(adapter);
      adapter.setActionButtonActive(substitute, true);
      expect(adapter.isSubstituteInPlace(post, "favourite", substitute)).toBe(true);
    });

    it("fails once the client drops the substitute", () => {
      const adapter = new PeerTubePageAdapter();
      const { post, substitute } = substituteLike(adapter);
      substitute.remove();
      expect(adapter.isSubstituteInPlace(post, "favourite", substitute)).toBe(false);
    });

    // PeerTube keeps the action bar and its buttons when it moves to another
    // video, so the copy would go on liking the video it was made on.
    it("fails once the client moves to another video", () => {
      const adapter = new PeerTubePageAdapter();
      const { substitute } = substituteLike(adapter);
      history.pushState({}, "", "/w/2Xcjg9E1KXJLkLgXrb1os8");
      expect(adapter.isSubstituteInPlace(extractAgain(adapter), "favourite", substitute)).toBe(
        false,
      );
    });

    it("fails once the host's count changes", () => {
      const adapter = new PeerTubePageAdapter();
      const { post, substitute } = substituteLike(adapter);
      const count = post.existingButtons.favourite?.querySelector(".count");
      if (count == null) throw new Error("no count");
      count.textContent = "227";
      expect(adapter.isSubstituteInPlace(post, "favourite", substitute)).toBe(false);
    });

    it("fails for a substitute it did not make", () => {
      const adapter = new PeerTubePageAdapter();
      const { post, substitute } = substituteLike(adapter);
      expect(
        new PeerTubePageAdapter().isSubstituteInPlace(post, "favourite", substitute),
      ).toBe(false);
    });
  });

  it("finds the action bar however its count is drawn", () => {
    history.replaceState({}, "", VIDEO_PATH);
    document.body.innerHTML = peerTubeActionBar(0);
    const [post] = new PeerTubePageAdapter().extractPosts();
    expect(post?.existingButtons.favourite?.querySelector(".count")).toBeNull();
  });
});
