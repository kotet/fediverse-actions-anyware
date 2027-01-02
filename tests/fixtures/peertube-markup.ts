/**
 * Markup of PeerTube's web client as a signed-out visitor sees it.
 *
 * Taken from `https://peertube.org` (9.0.1) with the icons' paths and the
 * dropdown's contents left out. Angular's `_ngcontent-*` attributes, which scope
 * the components' styles, are kept on the rating component: a copy must keep them
 * to be styled as the host's button.
 */

/** What tells a page as PeerTube's. The client writes it into the head. */
export const PEERTUBE_META = `<meta property="og:platform" content="PeerTube">`;

/** A Feather icon as PeerTube renders it, with the path left out. */
function featherIcon(iconName: string, feather: string): string {
  return `<my-global-icon _ngcontent-ng-c8676288="" iconname="${iconName}" _nghost-ng-c1677270374="" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="feather feather-${feather}"><path d="M0 0"></path></svg></my-global-icon>`;
}

/**
 * The action bar under the player.
 *
 * @param likes The count on the like button, which PeerTube leaves out at zero.
 */
export function peerTubeActionBar(likes = 226): string {
  const count = likes > 0 ? `<span _ngcontent-ng-c8676288="" class="count">${likes}</span>` : "";
  return `<my-action-buttons _ngcontent-ng-c4073178923="" _nghost-ng-c3118137703=""><div _ngcontent-ng-c3118137703="" class="video-actions-rates"><div _ngcontent-ng-c3118137703="" class="video-actions justify-content-end"><my-video-rate _ngcontent-ng-c3118137703="" _nghost-ng-c8676288=""><!----><button _ngcontent-ng-c8676288="" placement="bottom auto" class="action-button action-button-like" aria-pressed="false" aria-label="Like this video">${featherIcon("like", "thumbs-up")}${count}<!----></button><!----><button _ngcontent-ng-c8676288="" placement="bottom auto" class="action-button action-button-dislike" aria-pressed="false" aria-label="Dislike this video">${featherIcon("dislike", "thumbs-down")}<!----></button><!----></my-video-rate><button _ngcontent-ng-c3118137703="" aria-label="Open the modal to share this video" class="action-button">${featherIcon("share", "share-2")}<span _ngcontent-ng-c3118137703="" class="icon-text">SHARE</span></button><!----><button _ngcontent-ng-c3118137703="" aria-label="Open the modal to download this video" class="action-button action-button-download">${featherIcon("download", "download")}<span _ngcontent-ng-c3118137703="" class="icon-text d-none d-sm-inline">DOWNLOAD</span></button><!----><my-video-actions-dropdown _ngcontent-ng-c3118137703=""><button class="dropdown-toggle action-button border-0 icon-only peertube-button secondary-button" aria-expanded="false">${featherIcon("more-horizontal", "more-horizontal")}</button></my-video-actions-dropdown></div></div></my-action-buttons>`;
}

/** The page of a video, cut down to the player's place and the action bar. */
export const PEERTUBE_VIDEO_PAGE = `<my-app><div class="root"><my-video-watch><div id="videojs-wrapper"></div><div class="video-info"><h1 class="video-info-name">A video</h1>${peerTubeActionBar()}</div></my-video-watch></div></my-app>`;

/** A list of videos, which has no action bar. */
export const PEERTUBE_VIDEO_LIST_PAGE = `<my-app><div class="root"><my-videos-list><div class="videos"><my-video-miniature><a href="/w/2oUuzr3vw5NXMytuWtxcBh" class="video-thumbnail"></a></my-video-miniature></div></my-videos-list></div></my-app>`;

/**
 * The page of a video on PeerTube 3.x, whose action bar is not yet a component
 * of its own. Taken from `https://peertube.communecter.org` (3.2.1), cut down
 * like {@link PEERTUBE_VIDEO_PAGE}.
 */
export const PEERTUBE_V3_VIDEO_PAGE = `<my-app><div class="root"><my-video-watch><div id="videojs-wrapper"></div><div class="video-info"><h1 class="video-info-name">A video</h1><div _ngcontent-mal-c181="" class="video-actions-rates"><div _ngcontent-mal-c181="" class="video-actions justify-content-end"><button _ngcontent-mal-c181="" placement="bottom auto" class="action-button action-button-like" aria-pressed="false" aria-label="Like this video"><my-global-icon _ngcontent-mal-c181="" iconname="like" _nghost-mal-c69=""><svg class="feather feather-thumbs-up"></svg></my-global-icon><!----></button><button _ngcontent-mal-c181="" placement="bottom auto" class="action-button action-button-dislike" aria-pressed="false" aria-label="Dislike this video"><my-global-icon _ngcontent-mal-c181="" iconname="dislike" _nghost-mal-c69=""><svg class="feather feather-thumbs-down"></svg></my-global-icon><!----></button></div></div></div></my-video-watch></div></my-app>`;

/**
 * The subscribe button as a signed-out visitor sees it, taken from
 * `https://peertube.org` (9.0.1) with the menu's contents left out: a single
 * button opening a menu of ways to subscribe.
 */
