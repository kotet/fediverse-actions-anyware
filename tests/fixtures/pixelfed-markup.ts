/**
 * Markup of Pixelfed's web client (0.16) as a signed-out visitor sees it.
 *
 * Taken from `https://pixelfed.social` (0.16.0-beta.1) with the icons' paths
 * left out.
 */

/** The server's link for the post `/p/<username>/<id>`, which names it on its server. */
export function pixelfedPostLinks(url: string): string {
  return `<link rel="canonical" href="${url}"><link rel="alternate" type="application/activity+json" href="${url}">`;
}

/**
 * The mount point the server writes into the body, before the client draws into
 * it.
 *
 * @param guest Whether the page was served to a visitor who is not signed in.
 */
export function pixelfedApp(guest = true, contents = ""): string {
  return `<div id="app" data-base="/" data-name="pixelfed" data-domain="pixelfed.social" data-guest="${guest ? "1" : "0"}" data-landing="spotlight" data-welcome="0" data-remote-kits="1" data-intents="1" data-build="1c6bcfc03a7bd8c8" data-story-link-followers="10" data-reduce-motion="0" data-static-header="0" data-static-header-locked="0" data-v-app="">${contents}</div>`;
}

/** An outlined icon as the client draws it. */
function icon(size: number, paths = 1): string {
  const path = `<path d="M0 0" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32px"></path>`;
  return `<svg viewBox="0 0 512 512" width="${size}" height="${size}" fill="currentColor" aria-hidden="true" class="block shrink-0">${path.repeat(paths)}</svg>`;
}

const PART = "group/part flex h-touch shrink-0 items-center focus-visible:outline-none";
const ICON_BUTTON = "relative flex size-touch shrink-0 items-center justify-center rounded-full hover:bg-tile";

export interface ActionBarOptions {
  /** The label of the comment button, which carries the count when there are comments. */
  readonly commentLabel?: string;
  /** Whether the post's comments are turned off. */
  readonly commentsOff?: boolean;
  /** Whether the post is public, which the share button is shown for alone. */
  readonly shareable?: boolean;
}

/** The action bar of a post with media (`ActionBar.vue`). */
export function pixelfedActionBar(options: ActionBarOptions = {}): string {
  const { commentLabel = "Comment", commentsOff = false, shareable = true } = options;
  const comment = commentsOff
    ? `<button type="button" aria-label="Comments are turned off" aria-disabled="true" title="Comments are turned off" class="${PART} text-off cursor-default" data-comments-off=""><span class="flex h-[34px] items-center rounded-full px-2">${icon(25)}</span></button>`
    : `<button type="button" aria-label="${commentLabel}" class="${PART}"><span class="flex h-[34px] items-center rounded-full px-2">${icon(25)}</span></button>`;
  const share = shareable
    ? `<span class="group flex h-touch items-center"><span class="flex h-[34px] items-center rounded-full"><span class="inline-flex"><button type="button" aria-label="Share" aria-haspopup="menu" aria-expanded="false" data-share-menu="" class="${PART}"><span class="flex h-[34px] items-center rounded-l-full pr-1 pl-2">${icon(27, 2)}</span></button></span><!----><button type="button" aria-label="See who shared this, 5 shares" class="${PART}"><span class="flex h-[34px] items-center min-w-7 rounded-r-full pr-2.5 pl-1 text-label">5</span></button></span></span>`
    : "<!---->";
  return `<div class="flex items-center -mx-[9px] h-12 gap-0.5"><span class="group flex h-touch items-center"><span class="flex h-[34px] items-center rounded-full"><button type="button" aria-label="Like" class="${PART}"><span class="flex h-[34px] items-center rounded-l-full pr-1 pl-2">${icon(27)}</span></button><button type="button" aria-label="See who liked this, 87 likes" class="${PART}"><span class="flex h-[34px] items-center min-w-7 rounded-r-full pr-2.5 pl-1 text-label">87</span></button></span></span>${comment}${share}<span class="flex-1"></span><button type="button" aria-label="Bookmark" aria-pressed="false" class="${ICON_BUTTON}">${icon(25)}<!----></button><!----></div>`;
}

/** A comment under a post, with a like button of its own. */
const COMMENT = `<div class="flex gap-3"><p>Merry Christmas!</p><button type="button" aria-label="Like comment" class="flex items-center">${icon(14)}</button><button type="button" aria-label="Comment options" class="flex items-center">${icon(14)}</button></div>`;

