import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ActionStateMemory,
  buildActionButtons,
  buildFollowButtons,
} from "../src/app";
import type {
  AccountActionKind,
  ActionButtonSpec,
  ActionDirection,
  ActionResult,
  ApiActionKind,
  ExtractedAccount,
  ExtractedPost,
  HomeAccount,
  PostActionKind,
} from "../src/core";

/**
 * Covers what the app layer adds between the home account and the render mode:
 * the direction a click carries through, and the states actions leave on posts
 * and accounts outliving the buttons that showed them.
 */

const POST_URL = "https://remote.example/@someone/1";

const post: ExtractedPost = {
  postUrl: POST_URL,
  existingButtons: {},
  insertionTarget: document.createElement("div"),
};

/** A home account that answers as asked and records what it was asked. */
class RecordingHomeAccount implements HomeAccount {
  readonly performedActions: Array<[ApiActionKind, ActionDirection]> = [];
  readonly performedAccountActions: Array<[AccountActionKind, ActionDirection, string]> =
    [];
  readonly resolvedPosts: string[] = [];
  readonly resolvedAccounts: string[] = [];
  /** What every API action answers, so a test can make one fail or disagree. */
  answer: ActionResult | undefined;

  async getAuthState(): Promise<"authenticated"> {
    return "authenticated";
  }

  async authenticate(): Promise<void> {}

  async logout(): Promise<void> {}

  async deleteStoredCredentials(): Promise<void> {}

  async performAction(
    action: ApiActionKind,
    direction: ActionDirection,
  ): Promise<ActionResult> {
    this.performedActions.push([action, direction]);
    return this.answer ?? { ok: true, active: direction === "apply" };
  }

  async openPost(): Promise<ActionResult> {
    return { ok: true, active: null };
  }

  async startResolvingPost(postUrl: string): Promise<void> {
    this.resolvedPosts.push(postUrl);
  }

  async performAccountAction(
    action: AccountActionKind,
    direction: ActionDirection,
    acct: string,
  ): Promise<ActionResult> {
    this.performedAccountActions.push([action, direction, acct]);
    return this.answer ?? { ok: true, active: direction === "apply" };
  }

  async startResolvingAccount(acct: string): Promise<void> {
    this.resolvedAccounts.push(acct);
  }
}

function buttonFor(
  buttons: readonly ActionButtonSpec[],
  kind: PostActionKind,
): ActionButtonSpec {
  const button = buttons.find((candidate) => candidate.kind === kind);
  if (button === undefined) throw new Error(`no ${kind} button was built`);
  return button;
}

describe("buildActionButtons", () => {
  let account: RecordingHomeAccount;
  let stateMemory: ActionStateMemory;

  beforeEach(() => {
    vi.stubGlobal("browser", {
      i18n: { getMessage: (key: string) => key },
    });
    account = new RecordingHomeAccount();
    stateMemory = new ActionStateMemory();
  });

  it("builds the four actions", () => {
    const kinds = buildActionButtons(account, post, stateMemory).map(
      (button) => button.kind,
    );
    expect(kinds).toEqual(["favourite", "boost", "bookmark", "reply"]);
  });

  it.each(["apply", "undo"] as const)(
    "passes the click direction %s on to the home account as is",
    async (direction) => {
      const buttons = buildActionButtons(account, post, stateMemory);
      await buttonFor(buttons, "boost").onClick(direction);
      expect(account.performedActions).toEqual([["boost", direction]]);
    },
  );

  it("starts resolving the post ahead when told of a press", () => {
    buildActionButtons(account, post, stateMemory)[0]?.onPressStart();
    expect(account.resolvedPosts).toEqual([POST_URL]);
  });

  it("carries a state reached by an action over to the buttons built next", async () => {
    await buttonFor(
      buildActionButtons(account, post, stateMemory),
      "favourite",
    ).onClick("apply");

    const rebuilt = buildActionButtons(account, post, stateMemory);
    expect(buttonFor(rebuilt, "favourite").initiallyActive).toBe(true);
    // Only the action that was taken; the post's other buttons are untouched.
    expect(buttonFor(rebuilt, "boost").initiallyActive).toBe(false);
  });

  it("carries an undone state over as well", async () => {
    const buttons = buildActionButtons(account, post, stateMemory);
    await buttonFor(buttons, "favourite").onClick("apply");
    await buttonFor(buttons, "favourite").onClick("undo");

    expect(
      buttonFor(buildActionButtons(account, post, stateMemory), "favourite")
        .initiallyActive,
    ).toBe(false);
  });

  it("remembers the state the home account reports, not the direction asked for", async () => {
    account.answer = { ok: true, active: true };
    await buttonFor(
      buildActionButtons(account, post, stateMemory),
      "favourite",
    ).onClick("undo");

    expect(
      buttonFor(buildActionButtons(account, post, stateMemory), "favourite")
        .initiallyActive,
    ).toBe(true);
  });

  it("does not remember a failed result", async () => {
    account.answer = { ok: false, error: { kind: "network", message: "boom" } };
    await buttonFor(
      buildActionButtons(account, post, stateMemory),
      "favourite",
    ).onClick("apply");

    expect(
      buttonFor(buildActionButtons(account, post, stateMemory), "favourite")
        .initiallyActive,
    ).toBe(false);
  });

  it("does not remember a reply, which leaves no state, even when it succeeds", async () => {
    await buttonFor(buildActionButtons(account, post, stateMemory), "reply").onClick(
      "apply",
    );

    expect(
      buttonFor(buildActionButtons(account, post, stateMemory), "reply")
        .initiallyActive,
    ).toBe(false);
  });

  it("returns the buttons to inactive once the memory is dropped", async () => {
    await buttonFor(
      buildActionButtons(account, post, stateMemory),
      "favourite",
    ).onClick("apply");

    // What the content script does whenever the extension's storage changes.
    stateMemory.forgetAll();
    expect(
      buttonFor(buildActionButtons(account, post, stateMemory), "favourite")
        .initiallyActive,
    ).toBe(false);
  });

  it("keeps a separate memory for each post", async () => {
    await buttonFor(
      buildActionButtons(account, post, stateMemory),
      "favourite",
    ).onClick("apply");

    const otherPost: ExtractedPost = { ...post, postUrl: `${POST_URL}0` };
    expect(
      buttonFor(buildActionButtons(account, otherPost, stateMemory), "favourite")
        .initiallyActive,
    ).toBe(false);
  });
});

