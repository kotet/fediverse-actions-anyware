import type {
  ActionDirection,
  ActionKind,
  ActionResult,
  ActionTarget,
  ButtonRenderModeKind,
} from "./types";

/**
 * Specification for a single action button rendered by the button render mode.
 *
 * Click behavior (API execution, post resolution and navigation) is encapsulated
 * in `onClick`, keeping the render mode responsible only for how to render.
 */
export interface ActionButtonSpec {
  /** The action kind. */
  readonly kind: ActionKind;
  /** Label displayed on the button. */
  readonly label: string;
  /**
   * Whether the post is known to be in this action's state already, so the button
   * is rendered active and its first click undoes the action.
   *
   * Only ever true for a post acted on earlier in this tab: the state a post is in
   * before that is not fetched, since learning it would cost one request per post
   * on screen.
   */
  readonly initiallyActive: boolean;
  /**
   * Whether the action, known to be active, is still awaiting the other side's
   * approval (a follow request to a locked account). Taken as `false` when absent.
   */
  readonly initiallyPendingApproval?: boolean;
  /**
   * Text to show on the button in place of the host's own while the action is
   * active, for a button that names its action in words rather than with an icon
   * (the follow button). The host's text comes back once it is not.
   *
   * Absent for an icon button, whose look the underline and the host's own
   * active style already change.
   */
  readonly activeTexts?: {
    /** Shown while the action is in effect ("Following"). */
    readonly active: string;
    /** Shown while it awaits approval ("Requested"). */
    readonly pendingApproval: string;
  };
  /**
   * Handler called once the button has been pressed with the primary mouse button
   * but before it is clicked.
   *
   * Lets the work a click will need start while the button is still held down.
   * Nothing is reported back, and a press that never becomes a click simply
   * discards it.
   */
  readonly onPressStart: () => void;
  /**
   * Handler called when the button is clicked.
   *
   * Reports how the action ended instead of swallowing it, because showing the
   * outcome is the render mode's responsibility (spec 3.8).
   *
   * @param direction Which way to act, decided by the render mode from the state
   *   the button is currently showing.
   */
  readonly onClick: (direction: ActionDirection) => Promise<ActionResult>;
}

/**
 * Button render mode abstraction.
 *
 * Responsibility: switching the method of rendering action buttons.
 * Displays action buttons in one of three ways ("replace-underline", "append", or "popup")
 * based on the existing button elements and insertion target from the page adapter.
 * The implementation is switched based on user settings.
 *
 * Suppressing button display when the home account is unauthenticated is handled
 * by the caller layer checking auth state and calling clear instead of render.
 */
export interface ButtonRenderMode {
  /** The kind of this render mode. */
  readonly mode: ButtonRenderModeKind;

  /**
   * Renders action buttons for a single post or account.
   *
   * May leave the buttons of an earlier render in place when nothing on the post
   * has changed since, so one instance must only be given actions bound to one
   * account. When the account may have changed, use a new instance.
   *
   * @param target The target post or account (includes existing button elements
   *   and insertion target).
   * @param actions List of action button specs to render.
   */
  render(target: ActionTarget, actions: readonly ActionButtonSpec[]): void;

  /**
   * Takes back everything an earlier render left on `post`, leaving the host page
   * as it would be without this extension. Safe to call when nothing was rendered.
   *
   * A button left over from an earlier render still acts through the account that
   * was active back then, so the caller clears every post once no account may act.
   */
  clear(target: ActionTarget): void;
}