/** The page of a post with media, laid out side by side (`PostDetail.vue`, split). */
export function pixelfedPostPage(options: ActionBarOptions = {}): string {
  return `<div class="flex min-h-dvh flex-col bg-bg text-ink"><main class="mx-auto flex w-full max-w-[75rem] flex-1 flex-col px-6 pb-16"><div class="py-7"><div class="flex bg-surface size-full flex-row"><div class="relative min-w-0 flex-1"><img alt=""></div><div class="flex min-w-0 flex-col w-[420px] shrink-0 border-l border-line"><div class="flex-1 overflow-y-auto">${COMMENT}</div><div class="flex shrink-0 flex-col border-t border-line px-4 pt-1 pb-3">${pixelfedActionBar(options)}<p> Liked by <a href="/@Pauloas" class="font-semibold">Pauloas</a></p></div></div></div></div></main></div>`;
}

/** The action bar of a text post or a comment (`ConversationView.vue`). */
export const PIXELFED_CONVERSATION_ACTION_BAR = `<div class="mt-3 border-y border-line"><div class="-mx-[9px] flex h-12 items-center gap-0.5"><button type="button" aria-label="Like" class="${ICON_BUTTON}">${icon(25)}<!----></button><button type="button" aria-label="Reply" class="${ICON_BUTTON}">${icon(23)}<!----></button><button type="button" aria-label="Share" aria-pressed="false" class="${ICON_BUTTON}" data-conversation-share="">${icon(24, 2)}<!----></button><!----><button type="button" aria-label="Copy link" class="${ICON_BUTTON}">${icon(24)}<!----></button></div></div>`;

/** The page of a comment, drawn as a conversation. */
export const PIXELFED_CONVERSATION_PAGE = `<div class="flex min-h-dvh flex-col bg-bg text-ink"><main class="mx-auto flex w-full max-w-[75rem] flex-1 flex-col px-6 pb-16"><div class="py-7"><article class="mx-auto flex w-full max-w-[600px] flex-col"><p>Merry Christmas!</p>${PIXELFED_CONVERSATION_ACTION_BAR}${COMMENT}</article></div></main></div>`;

/** The modal the client opens a post in over the page it was opened from (`PostModal.vue`). */
export function pixelfedPostModal(contents: string): string {
  return `<div class="fixed inset-0 z-50 flex items-center justify-center" data-vt-overlay=""><div role="dialog" aria-modal="true" aria-label="Post by Alessa-Rae" tabindex="-1" data-vt-panel="" class="flex max-h-full outline-none max-w-full"><div class="max-h-[calc(100dvh-96px)] w-[680px] max-w-full overflow-x-hidden overflow-y-auto rounded-2xl bg-surface px-6 py-7 sm:px-10"><article class="mx-auto flex w-full max-w-[600px] flex-col">${contents}</article></div></div></div>`;
}

/** A profile, which shows its posts as a grid of pictures without action buttons. */
export const PIXELFED_PROFILE_PAGE = `<div class="flex min-h-dvh flex-col bg-bg text-ink"><main><div class="grid grid-cols-3"><a href="/p/suburbanindividual/1038150017690889213"><img alt=""></a></div></main></div>`;

/** The follow button in each of its variants (`FollowButton.vue`), for an account not followed. */
const FOLLOW_PILL = `<button type="button" class="inline-flex h-touch items-center justify-center rounded-full px-[18px] text-[15px] font-semibold bg-ink text-bg" aria-pressed="false">Follow</button>`;
const FOLLOW_SMALL = `<button type="button" class="relative inline-flex h-[34px] shrink-0 items-center justify-center rounded-full px-4 text-small font-semibold before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] bg-ink text-bg" aria-pressed="false">Follow</button>`;
const FOLLOW_TEXT = `<button type="button" class="min-h-touch text-small font-semibold text-accent px-2" aria-pressed="false">Follow</button>`;

/** The menu button beside a follow button. */
const MORE_OPTIONS = `<span class="inline-flex"><button type="button" aria-label="More options" class="${ICON_BUTTON}" aria-haspopup="menu" aria-expanded="false">${icon(20)}<!----></button></span>`;

/**
 * The profile header of `@acct`, in the classic layout on a wide screen
 * (`HeaderClassic.vue`).
 */
