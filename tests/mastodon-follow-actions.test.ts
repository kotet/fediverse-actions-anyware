import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleMastodonActionRequest } from "../src/background/mastodon-action-handler";
import { MastodonHomeAccount, forgetRememberedResolutions } from "../src/mastodon";

/**
 * Covers following an account through the home instance: the request the
 * content script sends, and the background resolving the account's address on
 * the home instance before following or unfollowing it there.
 */

const HOME_INSTANCE = "home.example";
const ACCT = "someone@remote.example";
const RESOLVED_ACCOUNT_ID = "42";

interface FetchCall {
  url: string;
  method: string;
  authorization: string | null;
}

let fetchCalls: FetchCall[];

interface ApiAnswers {
  /** The accounts the search reports. */
  searched?: ReadonlyArray<{ id: string; acct: string; username: string }>;
  /** The relationship the follow and unfollow endpoints answer with. */
  relationship?: Record<string, unknown>;
  /** HTTP status of the follow and unfollow endpoints. */
  actionStatus?: number;
}

function stubMastodonApi(answers: ApiAnswers = {}): void {
  fetchCalls = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    fetchCalls.push({
      url,
      method: init?.method ?? "GET",
      authorization: headers.Authorization ?? null,
    });
    const isSearch = url.includes("/api/v2/search");
    const body = isSearch
      ? {
          accounts: answers.searched ?? [
            { id: RESOLVED_ACCOUNT_ID, acct: ACCT, username: "someone" },
          ],
          statuses: [],
          hashtags: [],
        }
      : (answers.relationship ?? {
          id: RESOLVED_ACCOUNT_ID,
          following: url.endsWith("/follow"),
          requested: false,
        });
    const status = isSearch ? 200 : (answers.actionStatus ?? 200);
    return { ok: status < 400, status, statusText: "", json: async () => body };
  });
}

function stubBackgroundStorage(): void {
  const storage: Record<string, unknown> = {
    homeAccountStore: {
      accounts: [
        { id: "m1", software: "mastodon", label: "Home", mastodonInstance: HOME_INSTANCE },
      ],
      activeAccountId: "m1",
    },
    mastodonCredentials_m1: {
      instance: HOME_INSTANCE,
      clientId: "c",
      clientSecret: "s",
      redirectUri: "https://redirect.example/",
      accessToken: "token",
    },
  };
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: async (key: string) => (key in storage ? { [key]: storage[key] } : {}),
      },
    },
  });
}

function follow(direction: "apply" | "undo", acct = ACCT) {
  return handleMastodonActionRequest({
    type: "mastodon:perform-account-action",
    accountId: "m1",
    action: "follow",
    direction,
    acct,
  });
}

function searchCalls(): FetchCall[] {
  return fetchCalls.filter((call) => call.url.includes("/api/v2/search"));
}

beforeEach(() => {
  forgetRememberedResolutions();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MastodonHomeAccount account actions", () => {
  let sendMessage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sendMessage = vi.fn().mockResolvedValue({ ok: true, active: true });
    vi.stubGlobal("browser", { runtime: { sendMessage } });
    vi.stubGlobal("fetch", () => {
      throw new Error("the home instance must not be contacted from here");
    });
  });

  it("asks the background script to follow", async () => {
    await new MastodonHomeAccount("m1", HOME_INSTANCE).performAccountAction(
      "follow",
      "apply",
      ACCT,
    );
    expect(sendMessage).toHaveBeenCalledWith({
      type: "mastodon:perform-account-action",
      accountId: "m1",
      action: "follow",
      direction: "apply",
      acct: ACCT,
    });
  });

  it("asks the background script to start resolving the account", async () => {
    await new MastodonHomeAccount("m1", HOME_INSTANCE).startResolvingAccount(ACCT);
    expect(sendMessage).toHaveBeenCalledWith({
      type: "mastodon:start-resolving-account",
      accountId: "m1",
      acct: ACCT,
    });
  });

  it("returns failed when the background script cannot be reached", async () => {
    sendMessage.mockRejectedValue(new Error("Receiving end does not exist"));
    const result = await new MastodonHomeAccount("m1", HOME_INSTANCE).performAccountAction(
      "follow",
      "apply",
      ACCT,
    );
    expect(result).toMatchObject({ ok: false, error: { kind: "failed" } });
  });
});

