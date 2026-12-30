import {
  ActionStateMemory,
  buildActionButtons,
  buildFollowButtons,
  createHomeAccount,
  sendToolbarIconRequest,
} from "../app";
import { ReplaceUnderlineButtonRenderMode } from "../button-render-modes";
import {
  getActiveAccount,
  loadAccountStore,
  supportsAccountExtraction,
  supportsActionButtonReplacement,
  type ActionTarget,
  type AuthState,
  type HomeAccount,
  type PageAdapter,
} from "../core";
import {
  MastodonPageAdapter,
  MastodonV3PublicLayoutPageAdapter,
  MisskeyPageAdapter,
  NodeBBPageAdapter,
  PeerTubePageAdapter,
  PixelfedPageAdapter,
} from "../page-adapters";

/**
 * Content script orchestration.
 *
 * Wires up the design flow of "pick the page adapter -> skip pages whose own
 * client is signed in -> get active account -> check auth -> extract posts (and
 * the accounts offered to follow) via page adapter -> render via button render
 * mode", and reports on the toolbar icon whether the page's buttons are replaced.
 *
 * The render mode is fixed to "replace-underline" for now. In the future, it will
 * be selected by settings.
 */

/**
 * How long the page's DOM has to stay still before rendering.
 *
 * A status page arrives as an app shell with no post markup at all; the client
 * fetches the status over the network and only then builds the action bar. That
 * always lands after `document_idle`, so rendering once at startup finds nothing.
 * Mutations then come in bursts (thread replies, media, relative timestamps), and
 * waiting for the burst to end collapses them into a single render.
 */
const RERENDER_DEBOUNCE_MS = 200;

/**
 * The adapter for the client this page was served with, or `null` on a page no
 * adapter supports.
 *
 * Picked once, when the script loads at `document_idle`: what tells the clients
 * apart is markup the server writes into the document (the web client's mount
 * point, the public layout's root, Misskey's application name, PeerTube's
 * platform, Pixelfed's mount point, NodeBB's body class and manifest link),
 * which is in place by then and stays for the life of the document.
 */
const pageAdapter: PageAdapter | null =
  [
    new MastodonPageAdapter(),
    new MastodonV3PublicLayoutPageAdapter(),
    new MisskeyPageAdapter(),
    new PeerTubePageAdapter(),
    new PixelfedPageAdapter(),
    new NodeBBPageAdapter(),
  ].find((adapter) => adapter.isSupportedPage()) ?? null;

/**
 * Outlives the buttons, which are rebuilt on every render, so that an action the
 * user has taken goes on being shown after the host page redraws the post.
 */
const actionStates = new ActionStateMemory();

let rerenderTimer: ReturnType<typeof setTimeout> | undefined;

/** Renders once the page has been still for {@link RERENDER_DEBOUNCE_MS}. */
function scheduleRender(): void {
  if (rerenderTimer !== undefined) clearTimeout(rerenderTimer);
  rerenderTimer = setTimeout(() => {
    void renderActionButtons();
  }, RERENDER_DEBOUNCE_MS);
}

/**
 * The render mode buttons are placed through, or `null` until the next render
 * starts a new one. It is kept across renders so that it can leave posts that
 * have not changed alone.
 */
let renderMode: ReplaceUnderlineButtonRenderMode | null = null;

/** The account {@link renderMode} has placed buttons for, `null` for none. */
let renderModeAccountId: string | null = null;

/**
 * Logs `message` only when it differs from the previously logged one.
 *
 * The observer re-runs the flow on every burst of DOM changes, so logging
 * unconditionally would flood the host page's console with identical lines.
 */
let lastLoggedStatus: string | null = null;
function logStatusChange(message: string): void {
  if (message === lastLoggedStatus) return;
  lastLoggedStatus = message;
  console.log(message);
}

const pageObserver = new MutationObserver(scheduleRender);

// The button that was used already shows where its action ended up, but another
// place showing the same target does not (the profile header draws its follow
// button twice), and changing a button's state touches no node the observer
// watches. The render mode rebuilds whatever no longer shows the known state.
actionStates.onChange(scheduleRender);

function observePage(): void {
  pageObserver.observe(document.body, { childList: true, subtree: true });
}

/**
 * Counts the renders started so far, so that a render can tell whether a later
 * one has started while it was waiting.
 *
 * Renders are started by DOM changes and by storage changes alike, and each one
 * waits on storage and on the background before touching the page. Without this,
 * a render that started before the only account was removed could finish after
 * the one that followed the removal, putting back buttons bound to that account.
 */
let renderGeneration = 0;

/** The account buttons act through, and the id of its configuration. */
interface DisplayableAccount {
  readonly id: string;
  readonly account: HomeAccount;
}

/**
 * Finds the account buttons may act through, or `null` when no button may be
 * shown on the page at all (spec 3.2).
 *
 * Every reason not to show buttons ends in `null` here, so that the caller has a
 * single place to take back buttons an earlier render left behind. That includes
 * an account that cannot be built or asked for its state: its buttons could only
 * fail, so the error is logged and the buttons go.
 */
async function findDisplayableAccount(): Promise<DisplayableAccount | null> {
  const store = await loadAccountStore();
  const activeConfig = getActiveAccount(store);
  if (activeConfig === null) {
    logStatusChange("[content] No active home account. Not displaying buttons.");
    return null;
  }

  let account: HomeAccount;
  let authState: AuthState;
  try {
    account = createHomeAccount(activeConfig);
    authState = await account.getAuthState();
  } catch (error) {
    console.error("[content] Failed to check the active account.", error);
    return null;
  }
  if (authState !== "authenticated") {
    logStatusChange(
      `[content] Active account is not authenticated (${authState}). Not displaying buttons.`,
    );
    return null;
  }
  return { id: activeConfig.id, account };
}

