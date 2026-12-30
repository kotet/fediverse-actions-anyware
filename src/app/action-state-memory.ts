import type { ActionKind } from "../core";

/** Keyed by both, since one target carries a state per action. */
function stateKey(target: string, action: ActionKind): string {
  return `${action}\n${target}`;
}

/** What an action left on a target, as far as this memory keeps it. */
type RememberedState = "active" | "pending-approval";

/**
 * Remembers which actions this extension has put into effect on which posts and
 * accounts.
 *
 * The buttons that show those states are built from scratch on every render, and
 * the host client re-renders on its own often enough (relative timestamps alone
 * see to that) that a button which has just been used is regularly replaced. What
 * an action left on the post outlives its button, so it is kept here and restored,
 * rather than falling back to "not in effect" and telling the user something
 * untrue about a post they just favourited.
 *
 * Progress states are deliberately not kept: they last seconds and losing one
 * costs no more than a second click.
 *
 * Nothing is written to storage. A page that is reloaded starts with every button
 * inactive, the same as any post that has not been acted on in this tab. That is
 * what the decision not to fetch the state beforehand already means.
 */
export class ActionStateMemory {
  private readonly states = new Map<string, RememberedState>();
  private readonly changeListeners = new Set<() => void>();

  /**
   * Whether `action` is known to be in effect on `target`, awaiting approval
   * included.
   *
   * @param target The post's URL, or the account's address.
   */
  isActive(target: string, action: ActionKind): boolean {
    return this.states.has(stateKey(target, action));
  }

  /** Whether `action` on `target` is known to be awaiting the other side's approval. */
  isPendingApproval(target: string, action: ActionKind): boolean {
    return this.states.get(stateKey(target, action)) === "pending-approval";
  }

  /**
   * Drops everything remembered.
   *
   * What is kept here is true of one user only: a post the previous user had
   * favourited says nothing about the next one. The caller empties this whenever
   * the user acting may have changed.
   */
  forgetAll(): void {
    this.states.clear();
  }

  /**
   * Records the state an action ended up in, as the home instance reported it,
   * and tells the listeners when that differs from what was known.
   *
   * @param pendingApproval Whether an active action still awaits approval.
   */
  remember(
    target: string,
    action: ActionKind,
    active: boolean,
    pendingApproval = false,
  ): void {
    const key = stateKey(target, action);
    const before = this.states.get(key);
    const after: RememberedState | undefined = !active
      ? undefined
      : pendingApproval
        ? "pending-approval"
        : "active";
    if (after === undefined) {
      this.states.delete(key);
    } else {
      this.states.set(key, after);
    }
    if (before === after) return;
    for (const listener of this.changeListeners) listener();
  }

  /**
   * Calls `listener` whenever {@link remember} changes what is known.
   *
   * Lets the caller bring the other places showing the same target up to date:
   * the button that was used shows the new state itself, but a copy of it
   * elsewhere on the page (the profile header has one for each screen width)
   * does not.
   */
  onChange(listener: () => void): void {
    this.changeListeners.add(listener);
  }
}
