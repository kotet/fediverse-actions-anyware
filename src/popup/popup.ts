import { localizeHtml } from "../i18n";
import { setupAccountListView } from "./account-list-view";
import { setupAddAccountView } from "./add-account-view";

/** Views to switch between in the popup. */
type ViewName = "list" | "add";

/** Shows only the specified view and hides the others. */
function showView(view: ViewName): void {
  const listView = document.getElementById("view-list") as HTMLElement;
  const addView = document.getElementById("view-add") as HTMLElement;
  listView.classList.toggle("hidden", view !== "list");
  addView.classList.toggle("hidden", view !== "add");
}

/** Marks the document on Android, where popup.css lays the popup out differently. */
async function markAndroid(): Promise<void> {
  const { os } = await browser.runtime.getPlatformInfo();
  document.documentElement.classList.toggle("android", os === "android");
}

document.addEventListener("DOMContentLoaded", () => {
  localizeHtml();
  void markAndroid();

  const showAddButton = document.getElementById(
    "show-add-account",
  ) as HTMLButtonElement;
  showAddButton.addEventListener("click", () => {
    showView("add");
  });

  setupAddAccountView({
    onAccountAdded: () => {
      showView("list");
    },
    onCancel: () => {
      showView("list");
    },
  });

  void setupAccountListView();
});
