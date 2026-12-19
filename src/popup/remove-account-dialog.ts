import type { HomeAccountConfig } from "../core";
import { getMessage } from "../i18n";

/**
 * Asks the user whether to remove an account, naming the account in question.
 *
 * The dialog is part of the popup's own document rather than `window.confirm`,
 * whose appearance and effect on the popup are up to the browser.
 *
 * @returns Whether the user agreed. Dismissing the dialog with Escape is a refusal.
 */
export function confirmAccountRemoval(
  account: HomeAccountConfig,
): Promise<boolean> {
  const dialog = document.getElementById(
    "remove-account-dialog",
  ) as HTMLDialogElement;
  const message = document.getElementById(
    "remove-account-message",
  ) as HTMLParagraphElement;
  const cancelButton = document.getElementById(
    "cancel-remove-account",
  ) as HTMLButtonElement;
  const confirmButton = document.getElementById(
    "confirm-remove-account",
  ) as HTMLButtonElement;

  message.textContent = getMessage("accountRemoveConfirmMessage", account.label);

  return new Promise((resolve) => {
    let confirmed = false;
    cancelButton.onclick = () => {
      dialog.close();
    };
    confirmButton.onclick = () => {
      confirmed = true;
      dialog.close();
    };
    // Escape closes the dialog without a click, so the answer is given here.
    dialog.addEventListener("close", () => resolve(confirmed), { once: true });
    dialog.showModal();
  });
}
