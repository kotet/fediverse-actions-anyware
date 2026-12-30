import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { ReplaceUnderlineButtonRenderMode } from "../src/button-render-modes";
import type {
  ActionButtonReplacer,
  ActionButtonSpec,
  ActionDirection,
  ActionErrorKind,
  ActionResult,
  ActionTarget,
  ButtonKind,
  ExtractedAccount,
  ExtractedPost,
  PostActionKind,
} from "../src/core";

/** Class the fake replacer marks an active button with, standing in for the host's own. */
const HOST_ACTIVE_CLASS = "host-active";

/**
 * Stands in for a page adapter's button replacement capability.
 *
 * Returns plain buttons instead of clones of real markup, which keeps this suite
 * free of any host page fixture. Site-specific behavior is covered by the adapter's
 * own tests.
 */
class FakeActionButtonReplacer implements ActionButtonReplacer {
  readonly replacedKinds: ButtonKind[] = [];
  restoreCallCount = 0;

  /** Kinds this replacer reports it has no host button for, as a real adapter does per post. */
  private readonly missingKinds: ReadonlySet<string>;

  constructor(missingKinds: readonly PostActionKind[] = []) {
    this.missingKinds = new Set(missingKinds);
  }

  replaceActionButton(post: ActionTarget, kind: ButtonKind): HTMLElement | null {
    if (this.missingKinds.has(kind)) return null;
    this.replacedKinds.push(kind);
    const button = this.createButton();
    post.insertionTarget.append(button);
    return button;
  }

  /** Makes the button standing in for a host one. A plain icon button by default. */
  protected createButton(): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    return button;
  }

  /** A placed button counts as in place for as long as it is in the action bar. */
  isSubstituteInPlace(post: ActionTarget, _kind: ButtonKind, button: HTMLElement): boolean {
    return button.parentElement === post.insertionTarget;
  }

  restoreActionButtons(post: ActionTarget): void {
    this.restoreCallCount += 1;
    post.insertionTarget.replaceChildren();
  }

  setActionButtonActive(button: HTMLElement, active: boolean): void {
    button.classList.toggle(HOST_ACTIVE_CLASS, active);
  }
}

const ACTION_KINDS: readonly PostActionKind[] = [
  "reply",
  "favourite",
  "boost",
  "bookmark",
];

function createPost(
  postUrl = "https://example.test/@user/1",
): ExtractedPost {
  const actionBar = document.createElement("div");
  document.body.append(actionBar);
  return {
    postUrl,
    existingButtons: {},
    insertionTarget: actionBar,
  };
}

/** An action button spec whose handlers record the calls made to them. */
type SpiedAction = ActionButtonSpec & {
  readonly onPressStart: Mock<() => void>;
  readonly onClick: Mock<(direction: ActionDirection) => Promise<ActionResult>>;
};

/**
 * What a home account answers when the action succeeds.
 *
 * `reply` is the one kind that leaves no state on the post, so a suite covering
 * all kinds covers both cases.
 */
function successOf(
  kind: PostActionKind,
  direction: ActionDirection,
): ActionResult {
  if (kind === "reply") return { ok: true, active: null };
  return { ok: true, active: direction === "apply" };
}

/**
 * Builds a spec per action kind.
 *
 * @param result What every handler reports regardless of direction, or a promise
 *   the test settles itself. Omitted, each handler answers as a home instance
 *   would for the direction it was given.
 */
function createActions(
  result?: ActionResult | Promise<ActionResult>,
): SpiedAction[] {
  return ACTION_KINDS.map((kind) => ({
    kind,
    label: kind,
    initiallyActive: false,
    onPressStart: vi.fn<() => void>(),
    onClick: vi.fn<(direction: ActionDirection) => Promise<ActionResult>>(
      async (direction) =>
        result === undefined ? successOf(kind, direction) : await result,
    ),
  }));
}

