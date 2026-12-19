import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupAddAccountView } from "../src/popup/add-account-view";

/** Covers when adding a Mastodon account closes the popup. */

const createTab = vi.fn<(options: { url: string }) => Promise<void>>();

function submitMastodonAccount(): void {
  (document.getElementById("account-instance") as HTMLInputElement).value =
    "home.example";
  document
    .getElementById("add-account-form")!
    .dispatchEvent(new Event("submit", { cancelable: true }));
}

describe("popup add account form", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <form id="add-account-form">
        <select id="account-software"><option value="mastodon"></option></select>
        <label id="instance-field"><input id="account-instance" /></label>
        <p id="add-account-error" class="hidden"></p>
        <button type="button" id="cancel-add-account"></button>
        <button type="submit" id="submit-add-account"></button>
      </form>
    `;
    createTab.mockReset().mockResolvedValue();
    vi.stubGlobal("browser", {
      storage: { local: { set: async () => {} } },
      runtime: { getURL: (path: string) => `moz-extension://test/${path}` },
      i18n: { getMessage: (key: string) => key },
      tabs: { create: createTab },
    });
    vi.stubGlobal("fetch", async () =>
      Response.json({ client_id: "c", client_secret: "s" }),
    );
    vi.spyOn(window, "close").mockImplementation(() => {});
    setupAddAccountView({ onAccountAdded: () => {}, onCancel: () => {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("closes the popup once the authorization page has opened", async () => {
    submitMastodonAccount();
    await vi.waitFor(() => expect(window.close).toHaveBeenCalledOnce());
    expect(createTab).toHaveBeenCalledOnce();
  });

  it("stays open to report a failure", async () => {
    createTab.mockRejectedValue(new Error("no tab"));
    submitMastodonAccount();
    await vi.waitFor(() =>
      expect(document.getElementById("add-account-error")!.textContent).toBe(
        "mastodonOAuthError",
      ),
    );
    expect(window.close).not.toHaveBeenCalled();
  });
});
