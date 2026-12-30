# Fediverse Actions Anyware

[日本語](README.ja.md)

A Firefox extension that lets you favourite, boost, bookmark and reply to posts on Mastodon, Misskey, PeerTube and Pixelfed instances and NodeBB forums you are not signed in to, follow accounts on Mastodon, Misskey and Pixelfed instances, and subscribe to channels on PeerTube instances, with your own Mastodon account.

Found a post on another instance and want to favourite it? Normally you would have to copy its URL, open your own instance, search for it there, and act on it from there. This extension does this for you from the page you are already on.

## Usage

1. Open the popup from the toolbar icon (on Android, from Extensions in the Firefox menu) and register your Mastodon account (your "home account"). You sign in on your own instance's page, so the extension never sees your password.
2. Open a post on a Mastodon, Misskey, PeerTube or Pixelfed instance or a NodeBB forum you are not signed in to. Its reply, boost, favourite and bookmark buttons are replaced with copies marked by a thin underline, and on desktop the star in the toolbar icon turns gold.
3. Press a replaced button, and the action runs on your home instance. Press it again to undo.
4. Reply opens the same post on your home instance in a new tab, where you write the reply.
5. On a Mastodon instance you are not signed in to, the follow buttons of accounts (on profiles, in hover cards, in account lists, search results and the profile directory) are replaced the same way, and so are those of a Misskey instance (on profiles and in account lists such as followers) and of a Pixelfed instance (on profiles, beside the author of a post, in hover cards and among the members of a starter kit), as are the subscribe buttons of channels on a PeerTube instance (on a channel's page, on a video's page, in an account's list of channels and in search results). Press one to follow the account from your home account; it then reads "Following", or "Requested" for a locked account that has yet to approve. Press it again to unfollow or to withdraw the request. Following a PeerTube channel is what subscribing to it is. A replaced subscribe button no longer opens the menu of other ways to subscribe, such as RSS.

The underline on a button shows its state.

| Underline | State |
|-----------|-------|
| Thin solid line | Not run yet (marks a button that acts through your home account) |
| Moving dashes | Running |
| Thick purple line | Favourited, boosted, bookmarked or followed (including a follow request awaiting approval) |
| Dots | Failed (the reason appears at the bottom of the screen) |

## Works on

- Post pages and timelines of the standard Mastodon web interface, and its follow buttons: on profiles, in hover cards, in account lists such as followers, in search results and in the profile directory. A follow button the page has disabled (for an account that moved, for example) is left as it is
- The public pages Mastodon 3.x shows to visitors who are not signed in (post pages, account pages, the public timeline and hashtag pages), including the follow button of an account page. These pages have no bookmark button to begin with, so bookmarking is not available there. The public timeline and hashtag pages have no reply button either
- Notes and timelines of the standard Misskey web interface, and its follow buttons: on profiles and in account lists such as followers. The reaction button becomes a heart-shaped favourite button. Misskey has no bookmark button to begin with, so bookmarking is not available there. Misskey 11 shows no follow button to visitors who are not signed in
- Video pages of the standard PeerTube web interface. Of the video's buttons, only the like button is replaced, and it favourites the video, which PeerTube counts as a like. Videos played from a playlist are not covered. The subscribe buttons of channels (on a channel's page, on a video's page, in an account's list of channels and in search results) are replaced too, but not the button on an account's page that subscribes to all of its channels
- Post pages of the web interface Pixelfed 0.16 and later serve, and its follow buttons: on profiles, beside the author of a post, in hover cards and among the members of a starter kit. Post pages include a post or a comment opened over another page. Text posts and comments have no bookmark button to begin with, so bookmarking is not available there. Posts from other servers shown on a Pixelfed instance are not covered
- Topics of NodeBB 4 forums with the standard Harmony theme. Only the reply and upvote buttons are replaced; the upvote button favourites the post, which NodeBB counts as an upvote. NodeBB has no boost or bookmark button for them to stand in for. The reply button, which NodeBB hides from visitors, is shown. A forum can choose not to hand its posts out to other servers, and the buttons then fail
- Several home accounts can be registered; the one selected in the popup is used
- On pages of an instance you are signed in to, the extension adds nothing, because the page's own buttons already act as your account there
- Firefox 140 or later for desktop, and Firefox 142 or later for Android

Not supported yet:

- Misskey accounts as home accounts
- Other fediverse software, and alternative Mastodon web interfaces
- Settings (for example, choosing which buttons to replace)

## Data

The extension talks only to the Mastodon instances you register. When you press one of its buttons, it sends the URL of that post, or for a follow button the address of that account (such as `user@example.social`), to your home instance to look it up there, then performs the action. Nothing is sent to the developer or to anyone else.

- To respond faster, the lookup starts as soon as a button is pressed down. The URL or address is sent even if you then move the pointer away without completing the click
- Nothing is sent about posts or accounts whose buttons you have not pressed. The contents of posts and of the page you are viewing are never sent. Whether you already follow an account is not looked up in advance, so a follow button starts out as "Follow" even for an account you follow; pressing it then leaves you following and shows so
- Registered accounts and access tokens are kept in the extension's local storage inside Firefox. Logging out deletes the access token, and removing an account deletes everything stored for it

## Build

Node.js and npm are required.

```sh
npm ci
node build.mjs --release
npx web-ext build --source-dir dist-release --artifacts-dir web-ext-artifacts/release --overwrite-dest
```

The extension is written to `dist-release/` and the zip to `web-ext-artifacts/release/`. [BUILD.md](BUILD.md) has the full instructions, including the environment and how to verify the result, for AMO reviewers.

The version comes from a git tag such as `0.2.0`, so a release build (`--release`) can only be made on a tagged commit. On an untagged commit, use the development build (`node build.mjs`, written to `dist/`), whose version is `0.0.0`.

Pushing a tag such as `0.2.0` makes GitHub Actions submit a new version to AMO, the Firefox add-on store (`.github/workflows/release.yml`).

## Development

The development workflow, the directory layout, and the split between checks that run in unit tests and checks that need a real browser are documented in [docs/development.md](docs/development.md) (in Japanese).

Firefox is driven through the firefox-devtools MCP server:

```sh
claude mcp add firefox-devtools npx @mozilla/firefox-devtools-mcp@latest
```

## License

Licensed under the Mozilla Public License 2.0. See [LICENSE](LICENSE).
