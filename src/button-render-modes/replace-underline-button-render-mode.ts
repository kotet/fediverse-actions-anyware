import type {
  ActionButtonReplacer,
  ActionButtonSpec,
  ActionDirection,
  ActionError,
  ActionErrorKind,
  ButtonRenderMode,
  ButtonRenderModeKind,
  ExtractedPost,
  PostActionKind,
} from "../core";
import { getMessage, type MessageKey } from "../i18n";
import { hideFailureNoticeOf, showFailureNotice } from "./failure-notice";

/** Class applied to every substituted button. Styled by `src/content/content.css`. */
const UNDERLINE_BUTTON_CLASS = "faa-button";

/**
 * Attribute telling how far along the click on a substituted button is.
 * Absent while there is nothing to report.
 */
const PROGRESS_ATTRIBUTE = "data-faa-state";

/** Attribute marking a button whose action is in effect on the post. */
const ACTIVE_ATTRIBUTE = "data-faa-active";

/**
 * Pointer events swallowed on a substituted button.
 *
 * The substitute carries no host listeners of its own, but the host page may have
 * delegated handlers on an ancestor (Mastodon opens the post detail when a status
 * is clicked), so propagation is stopped for the whole press sequence.
 */
const SWALLOWED_EVENT_TYPES: readonly string[] = ["mousedown", "mouseup", "click"];

/**
 * How long a failure stays on the button before it returns to the look it had
 * before the click.
 *
 * The failure notice stays for as long, which has to be enough to notice and read it.
 */
const FAILURE_DISPLAY_MS = 8000;

/**
 * How long the button says what just happened before it switches to stating the
 * state it ended up in.
 */
const SUCCESS_MESSAGE_MS = 4000;

/**
 * The wording for each failure.
 *
 * The underline shows only that something failed, so which of the kinds it was
 * (and therefore whether the remedy is re-authenticating, waiting, or nothing the
 * user can do) is said by this wording, on the button and in the failure notice.
 */
const ERROR_MESSAGE_KEYS: Readonly<Record<ActionErrorKind, MessageKey>> = {
  unauthenticated: "actionErrorUnauthenticated",
  network: "actionErrorNetwork",
  "not-found": "actionErrorNotFound",
  forbidden: "actionErrorForbidden",
  "rate-limited": "actionErrorRateLimited",
  failed: "actionErrorFailed",
};

/**
 * Shows one substituted button's action state on the button itself (spec 3.8).
 *
 * The look is carried by two attributes that `content.css` selects on, rather than
 * by inline styles: {@link PROGRESS_ATTRIBUTE} for how a click is going and
 * {@link ACTIVE_ATTRIBUTE} for whether the action is in effect on the post. They
 * are separate because they are independent: a button that is already active can
 * be running again.
 *
 * Everything the underline cannot distinguish goes into `title` / `aria-label`:
 * which of the failures happened, and whether the post has just entered the active
 * state or was already in it. Both look the same on purpose, since a favourite
 * that just succeeded and a post that is favourited are the same fact.
 *
 * An active button undoes its action when clicked again, as the host's own button
 * would. Which way a click acts is read off the state being displayed rather than
 * the post's real one, so that a button showing "not favourited" never takes a
 * favourite away; the two only differ until the first click, and the actions are
 * idempotent, so acting on a post that was already in that state does no harm and
 * the answer brings the display in line.
 *
 * Nothing here adds or removes nodes inside the body, so the content script's
 * `MutationObserver`, which watches its `childList` alone, is not woken by showing a
 * result. The failure notice is placed outside the body for the same reason.
 */
