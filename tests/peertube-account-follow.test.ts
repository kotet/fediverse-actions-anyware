// @vitest-environment-options {"url": "https://peertube.org"}
import { afterEach, describe, expect, it } from "vitest";
import type { ExtractedAccount } from "../src/core";
import { PeerTubePageAdapter } from "../src/page-adapters";
import {
  PEERTUBE_ACCOUNT_HEADER,
  peerTubeAccountChannels,
  peerTubeChannelHeader,
  peerTubeSearchChannel,
  peerTubeV3SubscribeButton,
  peerTubeVideoChannelRow,
} from "./fixtures/peertube-markup";

function serve(path: string, contents: string): void {
  history.replaceState({}, "", path);
  document.body.innerHTML = `<my-app>${contents}</my-app>`;
}

function extract(): ExtractedAccount[] {
  return new PeerTubePageAdapter().extractAccounts();
}

function only(accounts: ExtractedAccount[]): ExtractedAccount {
  expect(accounts).toHaveLength(1);
  const [account] = accounts;
  if (account === undefined) throw new Error("no channel was extracted");
  return account;
}

function substitute(account: ExtractedAccount): {
  adapter: PeerTubePageAdapter;
  copy: HTMLElement;
} {
  const adapter = new PeerTubePageAdapter();
  const copy = adapter.replaceActionButton(account, "follow");
  if (copy === null) throw new Error("no subscribe button");
  return { adapter, copy };
}

afterEach(() => {
  history.replaceState({}, "", "/");
  document.body.innerHTML = "";
});

describe("PeerTubePageAdapter.extractAccounts", () => {
  it("extracts both of a channel's page's subscribe buttons, by the location", () => {
    serve(
      "/c/funfacts.de@tube.funfacts.de/videos",
      peerTubeChannelHeader("funfacts.de@tube.funfacts.de"),
    );
    const accounts = extract();
    expect(accounts.map((account) => account.acct)).toEqual([
      "funfacts.de@tube.funfacts.de",
      "funfacts.de@tube.funfacts.de",
    ]);
    for (const account of accounts) {
      expect(account.existingButtons.follow?.textContent?.trim()).toBe("Subscribe");
      expect(account.insertionTarget.classList).toContain("btn-group");
    }
  });

  it("gives one of the server's own channels the server's domain", () => {
    serve("/c/peertube_project/videos", peerTubeChannelHeader("peertube_project"));
    expect(extract().map((account) => account.acct)).toEqual([
      "peertube_project@peertube.org",
      "peertube_project@peertube.org",
    ]);
  });

  it("reads a channel's page by the path PeerTube 3.x gives it", () => {
    serve(
      "/video-channels/projetsre/videos",
      peerTubeChannelHeader("projetsre", peerTubeV3SubscribeButton()),
    );
    expect(extract().map((account) => account.acct)).toEqual([
      "projetsre@peertube.org",
      "projetsre@peertube.org",
    ]);
  });

  it("extracts the channel of a video by its link under the player", () => {
    serve(
      "/w/cdX4qhbkzDY3JJxwTTjKQS",
      peerTubeVideoChannelRow(
        "/c/funfacts.de@tube.funfacts.de",
        "/a/funfacts@tube.funfacts.de",
      ),
    );
    expect(only(extract()).acct).toBe("funfacts.de@tube.funfacts.de");
  });

  it("leaves the button of a video whose channel the row does not link", () => {
    serve("/w/cdX4qhbkzDY3JJxwTTjKQS", peerTubeVideoChannelRow(null, "/a/owner"));
    expect(extract()).toEqual([]);
  });

  it("extracts each channel in the list of an account's channels", () => {
    serve(
      "/a/owner/video-channels",
      PEERTUBE_ACCOUNT_HEADER + peerTubeAccountChannels(["first", "second@other.example"]),
    );
    expect(extract().map((account) => account.acct)).toEqual([
      "first@peertube.org",
      "second@other.example",
    ]);
  });

  it("leaves the account's button that subscribes to all of its channels", () => {
    serve("/a/owner/video-channels", PEERTUBE_ACCOUNT_HEADER);
    expect(extract()).toEqual([]);
  });

  it("extracts a channel the search found, on this server or by its own server's page", () => {
    serve(
      "/search",
      peerTubeSearchChannel("/c/local_channel") +
        peerTubeSearchChannel("https://tube.funfacts.de/video-channels/funfacts.de"),
    );
    expect(extract().map((account) => account.acct)).toEqual([
      "local_channel@peertube.org",
      "funfacts.de@tube.funfacts.de",
    ]);
  });

  it("passes over a substitute it placed, finding the host's button again", () => {
    serve("/c/peertube_project/videos", peerTubeChannelHeader("peertube_project"));
    const [first] = extract();
    if (first === undefined) throw new Error("no channel was extracted");
    const { copy } = substitute(first);
    const again = extract();
    expect(again).toHaveLength(2);
    expect(again.map((account) => account.existingButtons.follow)).not.toContain(copy);
  });
});

describe("PeerTubePageAdapter on a subscribe button", () => {
  it("replaces it with a plain button that opens no menu", () => {
    serve("/c/peertube_project/videos", peerTubeChannelHeader("peertube_project"));
    const [account] = extract();
    if (account === undefined) throw new Error("no channel was extracted");
    const { copy } = substitute(account);
    expect(copy.classList).not.toContain("dropdown-toggle");
    expect(copy.classList).toContain("last-in-group");
    expect(copy.hasAttribute("ngbdropdowntoggle")).toBe(false);
    expect(copy.hasAttribute("aria-expanded")).toBe(false);
    expect(account.existingButtons.follow?.style.display).toBe("none");
  });

  it("takes the look of a subscribed channel's button while active", () => {
    serve("/c/peertube_project/videos", peerTubeChannelHeader("peertube_project"));
    const [account] = extract();
    if (account === undefined) throw new Error("no channel was extracted");
    const { adapter, copy } = substitute(account);
    expect(copy.classList).toContain("primary-button");
    adapter.setActionButtonActive(copy, true);
    expect(copy.classList).toContain("secondary-button");
    expect(copy.classList).not.toContain("primary-button");
    expect(copy.getAttribute("aria-pressed")).toBe("true");
    adapter.setActionButtonActive(copy, false);
    expect(copy.classList).toContain("primary-button");
    expect(copy.classList).not.toContain("secondary-button");
  });

  it("no longer counts a substitute in place once the page moves to another channel", () => {
    serve("/c/peertube_project/videos", peerTubeChannelHeader("peertube_project"));
    const [account] = extract();
    if (account === undefined) throw new Error("no channel was extracted");
    const { adapter, copy } = substitute(account);
    expect(adapter.isSubstituteInPlace(account, "follow", copy)).toBe(true);
    // The client keeps the page, and the buttons, when it moves to another channel.
    history.replaceState({}, "", "/c/another_channel/videos");
    const [moved] = adapter.extractAccounts();
    if (moved === undefined) throw new Error("no channel was extracted");
    expect(moved.acct).toBe("another_channel@peertube.org");
    expect(adapter.isSubstituteInPlace(moved, "follow", copy)).toBe(false);
  });
});