export function pixelfedProfileHeader(acct = "arcturus"): string {
  return `<div class="flex flex-col pt-10"><header class="flex items-start gap-16 px-12 pb-11" data-hero-detail=""><img alt="" class="block shrink-0 rounded-full"><div class="flex min-w-0 flex-1 flex-col gap-3.5"><div class="flex min-w-0 flex-col gap-1"><h1 class="flex max-w-full min-w-0 items-center gap-1.5 font-display"><span class="min-w-0">arcturus</span><!----><!----></h1><p class="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-mute"><span class="wrap-anywhere">@${acct}</span><!----><!----></p></div><div class="flex items-center gap-2 flex-wrap">${FOLLOW_PILL}<!----><!----><div class="relative shrink-0">${MORE_OPTIONS}</div></div><div class="flex flex-col gap-1.5"><p>Happy hobby photographer. Say hi to <a href="/@ShoulderSeason">@ShoulderSeason</a></p></div></div></header></div>`;
}

/** The header of a post by `arcturus` (`PostDetailHeader.vue`), laid out side by side. */
export const PIXELFED_POST_HEADER = `<header class="flex shrink-0 items-center gap-2.5 h-16 border-b border-line pr-2 pl-4" data-post-header=""><a href="/@arcturus" class="shrink-0 rounded-full" aria-label="arcturus"><img alt=""></a><div class="flex min-w-0 flex-1 flex-col"><a href="/@arcturus" class="truncate leading-[18px] font-semibold" aria-label="arcturus, arcturus" aria-expanded="false" data-account-hover="" data-acct="arcturus">arcturus</a><!----><!----><!----></div>${FOLLOW_TEXT}${MORE_OPTIONS}<!----><!----></header>`;

/**
 * The card shown while hovering over the name of `@acct` (`profile/AccountCard.vue`),
 * teleported into the body.
 *
 * @param movedTo The account it moved to, if it did.
 */
export function pixelfedAccountHoverCard(acct = "arcturus", movedTo?: string): string {
  const moved =
    movedTo === undefined
      ? "<!---->"
      : `<div class="flex flex-col gap-2.5 rounded-[14px] bg-tile p-3" data-account-card-moved=""><p>Moved to <b class="font-semibold">@${movedTo}</b></p><a href="/@${movedTo}">View</a></div>`;
  return `<div role="dialog" aria-label="arcturus" class="fixed z-[70]" style="left: 838px; top: 149.5px; width: 320px;"><div class="flex flex-col gap-3 text-left text-ink normal-case w-[320px] rounded-[20px] border border-line bg-surface p-4 shadow-dock" data-account-card="">${moved}<div class="flex flex-col gap-3"><div class="flex items-start justify-between gap-3"><a href="/@${acct}" class="shrink-0 rounded-full" aria-label="View ${acct}"><img alt=""></a>${FOLLOW_SMALL}</div><div class="flex min-w-0 flex-col gap-0.5"><a href="/@${acct}" class="flex max-w-full min-w-0 items-center gap-1.5 self-start hover:underline"><b class="truncate">arcturus</b></a><p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-mute"><span class="wrap-anywhere"> @${acct} <!----></span></p></div></div></div></div>`;
}

/** A member of a starter kit, shown as a card (`KitMemberCard.vue`). */
function kitMember(acct: string): string {
  return `<div class="flex min-w-0 flex-col gap-3 rounded-[18px] border border-line p-3 flex-1" data-kit-member=""><div class="flex items-center gap-2.5"><a href="/@${acct}" class="shrink-0" aria-label="${acct}"><img alt=""></a><span class="flex min-w-0 flex-1 flex-col"><a href="/@${acct}" class="truncate font-semibold"><bdi>Member</bdi></a><span class="truncate text-caption text-mute">@${acct}</span></span>${FOLLOW_SMALL}</div><a href="/@${acct}" class="block overflow-hidden rounded-[10px]" tabindex="-1" aria-hidden="true"></a></div>`;
}

/**
 * The page of a starter kit, with a member of the server's own and one of
 * another server's, and the tag filters of the kits' page, which carry
 * `aria-pressed` as well.
 */
export const PIXELFED_KIT_PAGE = `<div class="flex min-h-dvh flex-col bg-bg text-ink"><main><div class="flex gap-2"><button type="button" aria-pressed="true">All</button><button type="button" aria-pressed="false">#photography</button></div><div class="grid grid-cols-2">${kitMember("ShoulderSeason")}${kitMember("bluejay@ohai.social")}</div></main></div>`;