class ActionButtonStateDisplay {
  private readonly button: HTMLElement;
  private readonly action: ActionButtonSpec;
  /** Knows how to give the host's button the look of an action in effect. */
  private readonly replacer: ActionButtonReplacer;
  /**
   * Identifies this button to the failure notice. Made of the post and the action
   * rather than the element, so that a button rebuilt by a re-render still counts
   * as the one that failed.
   */
  private readonly noticeOwner: string;
  /** Wording for a button that is neither running, failed, nor active. */
  private readonly restingDescription: string;
  private running = false;
  private active: boolean;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    postUrl: string,
    button: HTMLElement,
    action: ActionButtonSpec,
    replacer: ActionButtonReplacer,
  ) {
    this.button = button;
    this.action = action;
    this.replacer = replacer;
    this.noticeOwner = `${action.kind} ${postUrl}`;
    // The button is copied from a host one and inherits its label, which claims
    // the action happens on the target instance. Say where it actually runs, so
    // the change is conveyed to assistive technology too and not by the underline
    // alone.
    this.restingDescription = getMessage(
      "actionButtonHomeAccountTitle",
      action.label,
    );
    // A button built for a re-render takes over a state its predecessor left on
    // the post, so it starts out showing it rather than at rest.
    this.active = action.initiallyActive;
    this.showActiveState();
    this.settle();
  }

  /** Runs the action, showing it in flight and then reporting how it ended. */
  async handleClick(): Promise<void> {
    // A second click while the first is in flight would send the same request
    // twice. The host's own handler is swallowed either way, so ignoring the click
    // does not hand the press back to the page.
    if (this.running) return;
    this.running = true;
    hideFailureNoticeOf(this.noticeOwner);
    const direction: ActionDirection = this.active ? "undo" : "apply";
    this.clearSettleTimer();
    this.button.setAttribute(PROGRESS_ATTRIBUTE, "running");
    this.describe(getMessage("actionStateRunning", this.action.label));

    const result = await this.action.onClick(direction);

    this.running = false;
    if (result.ok) {
      this.showSuccess(result.active);
    } else {
      this.showFailure(result.error);
    }
  }

  /**
   * @param active The state the post ended up in, or `null` if the action leaves
   *   none on it.
   */
  private showSuccess(active: boolean | null): void {
    this.button.removeAttribute(PROGRESS_ATTRIBUTE);
    if (active === null) {
      this.settle();
      return;
    }
    this.active = active;
    this.showActiveState();
    // Says what was just done; the wording for the state itself follows. Which of
    // the two it was is read from the state reached, not from the direction asked
    // for, so the button never claims to have changed something it did not.
    this.describe(
      getMessage(
        active ? "actionStateSucceeded" : "actionStateUndone",
        this.action.label,
      ),
    );
    // Only the wording is temporary. The look is the post's state now, so it stays.
    this.settleAfter(SUCCESS_MESSAGE_MS);
  }

  /** Marks the button as carrying its action, both this mode's way and the host's. */
  private showActiveState(): void {
    if (this.active) {
      this.button.setAttribute(ACTIVE_ATTRIBUTE, "");
    } else {
      this.button.removeAttribute(ACTIVE_ATTRIBUTE);
    }
    this.replacer.setActionButtonActive(this.button, this.active);
  }

  private showFailure(error: ActionError): void {
    // The instance's own message is developer-facing English that cannot be
    // localized, so it goes to the console and the button states the kind.
    console.error(
      `[content] Action failed: ${this.action.kind} (${error.kind}) ${error.message}`,
    );
    this.button.setAttribute(PROGRESS_ATTRIBUTE, "failed");
    const description = getMessage(ERROR_MESSAGE_KEYS[error.kind], this.action.label);
    this.describe(description);
    showFailureNotice(this.noticeOwner, description, FAILURE_DISPLAY_MS);
    this.settleAfter(FAILURE_DISPLAY_MS);
  }

  /** Returns the button to the look and wording of the state it is now in. */
  private settle(): void {
    this.button.removeAttribute(PROGRESS_ATTRIBUTE);
    this.describe(
      this.active
        ? getMessage("actionStateActive", this.action.label)
        : this.restingDescription,
    );
  }

  private settleAfter(delayMs: number): void {
    this.clearSettleTimer();
    this.settleTimer = setTimeout(() => {
      this.settleTimer = undefined;
      this.settle();
    }, delayMs);
  }

  private clearSettleTimer(): void {
    if (this.settleTimer === undefined) return;
    clearTimeout(this.settleTimer);
    this.settleTimer = undefined;
  }

  /**
   * Puts `description` where both a pointer and assistive technology can find it.
   *
   * A substituted button shows an icon and no text of its own, so these two
   * attributes are the only place any wording can go.
   */
  private describe(description: string): void {
    this.button.title = description;
    this.button.setAttribute("aria-label", description);
  }
}

