import { afterEach, describe, expect, it } from "vitest";
import type { ButtonKind, ExtractedPost } from "../src/core";
import { supportsActionButtonReplacement } from "../src/core";
import { PixelfedPageAdapter } from "../src/page-adapters";
import { MISSKEY_META } from "./fixtures/misskey-markup";
import { PEERTUBE_META } from "./fixtures/peertube-markup";
import {
  PIXELFED_CONVERSATION_ACTION_BAR,
  PIXELFED_CONVERSATION_PAGE,
  PIXELFED_PROFILE_PAGE,
  pixelfedApp,
  pixelfedPostLinks,
  pixelfedPostModal,
  pixelfedPostPage,
  type ActionBarOptions,
} from "./fixtures/pixelfed-markup";
import { APP_SHELL } from "./fixtures/status-page-markup";

const POST_PATH = "/p/suburbanindividual/1038150017690889213";
const COMMENT_PATH = "/p/Alessa-Rae/1041927347358695258";

function here(path: string): string {
  return `${location.origin}${path}`;
}

/** Puts the page the server delivers for `path` in place, with `contents` drawn by the client. */
function servePage(path: string, contents: string, guest = true): void {
  history.replaceState({}, "", path);
  document.head.innerHTML = pixelfedPostLinks(here(path));
  document.body.innerHTML = pixelfedApp(guest, contents);
}

function onlyPost(adapter: PixelfedPageAdapter, options?: ActionBarOptions): ExtractedPost {
  servePage(POST_PATH, pixelfedPostPage(options));
  const [post] = adapter.extractPosts();
  if (post === undefined) throw new Error("no post extracted");
  return post;
}

function substitute(adapter: PixelfedPageAdapter, post: ExtractedPost, kind: ButtonKind): HTMLElement {
  const copy = adapter.replaceActionButton(post, kind);
  if (copy === null) throw new Error(`no ${kind} button`);
  return copy;
}

function fills(button: HTMLElement): (string | null)[] {
  return [...button.querySelectorAll("svg path")].map((path) => path.getAttribute("fill"));
}

