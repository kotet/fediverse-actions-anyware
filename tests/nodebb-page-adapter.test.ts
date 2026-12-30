import { afterEach, describe, expect, it } from "vitest";
import type { ExtractedPost } from "../src/core";
import { supportsActionButtonReplacement } from "../src/core";
import { NodeBBPageAdapter } from "../src/page-adapters";
import {
  NODEBB_GUEST_BODY_CLASS,
  NODEBB_SIGNED_IN_BODY_CLASS,
  nodebbPost,
  nodebbHeadLinks,
  nodebbTopic,
} from "./fixtures/nodebb-markup";
import { PEERTUBE_META } from "./fixtures/peertube-markup";
import { APP_SHELL } from "./fixtures/status-page-markup";

const REMOTE_PID = "https://cosocial.ca/users/johannab/statuses/116330345432517533";

function showTopic(posts: string, relativePath = ""): void {
  document.head.innerHTML = nodebbHeadLinks(relativePath);
  document.body.className = NODEBB_GUEST_BODY_CLASS;
  document.body.innerHTML = nodebbTopic(posts);
}

function onlyPost(adapter: NodeBBPageAdapter, post = nodebbPost("108393")): ExtractedPost {
  showTopic(post);
  const [extracted] = adapter.extractPosts();
  if (extracted === undefined) throw new Error("no post extracted");
  return extracted;
}

function existingKinds(posts: ExtractedPost[]): string[][] {
  return posts.map((post) => Object.keys(post.existingButtons));
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.className = "";
  document.body.innerHTML = "";
});