describe("handleMastodonActionRequest for following", () => {
  beforeEach(() => {
    stubBackgroundStorage();
    stubMastodonApi();
  });

  it("resolves the address with an account search that fetches unknown accounts", async () => {
    await follow("apply");
    const search = new URL(searchCalls()[0]?.url ?? "");
    expect(search.host).toBe(HOME_INSTANCE);
    expect(search.searchParams.get("q")).toBe(ACCT);
    expect(search.searchParams.get("type")).toBe("accounts");
    expect(search.searchParams.get("resolve")).toBe("true");
    expect(searchCalls()[0]?.authorization).toBe("Bearer token");
  });

  it.each([
    ["apply", "follow", true],
    ["undo", "unfollow", false],
  ] as const)(
    "%s calls %s on the resolved account and returns the resulting state",
    async (direction, path, expectedActive) => {
      const result = await follow(direction);
      expect(result).toEqual({ ok: true, active: expectedActive, pendingApproval: false });
      expect(fetchCalls.at(-1)).toEqual({
        url: `https://${HOME_INSTANCE}/api/v1/accounts/${RESOLVED_ACCOUNT_ID}/${path}`,
        method: "POST",
        authorization: "Bearer token",
      });
    },
  );

  it("reports a request to a locked account as active and awaiting approval", async () => {
    stubMastodonApi({ relationship: { following: false, requested: true } });
    expect(await follow("apply")).toEqual({
      ok: true,
      active: true,
      pendingApproval: true,
    });
  });

  it("reports what the instance says rather than what was asked for", async () => {
    stubMastodonApi({ relationship: { following: true, requested: false } });
    expect(await follow("undo")).toEqual({
      ok: true,
      active: true,
      pendingApproval: false,
    });
  });

  it("falls back on the direction asked for when the instance reports neither field", async () => {
    stubMastodonApi({ relationship: {} });
    expect(await follow("apply")).toEqual({ ok: true, active: true });
  });

  it("does not follow an account the search only matched loosely", async () => {
    stubMastodonApi({
      searched: [
        { id: "7", acct: "someone@elsewhere.example", username: "someone" },
        { id: "8", acct: "someone_else@remote.example", username: "someone_else" },
      ],
    });
    expect(await follow("apply")).toMatchObject({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(fetchCalls.some((call) => call.method === "POST")).toBe(false);
  });

  it("picks the exact match out of several results, ignoring case", async () => {
    stubMastodonApi({
      searched: [
        { id: "7", acct: "someone@elsewhere.example", username: "someone" },
        { id: "8", acct: "SomeOne@Remote.example", username: "SomeOne" },
      ],
    });
    await follow("apply");
    expect(fetchCalls.at(-1)?.url).toBe(`https://${HOME_INSTANCE}/api/v1/accounts/8/follow`);
  });

  it("takes an account of the home instance, which the search writes without a domain", async () => {
    stubMastodonApi({ searched: [{ id: "9", acct: "local", username: "local" }] });
    await follow("apply", `local@${HOME_INSTANCE}`);
    expect(fetchCalls.at(-1)?.url).toBe(`https://${HOME_INSTANCE}/api/v1/accounts/9/follow`);
  });

  it("reports an account the home instance cannot find", async () => {
    stubMastodonApi({ searched: [] });
    expect(await follow("apply")).toEqual({
      ok: false,
      error: { kind: "not-found", message: "Account not found" },
    });
  });

  it("reports an account the home account may not follow as forbidden", async () => {
    stubMastodonApi({ actionStatus: 403 });
    expect(await follow("apply")).toMatchObject({ ok: false, error: { kind: "forbidden" } });
  });

  it("resolves the account once for following and unfollowing it again", async () => {
    await follow("apply");
    await follow("undo");
    expect(searchCalls()).toHaveLength(1);
  });

  it("shares a resolution started by a press with the click that follows it", async () => {
    const pressed = handleMastodonActionRequest({
      type: "mastodon:start-resolving-account",
      accountId: "m1",
      acct: ACCT,
    });
    await follow("apply");
    await pressed;
    expect(searchCalls()).toHaveLength(1);
  });

  it("forgets account resolutions along with post resolutions", async () => {
    await follow("apply");
    forgetRememberedResolutions();
    await follow("apply");
    expect(searchCalls()).toHaveLength(2);
  });

  it("reports an unknown account id without contacting anything", async () => {
    const result = await handleMastodonActionRequest({
      type: "mastodon:perform-account-action",
      accountId: "nobody",
      action: "follow",
      direction: "apply",
      acct: ACCT,
    });
    expect(result).toMatchObject({ ok: false, error: { kind: "failed" } });
    expect(fetchCalls).toEqual([]);
  });
});
