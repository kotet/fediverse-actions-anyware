/** Class of the notice element. Styled by `src/content/content.css`. */
const FAILURE_NOTICE_CLASS = "faa-failure-notice";

let notice: HTMLElement | undefined;
/** Which button the showing notice is about. */
let noticeOwner: string | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

/** Takes the failure notice off the page, if one is showing. */
function hideFailureNotice(): void {
  clearTimeout(hideTimer);
  notice?.remove();
  notice = undefined;
  noticeOwner = undefined;
}

/**
 * Takes the failure notice off the page if it is about `owner`.
 *
 * A notice about another button stays, since on a touch screen it is the only
 * place its reason can be read.
 */
export function hideFailureNoticeOf(owner: string): void {
  if (noticeOwner === owner) hideFailureNotice();
}

/**
 * Shows why an action failed at the bottom of the screen for `durationMs`.
 *
 * The button's own wording is in its `title`, which a touch screen has no way to
 * show. Only the latest failure is shown.
 *
 * The notice goes next to `<body>` rather than inside it: the content script
 * renders again whenever nodes are added to or removed from the body.
 *
 * @param owner Identifies the button that failed, for {@link hideFailureNoticeOf}.
 */
export function showFailureNotice(
  owner: string,
  message: string,
  durationMs: number,
): void {
  hideFailureNotice();
  noticeOwner = owner;
  notice = document.createElement("div");
  notice.className = FAILURE_NOTICE_CLASS;
  notice.setAttribute("role", "alert");
  notice.textContent = message;
  document.documentElement.append(notice);
  hideTimer = setTimeout(hideFailureNotice, durationMs);
}