describe("NodeBBPageAdapter", () => {
  it.each([
    ["NodeBB, for a visitor", nodebbHeadLinks(), NODEBB_GUEST_BODY_CLASS, true],
    ["NodeBB, for a signed-in user", nodebbHeadLinks(), NODEBB_SIGNED_IN_BODY_CLASS, true],
    ["NodeBB below a path of its site", nodebbHeadLinks("/forum"), NODEBB_GUEST_BODY_CLASS, true],
    // What the client leaves after moving to another page, which it does by
    // taking the old page's classes off and putting the new one's on.
    ["NodeBB after the client has moved to another page", nodebbHeadLinks(), "page-status-200 theme-harmony user-guest skin-noskin page-category template-category", true],
    ["a page linking a manifest NodeBB's way alone", nodebbHeadLinks(), "", false],
    ["a page with NodeBB's classes alone", "", NODEBB_GUEST_BODY_CLASS, false],
    ["a page linking a manifest without credentials", `<link rel="manifest" href="/manifest.webmanifest">`, NODEBB_GUEST_BODY_CLASS, false],
    ["PeerTube", PEERTUBE_META, "", false],
  ])("isSupportedPage: %s", (_case, head, bodyClass, expected) => {
    document.head.innerHTML = head;
    document.body.className = bodyClass;
    expect(new NodeBBPageAdapter().isSupportedPage()).toBe(expected);
  });

  it("isSupportedPage: the Mastodon 4.x web client", () => {
    document.body.innerHTML = APP_SHELL;
    expect(new NodeBBPageAdapter().isSupportedPage()).toBe(false);
  });

  it("tells a signed-in page by the class of its body", () => {
    document.body.className = NODEBB_GUEST_BODY_CLASS;
    expect(new NodeBBPageAdapter().hasSignedInSession()).toBe(false);
    document.body.className = NODEBB_SIGNED_IN_BODY_CLASS;
    expect(new NodeBBPageAdapter().hasSignedInSession()).toBe(true);
  });

  it("extracts each post of the topic, by the URL its id names it at", () => {
    showTopic(nodebbPost("108393") + nodebbPost(REMOTE_PID));
    const posts = new NodeBBPageAdapter().extractPosts();
    expect(posts.map((post) => post.postUrl)).toEqual([
      `${location.origin}/post/108393`,
      REMOTE_PID,
    ]);
    expect(existingKinds(posts)).toEqual([
      ["reply", "favourite"],
      ["reply", "favourite"],
    ]);
    expect(posts[0]?.existingButtons.favourite?.getAttribute("component")).toBe("post/upvote");
    expect(posts[0]?.insertionTarget.getAttribute("component")).toBe("post/actions");
  });

  it("names a post of a forum served below a path of its site under that path", () => {
    showTopic(nodebbPost("108393"), "/forum");
    expect(new NodeBBPageAdapter().extractPosts()[0]?.postUrl).toBe(
      `${location.origin}/forum/post/108393`,
    );
  });

  it("extracts a reply shown under the post it replies to on its own", () => {
    showTopic(nodebbPost("108393", { replies: nodebbPost("108394", { votes: false }) }));
    const posts = new NodeBBPageAdapter().extractPosts();
    expect(posts.map((post) => post.postUrl)).toEqual([
      `${location.origin}/post/108393`,
      `${location.origin}/post/108394`,
    ]);
    // The reply's buttons are not taken for those of the post it is shown under.
    expect(existingKinds(posts)).toEqual([["reply", "favourite"], ["reply"]]);
    const [parent, reply] = posts;
    expect(parent?.insertionTarget.contains(reply?.insertionTarget ?? null)).toBe(false);
  });

  it("leaves the reply button of a deleted post alone", () => {
    showTopic(nodebbPost("108393", { classes: "deleted" }));
    expect(existingKinds(new NodeBBPageAdapter().extractPosts())).toEqual([["favourite"]]);
  });

  it("offers no upvote button where the forum does not count votes", () => {
    showTopic(nodebbPost("108393", { votes: false }));
    expect(existingKinds(new NodeBBPageAdapter().extractPosts())).toEqual([["reply"]]);
  });

  it.each([
    ["an id that is neither a number nor a URL", "abc"],
    ["an id that names no web page", "mailto:someone@example.com"],
  ])("extracts nothing for a post with %s", (_case, pid) => {
    showTopic(nodebbPost(pid));
    expect(new NodeBBPageAdapter().extractPosts()).toEqual([]);
  });

  it("extracts nothing from a page that is not a topic", () => {
    document.head.innerHTML = nodebbHeadLinks();
    document.body.innerHTML = `<div id="content"></div>`;
    expect(new NodeBBPageAdapter().extractPosts()).toEqual([]);
  });

  it("shows the copy of the reply button its host hides from visitors", () => {
    const adapter = new NodeBBPageAdapter();
    const post = onlyPost(adapter);
    const copy = adapter.replaceActionButton(post, "reply");
    if (copy === null) throw new Error("no copy placed");
    expect(copy.classList).not.toContain("hidden");
    expect(copy.hasAttribute("component")).toBe(false);
    expect(copy.querySelector(".fa-reply")).not.toBeNull();
    expect(copy.nextElementSibling).toBe(post.existingButtons.reply);
  });

  it("replaces the upvote button with a copy that takes NodeBB's upvoted look while active", () => {
    const adapter = new NodeBBPageAdapter();
    expect(supportsActionButtonReplacement(adapter)).toBe(true);
    const post = onlyPost(adapter);
    const original = post.existingButtons.favourite;
    if (original === undefined) throw new Error("no upvote button");
    // A copy made while the host shows the post as upvoted must not claim it is.
    original.classList.add("upvoted");

    const copy = adapter.replaceActionButton(post, "favourite");
    if (copy === null) throw new Error("no copy placed");
    expect(original.style.display).toBe("none");
    expect(copy.nextElementSibling).toBe(original);
    // The client handles the clicks of the buttons it finds by their component.
    expect(copy.hasAttribute("component")).toBe(false);
    expect(copy.querySelector(".fa-chevron-up")).not.toBeNull();
    expect(copy.classList).not.toContain("upvoted");
    expect(copy.getAttribute("aria-pressed")).toBe("false");

    adapter.setActionButtonActive(copy, true);
    expect(copy.classList).toContain("upvoted");
    expect(copy.style.backgroundColor).toBe("var(--btn-ghost-active-color)");
    expect(copy.getAttribute("aria-pressed")).toBe("true");

    adapter.setActionButtonActive(copy, false);
    expect(copy.classList).not.toContain("upvoted");
    expect(copy.style.backgroundColor).toBe("");
    expect(copy.getAttribute("aria-pressed")).toBe("false");
  });

  it("gives the reply button no active look", () => {
    const adapter = new NodeBBPageAdapter();
    const copy = adapter.replaceActionButton(onlyPost(adapter), "reply");
    if (copy === null) throw new Error("no copy placed");
    adapter.setActionButtonActive(copy, true);
    expect(copy.classList).not.toContain("upvoted");
    expect(copy.hasAttribute("aria-pressed")).toBe(false);
  });

  it("finds the host's buttons again after replacing them, and restores them", () => {
    const adapter = new NodeBBPageAdapter();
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

  it("replaces nothing it has no host button for", () => {
    const adapter = new NodeBBPageAdapter();
    const post = onlyPost(adapter);
    expect(adapter.replaceActionButton(post, "boost")).toBeNull();
    expect(adapter.replaceActionButton(post, "bookmark")).toBeNull();
  });

  describe("isSubstituteInPlace", () => {
    it("holds for a substitute left as it was placed, on a fresh extraction too", () => {
      const adapter = new NodeBBPageAdapter();
      const post = onlyPost(adapter);
      const substitute = adapter.replaceActionButton(post, "favourite");
      if (substitute === null) throw new Error("no copy placed");
      adapter.setActionButtonActive(substitute, true);
      expect(adapter.isSubstituteInPlace(post, "favourite", substitute)).toBe(true);
      const [again] = adapter.extractPosts();
      if (again === undefined) throw new Error("no post extracted");
      expect(adapter.isSubstituteInPlace(again, "favourite", substitute)).toBe(true);
    });

    it("fails once the client drops the substitute", () => {
      const adapter = new NodeBBPageAdapter();
      const post = onlyPost(adapter);
      const substitute = adapter.replaceActionButton(post, "favourite");
      if (substitute === null) throw new Error("no copy placed");
      substitute.remove();
      expect(adapter.isSubstituteInPlace(post, "favourite", substitute)).toBe(false);
    });
  });
});
