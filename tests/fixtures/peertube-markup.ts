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
