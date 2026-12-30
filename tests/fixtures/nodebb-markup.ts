/**
 * Markup of NodeBB's web client (4.17, Harmony theme) as a visitor who is not
 * signed in sees it.
 *
 * Taken from `https://community.nodebb.org` (4.17.4), with the avatars, the
 * header and the content of each post left out.
 */

/** Class the server puts on the body of a page for a visitor, and for a signed-in user. */
export const NODEBB_GUEST_BODY_CLASS =
  "page-topic page-topic-19277 page-topic-nodebb-inc.-to-go-all-in-on-ai-development template-topic page-topic-category-2 page-topic-category-general-discussion parent-category-2 page-status-200 theme-harmony user-guest skin-noskin";
export const NODEBB_SIGNED_IN_BODY_CLASS =
  "page-topic page-topic-19277 page-topic-nodebb-inc.-to-go-all-in-on-ai-development template-topic page-topic-category-2 page-topic-category-general-discussion parent-category-2 page-status-200 theme-harmony user-loggedin skin-noskin";

/**
 * The links the server writes into the head of every page, the icons left out.
 *
 * @param relativePath The path of the site the forum is served below, if any.
 */
export function nodebbHeadLinks(relativePath = ""): string {
  return (
    `<link rel="icon" type="image/x-icon" href="${relativePath}/assets/uploads/system/favicon.ico?v=1">` +
    `<link rel="manifest" href="${relativePath}/manifest.webmanifest" crossorigin="use-credentials">` +
    `<link rel="search" type="application/opensearchdescription+xml" title="NodeBB Community" href="${relativePath}/osd.xml">`
  );
}

export interface PostOptions {
  /** Classes on the post besides those every post has, such as `deleted`. */
  readonly classes?: string;
  /** Whether the forum counts votes, which shows the upvote button. */
  readonly votes?: boolean;
  /** Posts shown under this one after its replies are opened. */
  readonly replies?: string;
}

/** A post of a topic, `pid` being its number on this forum or its URL on another server. */
export function nodebbPost(pid: string, options: PostOptions = {}): string {
  const { classes = "", votes = true, replies = "" } = options;
  const voteButtons = votes
    ? `<div class="d-flex gap-1 votes align-items-center">
<a component="post/upvote" href="#" class="btn btn-ghost btn-sm" title="Upvote post">
<i class="fa fa-fw fa-chevron-up text-primary"></i>
</a>
<a href="#" class="px-2 btn btn-ghost btn-sm" component="post/vote-count" data-votes="2" title="Voters">2</a>
<a component="post/downvote" href="#" class="btn btn-ghost btn-sm" title="Downvote post">
<i class="fa fa-fw fa-chevron-down text-primary"></i>
</a>
</div>`
    : "";
  return `<li component="post" class="pt-4 ${classes}" data-index="0" data-pid="${pid}" data-uid="1" itemprop="comment" itemscope>
<a component="post/anchor" data-index="0" id="1"></a>
<div class="d-flex align-items-start gap-3 post-container-parent">
<div class="post-container d-flex gap-2 flex-grow-1 flex-column w-100" style="min-width:0;">
<div class="content text-break" component="post/content" itemprop="text"><p dir="auto">Content</p></div>
<div component="post/footer" class="post-footer border-bottom pb-2">
<div class="d-flex flex-wrap-reverse gap-2 justify-content-end">
<div component="post/actions" class="d-flex flex-wrap flex-grow-1 align-items-start align-items-lg-center justify-content-end gap-1 post-tools">
<span class="reactions" component="post/reactions" data-pid="${pid}">
<a href="#" class="reaction-add btn btn-ghost btn-sm " component="post/reaction/add" data-pid="${pid}" title="Add reaction">
<i class="fa fa-face-smile text-primary"></i>
</a>
</span>
<div class="d-flex gap-1">
<a component="post/reply" href="#" class="btn btn-ghost btn-sm hidden" title="Reply"><i class="fa fa-fw fa-reply text-primary"></i></a>
<a component="post/quote" href="#" class="btn btn-ghost btn-sm hidden" title="Quote"><i class="fa fa-fw fa-quote-right text-primary"></i></a>
${voteButtons}
<span component="post/tools" class="dropdown bottom-sheet ">
<a class="btn btn-ghost btn-sm ff-secondary dropdown-toggle" href="#" data-bs-toggle="dropdown" aria-haspopup="true" aria-expanded="false" aria-label="Post tools"><i class="fa fa-fw fa-ellipsis-v text-primary"></i></a>
<ul class="dropdown-menu dropdown-menu-end p-1 text-sm" role="menu"></ul>
</span>
</div>
</div>
</div>
</div>
<div component="post/replies/container" class="my-2 col-11 border rounded-1 p-3 hidden-empty">${replies}</div>
</div>
</div>
</li>`;
}

/** The list of a topic's posts, as the client draws it into the page's content. */
export function nodebbTopic(posts: string): string {
  return `<div id="content"><div class="topic"><ul component="topic" class="posts timeline list-unstyled p-0 py-3" data-tid="19277" data-cid="3">${posts}</ul></div></div>`;
}