export function peerTubeSubscribeButton(): string {
  return `<my-subscribe-button _ngcontent-ng-c4073178923="" _nghost-ng-c1249463455=""><div _ngcontent-ng-c1249463455="" role="group" ngbdropdown="dropdown" autoclose="outside" placement="bottom-right bottom-left bottom auto" aria-label="Multiple ways to subscribe to the current channel" class="btn-group loaded dropdown"><!----><!----><button _ngcontent-ng-c1249463455="" ngbdropdowntoggle="" type="button" class="dropdown-toggle btn peertube-button primary-button" aria-expanded="false"><div _ngcontent-ng-c1249463455="" class="d-inline-block">Subscribe<!----><!----><!----></div><!----></button><!----><div _ngcontent-ng-c1249463455="" data-nosnippet="" ngbdropdownmenu="" class="dropdown-menu"><div class="dropdown-header">Using an ActivityPub account</div><button _ngcontent-ng-c1249463455="" type="button" class="dropdown-item"><span>Subscribe with an account on this instance</span></button></div></div></my-subscribe-button>`;
}

/**
 * The subscribe button on PeerTube 3.x, taken from
 * `https://peertube.communecter.org` (3.2.1), before the `peertube-button`
 * classes.
 */
export function peerTubeV3SubscribeButton(): string {
  return `<my-subscribe-button _ngcontent-luu-c181="" _nghost-luu-c140=""><div _ngcontent-luu-c140="" role="group" ngbdropdown="" autoclose="outside" placement="bottom-right bottom-left bottom auto" class="btn-group-subscribe btn-group dropdown"><button _ngcontent-luu-c140="" ngbdropdowntoggle="" aria-label="Open subscription dropdown" class="dropdown-toggle btn btn-sm dropdown-toggle-split" aria-expanded="false"><span _ngcontent-luu-c140="" class="ng-star-inserted">Subscribe<!----><!----><!----></span><!----><!----></button><div _ngcontent-luu-c140="" ngbdropdownmenu="" class="dropdown-menu"><button _ngcontent-luu-c140="" class="dropdown-item"><span>Subscribe with an account on this instance</span></button></div></div></my-subscribe-button>`;
}

/**
 * The head of a channel's page, which draws the buttons twice: in a row shown on
 * wide screens and in one shown on narrow ones.
 */
export function peerTubeChannelHeader(handle: string, subscribeButton = peerTubeSubscribeButton()): string {
  return `<div class="margin-content channel-info"><div class="channel-avatar-row"><div><div class="section-label">VIDEO CHANNEL</div><div class="actor-info"><div><div class="actor-display-name"><h1>A channel</h1></div><div class="actor-handle"><span>@${handle}</span></div></div><div class="channel-buttons right">${subscribeButton}</div></div></div></div><div class="channel-buttons bottom">${subscribeButton}</div><div class="owner-block"><a class="view-account peertube-button-link primary-button short mt-3" href="/a/owner">View account</a></div></div>`;
}

/**
 * The row under the player naming the video's channel and account, taken from
 * `https://peertube.org` (9.0.1).
 *
 * @param channelHref The link to the channel, or `null` for a channel with the
 *   generic name PeerTube gives an account's first, which the row does not link.
 */
export function peerTubeVideoChannelRow(channelHref: string | null, accountHref: string): string {
  const avatarHref = channelHref ?? accountHref;
  const links =
    channelHref === null
      ? `<a class="single-link" href="${accountHref}"><span>owner</span></a>`
      : `<a href="${channelHref}">A channel</a><a href="${accountHref}"><span>By owner</span></a>`;
  return `<div class="pt-3 border-top video-info-channel d-flex"><div class="video-info-channel-left d-flex"><my-account-on-channel-avatar><div class="root"><my-actor-avatar actortype="channel" class="channel"><a href="${avatarHref}"><img alt="" src="" class="avatar channel"></a></my-actor-avatar></div></my-account-on-channel-avatar><div class="video-info-channel-left-links ms-1">${links}</div></div>${peerTubeSubscribeButton()}</div>`;
}

/** The list of an account's channels, as `account-video-channels.component.html` draws it. */
export function peerTubeAccountChannels(names: readonly string[]): string {
  const channels = names
    .map(
      (name) =>
        `<div class="channel"><div class="channel-avatar-row"><h2><a href="/c/${name}">${name}</a></h2></div>${peerTubeSubscribeButton()}<a class="button-show-channel peertube-button-link primary-button" href="/c/${name}">Show this channel</a></div>`,
    )
    .join("");
  return `<my-account-video-channels><div class="margin-content"><div class="channels">${channels}</div></div></my-account-video-channels>`;
}

/**
 * The head of an account's page, whose button subscribes to every channel of the
 * account at once.
 */
export const PEERTUBE_ACCOUNT_HEADER = `<div class="account-info"><div class="buttons">${peerTubeSubscribeButton().replace(">Subscribe<", ">Subscribe to all channels<")}</div></div>`;

/** A channel the search found, as `search.component.html` draws it. */
export function peerTubeSearchChannel(href: string): string {
  return `<div class="entry video-channel"><my-actor-avatar actortype="channel"><a href="${href}"></a></my-actor-avatar><div class="video-channel-info"><div role="heading" aria-level="2"><a class="video-channel-names" href="${href}"><div class="video-channel-display-name me-2">A channel</div></a></div></div>${peerTubeSubscribeButton()}</div>`;
}