/**
 * Button render mode that substitutes the host's action buttons and marks each one
 * with an accent underline.
 *
 * Without the underline a substituted button is indistinguishable from the host's
 * own, leaving the user unable to tell which action runs on the target instance and
 * which runs through their home account. The underline occupies a dimension the host
 * does not use, keeping color free for the action state it already conveys. It
 * doubles as the place where this mode reports how an action went, so a result
 * needs no element of its own.
 *
 * All knowledge of how to substitute a button on a given client lives in the
 * {@link ActionButtonReplacer} this mode is constructed with, so this class contains
 * nothing specific to any site.
 */
export class ReplaceUnderlineButtonRenderMode implements ButtonRenderMode {
  readonly mode: ButtonRenderModeKind = "replace-underline";

  private readonly replacer: ActionButtonReplacer;

  /**
   * The buttons the latest render of each post placed, keyed by the post's
   * insertion target, which stays the same element for as long as the host keeps
   * showing the post.
   */
  private readonly placements = new WeakMap<
    HTMLElement,
    ReadonlyMap<PostActionKind, HTMLElement>
  >();

  constructor(replacer: ActionButtonReplacer) {
    this.replacer = replacer;
  }

  /**
   * Leaves the buttons an earlier render placed on `post` alone while all of them
   * still stand in for the host's, and rebuilds them otherwise.
   *
   * The content script renders on every burst of changes anywhere in the page,
   * and clients such as Misskey redraw parts of the page all the time. Rebuilding
   * every post on each burst kept the page replacing its buttons about once a
   * second with no end, so a post nothing has happened to is skipped.
   *
   * The buttons kept go on running the actions they were built with, so one
   * instance must only be given actions bound to one account. A caller whose
   * account may have changed starts over with a new instance, which rebuilds each
   * post on its first render.
   *
   * A rebuild takes a click still in flight away from its button: the outcome is
   * shown on the detached one, and the new button starts from `initiallyActive`
   * with no sign of the request. That is accepted. Whoever supplies
   * `initiallyActive` records where the action ends up, so the next render shows
   * it, and a second click goes the same way as the first, which an idempotent
   * action makes harmless.
   */
  render(post: ExtractedPost, actions: readonly ActionButtonSpec[]): void {
    if (this.isRenderedAsBefore(post, actions)) return;
    this.clear(post);

    const placed = new Map<PostActionKind, HTMLElement>();
    this.placements.set(post.insertionTarget, placed);
    for (const action of actions) {
      // Every offered action has a host button standing for it, so a missing one
      // means this post does not carry that action at all and it is left out.
      const button = this.replacer.replaceActionButton(post, action.kind);
      if (button === null) continue;
      placed.set(action.kind, button);

      button.classList.add(UNDERLINE_BUTTON_CLASS);
      const stateDisplay = new ActionButtonStateDisplay(
        post.postUrl,
        button,
        action,
        this.replacer,
      );

      for (const type of SWALLOWED_EVENT_TYPES) {
        button.addEventListener(type, (event) => {
          event.preventDefault();
          event.stopPropagation();
          // The press is where the work the click needs is set going, buying back
          // the time the button spends held down. Only the primary button counts:
          // the others never end in a click, so starting the work would only cost
          // the home instance a request.
          if (type === "mousedown" && (event as MouseEvent).button === 0) {
            action.onPressStart();
          }
          if (type === "click") {
            void stateDisplay.handleClick();
          }
        });
      }
    }
  }

  /**
   * Whether every button the latest render placed on `post` still stands in for
   * the host's, for the same actions, with no host button having turned up since
   * for an action that had none then.
   */
  private isRenderedAsBefore(
    post: ExtractedPost,
    actions: readonly ActionButtonSpec[],
  ): boolean {
    const placed = this.placements.get(post.insertionTarget);
    if (placed === undefined) return false;
    const offeredKinds = new Set(actions.map((action) => action.kind));
    for (const kind of placed.keys()) {
      if (!offeredKinds.has(kind)) return false;
    }
    for (const kind of offeredKinds) {
      const button = placed.get(kind);
      if (button === undefined) {
        if (post.existingButtons[kind] !== undefined) return false;
      } else if (!this.replacer.isSubstituteInPlace(post, kind, button)) {
        return false;
      }
    }
    return true;
  }

  clear(post: ExtractedPost): void {
    this.placements.delete(post.insertionTarget);
    this.replacer.restoreActionButtons(post);
  }
}