/**
 * The replacing state and page URL the toolbar icon was last told about, so that
 * the background script is asked again only when either changes.
 *
 * The URL is part of it because Firefox resets a tab's icon when the tab
 * navigates, and whether the history API navigation of a single-page client
 * counts as that is unconfirmed. Telling the icon again on every URL change is
 * right either way.
 */
let reportedToolbarIconState: string | null = null;

/**
 * Shows on this tab's toolbar icon whether its action buttons are replaced.
 *
 * Failing to update the icon leaves the buttons working, so the error is only
 * logged.
 */
function reportReplacing(replacing: boolean): void {
  const iconState = `${String(replacing)} ${location.href}`;
  if (iconState === reportedToolbarIconState) return;
  reportedToolbarIconState = iconState;
  sendToolbarIconRequest(replacing).catch((error: unknown) => {
    console.error("[content] Failed to update the toolbar icon.", error);
  });
}

async function renderActionButtons(): Promise<void> {
  if (pageAdapter === null) {
    return;
  }

  // The replace-underline mode works by substituting the host's own action
  // buttons, which only adapters that know how to do it safely on their target
  // client can offer.
  if (!supportsActionButtonReplacement(pageAdapter)) {
    logStatusChange(
      "[content] This site does not support the replace-underline mode. Not displaying buttons.",
    );
    return;
  }

  // On a page its own client is signed in to, that client's action buttons
  // already act as the signed-in account. Substituting them would replace
  // working buttons with ones that take the long way round (resolving the post
  // through the search API before acting on it) and would act as the active
  // account even when that is a different one. Nothing is gained, so the
  // extension stays out of the way entirely. Asked before the store is read
  // because it costs one lookup in the page and no extension storage access. Unlike the
  // reasons in findDisplayableAccount, this one is fixed for the life of the
  // document, so no earlier render can have left buttons to take back.
  if (pageAdapter.hasSignedInSession()) {
    logStatusChange(
      "[content] This page's own client is signed in. Not displaying buttons.",
    );
    return;
  }

  renderGeneration += 1;
  const generation = renderGeneration;
  const displayable = await findDisplayableAccount();
  // A render started later has read a newer store and has the final say.
  if (generation !== renderGeneration) {
    return;
  }
  // Decided by whether buttons may be shown rather than by how many were placed,
  // so that the icon does not flicker while the client is still loading posts.
  reportReplacing(displayable !== null);

  // The render mode keeps the buttons it placed while they stay in place, and
  // those run the actions of the account they were built for. A new one rebuilds
  // every post once, so it is started whenever that account may have changed.
  const displayedAccountId = displayable?.id ?? null;
  if (renderMode === null || renderModeAccountId !== displayedAccountId) {
    renderMode = new ReplaceUnderlineButtonRenderMode(pageAdapter);
    renderModeAccountId = displayedAccountId;
  }
  const currentRenderMode = renderMode;
  const posts = pageAdapter.extractPosts();
  const accounts = supportsAccountExtraction(pageAdapter)
    ? pageAdapter.extractAccounts()
    : [];
  logStatusChange(
    `[content] Extracted ${posts.length} post(s) and ${accounts.length} account(s).`,
  );

  // Rendering mutates the page, which would otherwise wake the observer and
  // schedule another render indefinitely. Disconnecting also discards the records
  // already queued for these mutations, so reconnecting starts from a clean slate.
  pageObserver.disconnect();
  try {
    const targets: ActionTarget[] = [...posts, ...accounts];
    for (const target of targets) {
      if (displayable === null) {
        currentRenderMode.clear(target);
      } else {
        currentRenderMode.render(
          target,
          "postUrl" in target
            ? buildActionButtons(displayable.account, target, actionStates)
            : buildFollowButtons(displayable.account, target, actionStates),
        );
      }
    }
  } finally {
    observePage();
  }
}

console.log("Fediverse Actions Anyware content script loaded.");
void renderActionButtons();

// Keeps up with the client-side rendering that produces the posts in the first
// place, and with SPA navigation, infinite scroll, and React re-renders that drop
// the substituted buttons afterwards.
if (pageAdapter !== null) {
  observePage();
}

// A page restored from the back-forward cache keeps its buttons, but the tab's
// icon may have been reset when the tab navigated away from it.
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  reportedToolbarIconState = null;
  void renderActionButtons();
});

// Re-renders when anything the extension stores changes, not only the account
// store: logging out or signing in again rewrites an account's credentials alone,
// and whether buttons may be shown depends on those just as much. Which keys hold
// them is known only to each account implementation, and the extension writes to
// storage rarely enough that listening to all of it costs nothing noticeable.
//
// The remembered states go with every such change. What one user has favourited
// is not what the next one has, and the user acting can change without the
// account's id changing: signing in again on the same account may sign in as
// someone else. Telling that apart from writes that leave the user as it was
// would take knowing what each account stores, while forgetting too much only
// shows a post as not acted on, the same as after a reload.
browser.storage.onChanged.addListener((_changes, areaName) => {
  if (areaName !== "local") return;
  actionStates.forgetAll();
  // Buttons kept from before would go on acting as whoever was signed in then.
  renderMode = null;
  void renderActionButtons();
});