afterEach(() => {
  history.replaceState({}, "", "/");
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("PixelfedPageAdapter", () => {
  it.each([
    ["Pixelfed", "", pixelfedApp(), true],
    ["another client's #app", "", `<div id="app" data-v-app=""></div>`, false],
    ["Misskey", MISSKEY_META, "", false],
    ["PeerTube", PEERTUBE_META, "", false],
    ["the Mastodon 4.x web client", "", APP_SHELL, false],
  ])("isSupportedPage: %s", (_case, head, body, expected) => {
    document.head.innerHTML = head;
    document.body.innerHTML = body;
    expect(new PixelfedPageAdapter().isSupportedPage()).toBe(expected);
  });

  it("tells a signed-in page by what the server writes on the mount point", () => {
    document.body.innerHTML = pixelfedApp(true);
    expect(new PixelfedPageAdapter().hasSignedInSession()).toBe(false);
    document.body.innerHTML = pixelfedApp(false);
    expect(new PixelfedPageAdapter().hasSignedInSession()).toBe(true);
  });

  it("extracts the post of its page with all four of its buttons", () => {
    const post = onlyPost(new PixelfedPageAdapter());
    expect(post.postUrl).toBe(here(POST_PATH));
    expect(
      Object.entries(post.existingButtons).map(([kind, button]) => [kind, button.getAttribute("aria-label")]),
    ).toEqual([
      ["reply", "Comment"],
      ["boost", "Share"],
      ["favourite", "Like"],
      ["bookmark", "Bookmark"],
    ]);
    expect(post.insertionTarget.classList).toContain("h-12");
  });

  it("names the post by the server's ActivityPub link while the location is the page it served", () => {
    history.replaceState({}, "", POST_PATH);
    document.head.innerHTML = `<link rel="canonical" href="${here(POST_PATH)}"><link rel="alternate" type="application/activity+json" href="https://pixelfed.example/p/someone/1">`;
    document.body.innerHTML = pixelfedApp(true, pixelfedPostPage());
    expect(new PixelfedPageAdapter().extractPosts()[0]?.postUrl).toBe("https://pixelfed.example/p/someone/1");
  });

  it("names a post of this server by the location once the client has moved to it", () => {
    servePage(POST_PATH, pixelfedPostPage());
    history.pushState({}, "", COMMENT_PATH);
    expect(new PixelfedPageAdapter().extractPosts()[0]?.postUrl).toBe(here(COMMENT_PATH));
  });

  it("extracts nothing for a post from another server once the client has moved to it", () => {
    servePage(POST_PATH, pixelfedPostPage());
    history.pushState({}, "", "/p/stux@mstdn.social/1041884231415937609");
    expect(new PixelfedPageAdapter().extractPosts()).toEqual([]);
  });

  it("finds the comment button by its label with the count", () => {
    const post = onlyPost(new PixelfedPageAdapter(), { commentLabel: "Comment, 13 comments" });
    expect(post.existingButtons.reply?.getAttribute("aria-label")).toBe("Comment, 13 comments");
  });

  it("offers no reply where comments are turned off, nor a boost where the post is not public", () => {
    const post = onlyPost(new PixelfedPageAdapter(), { commentsOff: true, shareable: false });
    expect(Object.keys(post.existingButtons)).toEqual(["favourite", "bookmark"]);
  });

  it("extracts the post of a text post's page, which has no bookmark button", () => {
    servePage(COMMENT_PATH, PIXELFED_CONVERSATION_PAGE);
    const [post] = new PixelfedPageAdapter().extractPosts();
    expect(
      Object.entries(post?.existingButtons ?? {}).map(([kind, button]) => [kind, button.getAttribute("aria-label")]),
    ).toEqual([
      ["reply", "Reply"],
      ["boost", "Share"],
      ["favourite", "Like"],
    ]);
  });

  it.each([
    ["a profile", "/@suburbanindividual", PIXELFED_PROFILE_PAGE],
    ["a post page still loading", POST_PATH, `<main><p class="text-mute">Loading.</p></main>`],
  ])("extracts nothing from %s", (_case, path, contents) => {
    servePage(path, contents);
    expect(new PixelfedPageAdapter().extractPosts()).toEqual([]);
  });

  it("looks for the post in the modal the client opened it in, not on the post behind", () => {
    servePage(POST_PATH, pixelfedPostPage());
    history.pushState({ backgroundView: POST_PATH }, "", COMMENT_PATH);
    document.getElementById("app")?.insertAdjacentHTML(
      "beforeend",
      pixelfedPostModal(PIXELFED_CONVERSATION_ACTION_BAR),
    );
    const [post] = new PixelfedPageAdapter().extractPosts();
    expect(post?.postUrl).toBe(here(COMMENT_PATH));
    expect(post?.insertionTarget.closest('[role="dialog"]')).not.toBeNull();
    expect(post?.existingButtons.reply?.getAttribute("aria-label")).toBe("Reply");
  });

  it("extracts nothing while the modal a post is to be shown in is not there yet", () => {
    servePage(POST_PATH, pixelfedPostPage());
    history.pushState({ backgroundView: POST_PATH }, "", COMMENT_PATH);
    expect(new PixelfedPageAdapter().extractPosts()).toEqual([]);
  });

  it("extracts nothing while a modal without a post is open over it", () => {
    servePage(POST_PATH, pixelfedPostPage());
    document.getElementById("app")?.insertAdjacentHTML("beforeend", pixelfedPostModal("<p>Likes</p>"));
    expect(new PixelfedPageAdapter().extractPosts()).toEqual([]);
  });

  it("replaces a button with a copy that leaves the host's behaviour behind", () => {
    const adapter = new PixelfedPageAdapter();
    expect(supportsActionButtonReplacement(adapter)).toBe(true);
    const post = onlyPost(adapter);
    const original = post.existingButtons.boost;
    const copy = substitute(adapter, post, "boost");
    expect(original?.style.display).toBe("none");
    expect(copy.nextElementSibling).toBe(original);
    for (const attribute of ["aria-haspopup", "aria-expanded", "data-share-menu"]) {
      expect(copy.hasAttribute(attribute)).toBe(false);
    }
  });

  it("finds the host's buttons again past the copies in front of them", () => {
    const adapter = new PixelfedPageAdapter();
    const post = onlyPost(adapter);
    for (const kind of ["reply", "boost", "favourite", "bookmark"] as const) substitute(adapter, post, kind);
    const [again] = adapter.extractPosts();
    expect(again?.existingButtons).toEqual(post.existingButtons);
    expect(again?.insertionTarget).toBe(post.insertionTarget);
  });

  it("gives a like the colour and the filled heart Pixelfed gives it", () => {
    const adapter = new PixelfedPageAdapter();
    const post = onlyPost(adapter);
    // A copy made while the host shows the post as liked must not claim it is.
    const original = post.existingButtons.favourite;
    original?.classList.add("text-like");
    original?.setAttribute("aria-pressed", "true");
    original?.querySelector("path")?.setAttribute("fill", "currentColor");

    const copy = substitute(adapter, post, "favourite");
    expect(copy.classList).not.toContain("text-like");
    expect(copy.getAttribute("aria-pressed")).toBe("false");
    expect(fills(copy)).toEqual(["none"]);

    adapter.setActionButtonActive(copy, true);
    expect(copy.classList).toContain("text-like");
    expect(copy.getAttribute("aria-pressed")).toBe("true");
    expect(fills(copy)).toEqual(["currentColor"]);

    adapter.setActionButtonActive(copy, false);
    expect(copy.classList).not.toContain("text-like");
    expect(fills(copy)).toEqual(["none"]);
  });

  it("gives a boost the accent colour, leaving its icon unfilled", () => {
    const adapter = new PixelfedPageAdapter();
    const copy = substitute(adapter, onlyPost(adapter), "boost");
    adapter.setActionButtonActive(copy, true);
    expect(copy.classList).toContain("text-accent");
    expect(fills(copy)).toEqual(["none", "none"]);
  });

  it("gives a bookmark the filled icon alone", () => {
    const adapter = new PixelfedPageAdapter();
    const copy = substitute(adapter, onlyPost(adapter), "bookmark");
    adapter.setActionButtonActive(copy, true);
    expect(copy.getAttribute("aria-pressed")).toBe("true");
    expect(fills(copy)).toEqual(["currentColor"]);
    expect(copy.classList).not.toContain("text-like");
    expect(copy.classList).not.toContain("text-accent");
  });

  it("strips the pressed state from a text post's share button", () => {
    const adapter = new PixelfedPageAdapter();
    servePage(COMMENT_PATH, PIXELFED_CONVERSATION_PAGE);
    const [post] = adapter.extractPosts();
    if (post === undefined) throw new Error("no post extracted");
    const copy = substitute(adapter, post, "boost");
    expect(copy.hasAttribute("data-conversation-share")).toBe(false);
    expect(copy.hasAttribute("aria-pressed")).toBe(false);
  });

  it("keeps a substitute in place until the client moves to another post", () => {
    const adapter = new PixelfedPageAdapter();
    const post = onlyPost(adapter);
    const copy = substitute(adapter, post, "favourite");
    expect(adapter.isSubstituteInPlace(post, "favourite", copy)).toBe(true);

    // The client keeps the action bar when it moves to another post of the same layout.
    history.pushState({}, "", "/p/suburbanindividual/1043086072132739359");
    const [moved] = adapter.extractPosts();
    if (moved === undefined) throw new Error("no post extracted");
    expect(moved.insertionTarget).toBe(post.insertionTarget);
    expect(adapter.isSubstituteInPlace(moved, "favourite", copy)).toBe(false);
  });

  it("restores the host's buttons", () => {
    const adapter = new PixelfedPageAdapter();
    const post = onlyPost(adapter);
    substitute(adapter, post, "favourite");
    substitute(adapter, post, "bookmark");
    adapter.restoreActionButtons(post);
    expect(document.querySelectorAll("[data-faa-action]")).toHaveLength(0);
    expect(post.existingButtons.favourite?.style.display).toBe("");
    expect(post.existingButtons.bookmark?.style.display).toBe("");
  });
});
