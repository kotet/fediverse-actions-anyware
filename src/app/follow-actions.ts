import type { ActionButtonSpec, ExtractedAccount, HomeAccount } from "../core";
import { getMessage } from "../i18n";
import type { ActionStateMemory } from "./action-state-memory";

/**
 * Builds the follow button spec for an account on the page, bound to the active
 * account, to pass to the render mode.
 *
 * The counterpart of `buildActionButtons` for an account rather than a post.
 *
 * @param account The active account that follows.
 * @param target The account on the page to follow.
 * @param stateMemory Where the state following leaves is kept, so that buttons
 *   built for a later render, and the other places showing the same account,
 *   start out showing it.
 */
export function buildFollowButtons(
  account: HomeAccount,
  target: ExtractedAccount,
  stateMemory: ActionStateMemory,
): ActionButtonSpec[] {
  return [
    {
      kind: "follow",
      label: getMessage("actionLabelFollow"),
      initiallyActive: stateMemory.isActive(target.acct, "follow"),
      initiallyPendingApproval: stateMemory.isPendingApproval(target.acct, "follow"),
      // The host's follow button says what it does in words, and the host would
      // change them once followed; the copy has to do that itself.
      activeTexts: {
        active: getMessage("followButtonTextFollowing"),
        pendingApproval: getMessage("followButtonTextRequested"),
      },
      onPressStart: () => {
        void account.startResolvingAccount(target.acct);
      },
      onClick: async (direction) => {
        const result = await account.performAccountAction(
          "follow",
          direction,
          target.acct,
        );
        if (result.ok && result.active !== null) {
          stateMemory.remember(
            target.acct,
            "follow",
            result.active,
            result.pendingApproval ?? false,
          );
        }
        return result;
      },
    },
  ];
}