describe("buildFollowButtons", () => {
  const ACCT = "someone@remote.example";
  const target: ExtractedAccount = {
    acct: ACCT,
    existingButtons: {},
    insertionTarget: document.createElement("div"),
  };

  let account: RecordingHomeAccount;
  let stateMemory: ActionStateMemory;

  beforeEach(() => {
    vi.stubGlobal("browser", {
      i18n: { getMessage: (key: string) => key },
    });
    account = new RecordingHomeAccount();
    stateMemory = new ActionStateMemory();
  });

  function followButton(): ActionButtonSpec {
    const [button] = buildFollowButtons(account, target, stateMemory);
    if (button === undefined) throw new Error("no follow button was built");
    return button;
  }

  it("builds one follow button that names its states in words", () => {
    const buttons = buildFollowButtons(account, target, stateMemory);
    expect(buttons.map((button) => button.kind)).toEqual(["follow"]);
    expect(buttons[0]?.activeTexts).toEqual({
      active: "followButtonTextFollowing",
      pendingApproval: "followButtonTextRequested",
    });
  });

  it.each(["apply", "undo"] as const)(
    "passes the click direction %s on with the account's address",
    async (direction) => {
      await followButton().onClick(direction);
      expect(account.performedAccountActions).toEqual([["follow", direction, ACCT]]);
    },
  );

  it("starts resolving the account ahead when told of a press", () => {
    followButton().onPressStart();
    expect(account.resolvedAccounts).toEqual([ACCT]);
  });

  it("carries a follow request awaiting approval over to the buttons built next", async () => {
    account.answer = { ok: true, active: true, pendingApproval: true };
    await followButton().onClick("apply");

    const rebuilt = followButton();
    expect(rebuilt.initiallyActive).toBe(true);
    expect(rebuilt.initiallyPendingApproval).toBe(true);
  });

  it("carries an approved follow over as not pending", async () => {
    account.answer = { ok: true, active: true, pendingApproval: false };
    await followButton().onClick("apply");

    const rebuilt = followButton();
    expect(rebuilt.initiallyActive).toBe(true);
    expect(rebuilt.initiallyPendingApproval).toBe(false);
  });

  it("tells the memory's listeners when following changes what is known, and only then", async () => {
    const listener = vi.fn();
    stateMemory.onChange(listener);

    await followButton().onClick("apply");
    expect(listener).toHaveBeenCalledTimes(1);

    // The same answer again changes nothing anyone shows.
    await followButton().onClick("apply");
    expect(listener).toHaveBeenCalledTimes(1);

    await followButton().onClick("undo");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("keeps an account's state apart from a post's", async () => {
    await followButton().onClick("apply");
    const post: ExtractedPost = {
      postUrl: ACCT,
      existingButtons: {},
      insertionTarget: document.createElement("div"),
    };
    for (const button of buildActionButtons(account, post, stateMemory)) {
      expect(button.initiallyActive).toBe(false);
    }
  });
});