function clickCounts(actions: readonly SpiedAction[]): number[] {
  return actions.map((action) => action.onClick.mock.calls.length);
}

function buttonsIn(post: ActionTarget): HTMLButtonElement[] {
  return Array.from(post.insertionTarget.querySelectorAll("button"));
}

describe("ReplaceUnderlineButtonRenderMode", () => {
  beforeEach(() => {
    document.body.replaceChildren();
    vi.stubGlobal("browser", {
      i18n: {
        getMessage: (key: string, substitutions?: string | string[]): string =>
          `${key}:${String(substitutions)}`,
      },
    });
  });

  it("has the mode kind replace-underline", () => {
    expect(new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).mode).toBe(
      "replace-underline",
    );
  });

  it("renders every action by replacing the original button", () => {
    const replacer = new FakeActionButtonReplacer();
    new ReplaceUnderlineButtonRenderMode(replacer).render(createPost(), createActions());
    expect(replacer.replacedKinds).toEqual(["reply", "favourite", "boost", "bookmark"]);
  });

  it("skips a kind that has no original button", () => {
    const replacer = new FakeActionButtonReplacer(["bookmark"]);
    const post = createPost();
    new ReplaceUnderlineButtonRenderMode(replacer).render(post, createActions());
    expect(buttonsIn(post)).toHaveLength(ACTION_KINDS.length - 1);
  });

  it("leaves the buttons in place when rendering a post nothing has happened to", () => {
    const replacer = new FakeActionButtonReplacer();
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(replacer);
    renderMode.render(post, createActions());
    const placed = buttonsIn(post);
    renderMode.render(post, createActions());
    expect(buttonsIn(post).every((button, i) => button === placed[i])).toBe(true);
    expect(replacer.replacedKinds).toHaveLength(ACTION_KINDS.length);
  });

  it("leaves the buttons in place when the post is extracted again", () => {
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer());
    renderMode.render(post, createActions());
    const placed = buttonsIn(post);
    renderMode.render({ ...post, existingButtons: { ...post.existingButtons } }, createActions());
    expect(buttonsIn(post).every((button, i) => button === placed[i])).toBe(true);
  });

  it("restores the original state and rebuilds once a placed button is gone", () => {
    const replacer = new FakeActionButtonReplacer();
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(replacer);
    renderMode.render(post, createActions());
    buttonsIn(post)[0]?.remove();
    renderMode.render(post, createActions());
    expect(replacer.restoreCallCount).toBe(2);
    expect(buttonsIn(post)).toHaveLength(ACTION_KINDS.length);
  });

  it("rebuilds when a host button turns up for an action that had none", () => {
    const replacer = new FakeActionButtonReplacer(["bookmark"]);
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(replacer);
    renderMode.render(post, createActions());
    const hostBookmark = document.createElement("button");
    renderMode.render(
      { ...post, existingButtons: { bookmark: hostBookmark } },
      createActions(),
    );
    expect(replacer.restoreCallCount).toBe(2);
  });

  it("rebuilds when the actions offered change", () => {
    const replacer = new FakeActionButtonReplacer();
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(replacer);
    renderMode.render(post, createActions());
    renderMode.render(post, createActions().slice(1));
    expect(buttonsIn(post)).toHaveLength(ACTION_KINDS.length - 1);
  });

  it("rebuilds after the post was cleared", () => {
    const replacer = new FakeActionButtonReplacer();
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(replacer);
    renderMode.render(post, createActions());
    renderMode.clear(post);
    renderMode.render(post, createActions());
    expect(buttonsIn(post)).toHaveLength(ACTION_KINDS.length);
  });

  it("clearing restores the rendered buttons to the original state", () => {
    const post = createPost();
    const renderMode = new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer());
    renderMode.render(post, createActions());
    renderMode.clear(post);
    expect(buttonsIn(post)).toEqual([]);
  });

  it("puts the underline class on every rendered button", () => {
    const post = createPost();
    new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
      post,
      createActions(),
    );
    for (const button of buttonsIn(post)) {
      expect(button.classList).toContain("faa-button");
    }
  });

  it("overwrites title and aria-label with the home account wording", () => {
    const post = createPost();
    new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
      post,
      createActions(),
    );
    const button = buttonsIn(post)[0];
    expect(button?.title).toBe("actionButtonHomeAccountTitle:reply");
    expect(button?.getAttribute("aria-label")).toBe(
      "actionButtonHomeAccountTitle:reply",
    );
  });

  it.each(ACTION_KINDS.map((kind, index) => [kind, index] as const))(
    "clicking the %s button runs its action exactly once",
    (_kind, index) => {
      const post = createPost();
      const actions = createActions();
      new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
        post,
        actions,
      );
      buttonsIn(post)[index]?.click();
      expect(clickCounts(actions)).toEqual(
        ACTION_KINDS.map((_, other) => (other === index ? 1 : 0)),
      );
    },
  );

  it.each(["mousedown", "mouseup", "click"])(
    "does not let the %s event propagate to ancestors",
    (eventType) => {
      const post = createPost();
      const ancestorListener = vi.fn();
      document.body.addEventListener(eventType, ancestorListener);
      new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
        post,
        createActions(),
      );
      buttonsIn(post)[0]?.dispatchEvent(new MouseEvent(eventType, { bubbles: true }));
      expect(ancestorListener).not.toHaveBeenCalled();
      document.body.removeEventListener(eventType, ancestorListener);
    },
  );

  it("runs the new actions once a new instance renders the post", () => {
    const post = createPost();
    const staleActions = createActions();
    const freshActions = createActions();
    const replacer = new FakeActionButtonReplacer();
    new ReplaceUnderlineButtonRenderMode(replacer).render(post, staleActions);
    new ReplaceUnderlineButtonRenderMode(replacer).render(post, freshActions);
    buttonsIn(post)[0]?.click();
    expect(freshActions[0]?.onClick).toHaveBeenCalledTimes(1);
    expect(staleActions[0]?.onClick).not.toHaveBeenCalled();
  });

  it.each([
    { name: "primary", mouseButton: 0, pressStartCount: 1 },
    { name: "middle", mouseButton: 1, pressStartCount: 0 },
    { name: "right", mouseButton: 2, pressStartCount: 0 },
  ])(
    "a press of the $name button starts preparing for the click only if it is the primary one",
    ({ mouseButton, pressStartCount }) => {
      const post = createPost();
      const actions = createActions();
      new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
        post,
        actions,
      );
      buttonsIn(post)[0]?.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, button: mouseButton }),
      );
      expect(actions[0]?.onPressStart).toHaveBeenCalledTimes(pressStartCount);
      expect(actions[0]?.onClick).not.toHaveBeenCalled();
    },
  );

  describe("showing action results", () => {
    /** Mirror of the render mode's own timings. */
    const SUCCESS_MESSAGE_MS = 4000;
    const FAILURE_DISPLAY_MS = 8000;

    /** A promise standing for an action that has not answered yet. */
    const NEVER_SETTLES = new Promise<ActionResult>(() => {});

    const ERROR_MESSAGE_KEYS: ReadonlyArray<readonly [ActionErrorKind, string]> = [
      ["unauthenticated", "actionErrorUnauthenticated"],
      ["network", "actionErrorNetwork"],
      ["not-found", "actionErrorNotFound"],
      ["forbidden", "actionErrorForbidden"],
      ["rate-limited", "actionErrorRateLimited"],
      ["failed", "actionErrorFailed"],
    ];

    function createAction(
      kind: PostActionKind,
      result?: ActionResult | Promise<ActionResult>,
    ): SpiedAction {
      const action = createActions(result).find(
        (candidate) => candidate.kind === kind,
      );
      if (action === undefined) throw new Error(`unknown action kind: ${kind}`);
      return action;
    }

    function renderSingleAction(action: ActionButtonSpec): HTMLButtonElement {
      const post = createPost();
      new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
        post,
        [action],
      );
      const button = buttonsIn(post)[0];
      if (button === undefined) throw new Error("no button was rendered");
      return button;
    }

    beforeEach(() => {
      vi.useFakeTimers();
      // The technical message is written here on every failure; it is asserted on
      // in its own test and would otherwise clutter the run.
      vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("shows no state right after rendering", () => {
      const button = renderSingleAction(createAction("favourite"));
      expect(button.hasAttribute("data-faa-state")).toBe(false);
      expect(button.hasAttribute("data-faa-active")).toBe(false);
      expect(button.classList).not.toContain(HOST_ACTIVE_CLASS);
      expect(button.title).toBe("actionButtonHomeAccountTitle:favourite");
    });

    it("shows the action as running until the result comes back", () => {
      const button = renderSingleAction(createAction("favourite", NEVER_SETTLES));
      button.click();
      expect(button.getAttribute("data-faa-state")).toBe("running");
      expect(button.title).toBe("actionStateRunning:favourite");
    });

    it("does not send the same request again on a click while running", () => {
      const action = createAction("favourite", NEVER_SETTLES);
      const button = renderSingleAction(action);
      button.click();
      button.click();
      expect(action.onClick).toHaveBeenCalledTimes(1);
    });

    it("turns active on success and, after a while, switches to wording that states the state", async () => {
      const button = renderSingleAction(createAction("favourite"));
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(button.hasAttribute("data-faa-active")).toBe(true);
      expect(button.hasAttribute("data-faa-state")).toBe(false);
      expect(button.title).toBe("actionStateSucceeded:favourite");

      await vi.advanceTimersByTimeAsync(SUCCESS_MESSAGE_MS);
      expect(button.hasAttribute("data-faa-active")).toBe(true);
      expect(button.title).toBe("actionStateActive:favourite");
      expect(button.getAttribute("aria-label")).toBe("actionStateActive:favourite");
    });

    it("leaves the host's look for the active state to the page adapter as well", async () => {
      const button = renderSingleAction(createAction("favourite"));
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(button.classList).toContain(HOST_ACTIVE_CLASS);
    });

    it("returns to the resting look after a success of an action that leaves no state", async () => {
      const button = renderSingleAction(createAction("reply"));
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(button.hasAttribute("data-faa-active")).toBe(false);
      expect(button.hasAttribute("data-faa-state")).toBe(false);
      expect(button.title).toBe("actionButtonHomeAccountTitle:reply");
    });

    it.each(ERROR_MESSAGE_KEYS)(
      "reports a %s failure with the wording for that kind",
      async (kind, messageKey) => {
        const button = renderSingleAction(
          createAction("favourite", {
            ok: false,
            error: { kind, message: "boom" },
          }),
        );
        button.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(button.getAttribute("data-faa-state")).toBe("failed");
        expect(button.title).toBe(`${messageKey}:favourite`);
        expect(button.getAttribute("aria-label")).toBe(`${messageKey}:favourite`);
      },
    );

    it("returns from showing a failure to the look before the click after a while", async () => {
      const button = renderSingleAction(
        createAction("favourite", {
          ok: false,
          error: { kind: "network", message: "boom" },
        }),
      );
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(button.getAttribute("data-faa-state")).toBe("failed");

      await vi.advanceTimersByTimeAsync(FAILURE_DISPLAY_MS);
      expect(button.hasAttribute("data-faa-state")).toBe(false);
      expect(button.hasAttribute("data-faa-active")).toBe(false);
      expect(button.title).toBe("actionButtonHomeAccountTitle:favourite");
    });

    it("shows why an action failed outside the body, then takes it away", async () => {
      const button = renderSingleAction(
        createAction("favourite", {
          ok: false,
          error: { kind: "network", message: "boom" },
        }),
      );
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      const notices = document.querySelectorAll(".faa-failure-notice");
      expect(notices).toHaveLength(1);
      expect(notices[0]!.textContent).toBe("actionErrorNetwork:favourite");
      expect(notices[0]!.parentElement).toBe(document.documentElement);

      await vi.advanceTimersByTimeAsync(FAILURE_DISPLAY_MS);
      expect(document.querySelector(".faa-failure-notice")).toBeNull();
    });

    it("takes the failure notice away when an action is tried again", async () => {
      const action = createAction("favourite");
      action.onClick.mockResolvedValueOnce({
        ok: false,
        error: { kind: "network", message: "boom" },
      });
      const button = renderSingleAction(action);
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(document.querySelector(".faa-failure-notice")).not.toBeNull();

      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(document.querySelector(".faa-failure-notice")).toBeNull();
    });

    it("keeps the failure notice when a different button is pressed", async () => {
      const mode = new ReplaceUnderlineButtonRenderMode(
        new FakeActionButtonReplacer(),
      );
      const post = createPost();
      const otherPost = createPost("https://example.test/@user/2");
      mode.render(post, [
        createAction("favourite", {
          ok: false,
          error: { kind: "network", message: "boom" },
        }),
        createAction("bookmark"),
      ]);
      mode.render(otherPost, [createAction("favourite")]);
      const [favourite, bookmark] = buttonsIn(post);
      favourite!.click();
      await vi.advanceTimersByTimeAsync(0);

      for (const other of [bookmark!, buttonsIn(otherPost)[0]!]) {
        other.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(document.querySelector(".faa-failure-notice")?.textContent).toBe(
          "actionErrorNetwork:favourite",
        );
      }

      await vi.advanceTimersByTimeAsync(FAILURE_DISPLAY_MS);
      expect(document.querySelector(".faa-failure-notice")).toBeNull();
    });

    it("takes the failure notice away when the action is tried again after a re-render", async () => {
      const mode = new ReplaceUnderlineButtonRenderMode(
        new FakeActionButtonReplacer(),
      );
      const post = createPost();
      const action = createAction("favourite");
      action.onClick.mockResolvedValueOnce({
        ok: false,
        error: { kind: "network", message: "boom" },
      });
      mode.render(post, [action]);
      buttonsIn(post)[0]!.click();
      await vi.advanceTimersByTimeAsync(0);
      mode.render(post, [action]);
      expect(document.querySelector(".faa-failure-notice")).not.toBeNull();

      buttonsIn(post)[0]!.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(document.querySelector(".faa-failure-notice")).toBeNull();
    });

    it("stays active once the failure display ends, for a failure after becoming active", async () => {
      const action = createAction("favourite");
      action.onClick
        .mockResolvedValueOnce({ ok: true, active: true })
        .mockResolvedValueOnce({
          ok: false,
          error: { kind: "network", message: "boom" },
        });
      const button = renderSingleAction(action);
      button.click();
      await vi.advanceTimersByTimeAsync(SUCCESS_MESSAGE_MS);

      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(button.getAttribute("data-faa-state")).toBe("failed");
      expect(button.hasAttribute("data-faa-active")).toBe(true);

      await vi.advanceTimersByTimeAsync(FAILURE_DISPLAY_MS);
      expect(button.hasAttribute("data-faa-state")).toBe(false);
      expect(button.title).toBe("actionStateActive:favourite");
    });

    it("writes the technical message, which cannot be translated, to the console", async () => {
      const button = renderSingleAction(
        createAction("favourite", {
          ok: false,
          error: { kind: "failed", message: "Favourite failed: HTTP 418" },
        }),
      );
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("Favourite failed: HTTP 418"),
      );
    });
  });

  describe("keeping and undoing the action state", () => {
    const SUCCESS_MESSAGE_MS = 4000;

    /** Renders one favourite button, optionally already in effect on the post. */
    function renderFavourite(initiallyActive = false): {
      action: SpiedAction;
      button: HTMLButtonElement;
    } {
      const source = createActions().find((candidate) => candidate.kind === "favourite");
      if (source === undefined) throw new Error("no favourite action was built");
      const action: SpiedAction = { ...source, initiallyActive };
      const post = createPost();
      new ReplaceUnderlineButtonRenderMode(new FakeActionButtonReplacer()).render(
        post,
        [action],
      );
      const button = buttonsIn(post)[0];
      if (button === undefined) throw new Error("no button was rendered");
      return { action, button };
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("sends the first click on an inactive button as apply", async () => {
      const { action, button } = renderFavourite();
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(action.onClick).toHaveBeenCalledWith("apply");
    });

    it("sends another click on an active button as undo", async () => {
      const { action, button } = renderFavourite();
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(action.onClick.mock.calls).toEqual([["apply"], ["undo"]]);
    });

    it("turns inactive on a successful undo and says the action was undone", async () => {
      const { button } = renderFavourite();
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      button.click();
      await vi.advanceTimersByTimeAsync(0);

      expect(button.hasAttribute("data-faa-active")).toBe(false);
      expect(button.classList).not.toContain(HOST_ACTIVE_CLASS);
      expect(button.title).toBe("actionStateUndone:favourite");

      await vi.advanceTimersByTimeAsync(SUCCESS_MESSAGE_MS);
      expect(button.title).toBe("actionButtonHomeAccountTitle:favourite");
    });

    it("shows a button handed over as already taken as active right after rendering", () => {
      const { button } = renderFavourite(true);
      expect(button.hasAttribute("data-faa-active")).toBe(true);
      expect(button.classList).toContain(HOST_ACTIVE_CLASS);
      expect(button.title).toBe("actionStateActive:favourite");
    });

    it("makes the first click on a button handed over as already taken an undo", async () => {
      const { action, button } = renderFavourite(true);
      button.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(action.onClick).toHaveBeenCalledWith("undo");
    });
  });
});

describe("ReplaceUnderlineButtonRenderMode with a follow button", () => {
  const SUCCESS_MESSAGE_MS = 4000;
  const FAILURE_DISPLAY_MS = 8000;

  /**
   * Stands in for a page adapter whose follow button names its action in words
   * after an icon, as Mastodon 5's does.
   */
  class LabelledButtonReplacer extends FakeActionButtonReplacer {
    protected override createButton(): HTMLElement {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = '<svg><title>icon</title></svg><span class="label">Follow</span>';
      return button;
    }
  }

  function createAccount(acct = "someone@remote.example"): ExtractedAccount {
    const holder = document.createElement("div");
    document.body.append(holder);
    return { acct, existingButtons: {}, insertionTarget: holder };
  }

  function followAction(
    result: ActionResult | ((direction: ActionDirection) => ActionResult),
    initially: { active?: boolean; pendingApproval?: boolean } = {},
  ): SpiedAction {
    return {
      kind: "follow",
      label: "follow",
      initiallyActive: initially.active ?? false,
      initiallyPendingApproval: initially.pendingApproval ?? false,
      activeTexts: { active: "Following", pendingApproval: "Requested" },
      onPressStart: vi.fn<() => void>(),
      onClick: vi.fn<(direction: ActionDirection) => Promise<ActionResult>>(
        async (direction) => (typeof result === "function" ? result(direction) : result),
      ),
    };
  }

  function render(
    action: ActionButtonSpec,
    target: ExtractedAccount = createAccount(),
    mode = new ReplaceUnderlineButtonRenderMode(new LabelledButtonReplacer()),
  ): HTMLButtonElement {
    mode.render(target, [action]);
    const button = buttonsIn(target)[0];
    if (button === undefined) throw new Error("no button was rendered");
    return button;
  }

  function labelOf(button: HTMLElement): string {
    return button.querySelector(".label")?.textContent ?? "";
  }

  beforeEach(() => {
    document.body.replaceChildren();
    vi.stubGlobal("browser", {
      i18n: {
        getMessage: (key: string, substitutions?: string | string[]): string =>
          `${key}:${String(substitutions)}`,
      },
    });
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("keeps the host's text while the account is not followed", () => {
    const button = render(followAction({ ok: true, active: true }));
    expect(labelOf(button)).toBe("Follow");
    expect(button.title).toBe("actionButtonHomeAccountTitle:follow");
  });

  it("says Following once followed, and the host's text again once unfollowed", async () => {
    const button = render(
      followAction((direction) => ({ ok: true, active: direction === "apply" })),
    );
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(labelOf(button)).toBe("Following");
    expect(button.hasAttribute("data-faa-active")).toBe(true);

    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(labelOf(button)).toBe("Follow");
    expect(button.hasAttribute("data-faa-active")).toBe(false);
  });

  it("keeps the icon when it changes the text", async () => {
    const button = render(followAction({ ok: true, active: true }));
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(button.querySelector("svg title")?.textContent).toBe("icon");
  });

  it("changes the text without adding or removing nodes", async () => {
    const button = render(followAction({ ok: true, active: true }));
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((batch) => records.push(...batch));
    observer.observe(document.body, { childList: true, subtree: true });
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    records.push(...observer.takeRecords());
    observer.disconnect();
    expect(labelOf(button)).toBe("Following");
    expect(records).toEqual([]);
  });

  it("shows a request awaiting approval as active, with words of its own", async () => {
    const button = render(followAction({ ok: true, active: true, pendingApproval: true }));
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(labelOf(button)).toBe("Requested");
    expect(button.hasAttribute("data-faa-active")).toBe(true);
    expect(button.title).toBe("actionStateRequested:follow");

    await vi.advanceTimersByTimeAsync(SUCCESS_MESSAGE_MS);
    expect(button.title).toBe("actionStatePendingApproval:follow");
  });

  it("withdraws a request awaiting approval on the next click", async () => {
    const action = followAction({ ok: true, active: false }, {
      active: true,
      pendingApproval: true,
    });
    const button = render(action);
    expect(labelOf(button)).toBe("Requested");
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(action.onClick).toHaveBeenCalledWith("undo");
    expect(labelOf(button)).toBe("Follow");
  });

  it("says the account, not a post, was not found", async () => {
    const button = render(
      followAction({ ok: false, error: { kind: "not-found", message: "Account not found" } }),
    );
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(button.title).toBe("actionErrorAccountNotFound:follow");
    await vi.advanceTimersByTimeAsync(FAILURE_DISPLAY_MS);
  });

  it("rebuilds a button that shows a state other than the one now known", async () => {
    const mode = new ReplaceUnderlineButtonRenderMode(new LabelledButtonReplacer());
    const target = createAccount();
    const first = render(followAction({ ok: true, active: true }), target, mode);

    // Another copy of the same account was followed; this one is told so.
    const second = render(followAction({ ok: true, active: true }, { active: true }), target, mode);
    expect(second).not.toBe(first);
    expect(labelOf(second)).toBe("Following");
  });

  it("leaves alone a button that already shows the state now known", async () => {
    const mode = new ReplaceUnderlineButtonRenderMode(new LabelledButtonReplacer());
    const target = createAccount();
    const first = render(followAction({ ok: true, active: true }), target, mode);
    first.click();
    await vi.advanceTimersByTimeAsync(0);

    const second = render(followAction({ ok: true, active: true }, { active: true }), target, mode);
    expect(second).toBe(first);
  });

  it("rebuilds when the host goes on using the same place for another account", () => {
    const mode = new ReplaceUnderlineButtonRenderMode(new LabelledButtonReplacer());
    const target = createAccount("first@remote.example");
    const first = render(followAction({ ok: true, active: true }), target, mode);
    const second = render(
      followAction({ ok: true, active: true }),
      { ...target, acct: "second@remote.example" },
      mode,
    );
    expect(second).not.toBe(first);
  });
});
