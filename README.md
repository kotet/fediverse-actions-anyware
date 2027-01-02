# Fediverse Actions Anyware

[日本語](README.ja.md)

A Firefox extension that lets you favourite, boost, bookmark and reply to posts on Mastodon, Misskey, PeerTube and Pixelfed instances and NodeBB forums you are not signed in to, follow accounts on Mastodon, Misskey and Pixelfed instances, and subscribe to channels on PeerTube instances, with your own Mastodon account.

Found a post on another instance and want to favourite it? Normally you would have to copy its URL, open your own instance, search for it there, and act on it from there. This extension does this for you from the page you are already on.

## Usage

1. Open the popup from the toolbar icon (on Android, from Extensions in the Firefox menu) and register your Mastodon account (your "home account"). You sign in on your own instance's page, so the extension never sees your password.
2. Open a post on a Mastodon, Misskey, PeerTube or Pixelfed instance or a NodeBB forum you are not signed in to. Its reply, boost, favourite and bookmark buttons are replaced with copies marked by a thin underline, and on desktop the star in the toolbar icon turns gold.
3. Press a replaced button, and the action runs on your home instance. Press it again to undo.
4. Reply opens the same post on your home instance in a new tab, where you write the reply.
5. The follow buttons of accounts (on PeerTube, the subscribe buttons of channels) are replaced the same way. Press one to follow the account from your home account; it then reads "Following", or "Requested" for a locked account that has yet to approve. Press it again to unfollow or to withdraw the request.

Which buttons are replaced on which software is listed under [Works on](#works-on).

The underline on a button shows its state.

| Underline | State |
|-----------|-------|
| Thin solid line | Not run yet (marks a button that acts through your home account) |
| Moving dashes | Running |
| Thick purple line | Favourited, boosted, bookmarked or followed (including a follow request awaiting approval) |
| Dots | Failed (the reason appears at the bottom of the screen) |

## Works on

On pages of an instance you are not signed in to, these buttons are replaced.

| Software | Reply | Boost | Favourite | Bookmark | Follow |
|----------|:-----:|:-----:|:---------:|:--------:|:------:|
| Mastodon | ✓ | ✓ | ✓ | ✓ | ✓ |
| Public pages of Mastodon 3.x | ✓ | ✓ | ✓ | — | ✓ |
| Misskey | ✓ | ✓ | ✓ | — | ✓ |
| PeerTube | — | — | ✓ | — | ✓ |
| Pixelfed | ✓ | ✓ | ✓ | ✓ | ✓ |
| NodeBB | ✓ | — | ✓ | — | — |

A dash marks an action the software's pages have no button for, or one not supported yet.

### Reply

- Mastodon, the public pages of Mastodon 3.x, Misskey, Pixelfed and NodeBB
- Opens the same post on your home instance in a new tab
- The public timeline and hashtag pages of Mastodon 3.x have no reply button to begin with
- On NodeBB, the reply button, which NodeBB hides from visitors, is shown

### Boost

- Mastodon, the public pages of Mastodon 3.x, Misskey and Pixelfed
- On Misskey the renote button is replaced, and on Pixelfed the share button

### Favourite

- Mastodon, the public pages of Mastodon 3.x, Misskey, PeerTube, Pixelfed and NodeBB
- On Misskey, the reaction button becomes a heart-shaped favourite button
- On PeerTube the like button of a video, and on NodeBB the upvote button of a post, is replaced and favourites it, which that software counts as a like or an upvote

### Bookmark

- Mastodon and Pixelfed
- Text posts and comments on Pixelfed have no bookmark button to begin with

### Follow

- Mastodon: on profiles, in hover cards, in account lists such as followers, in search results and in the profile directory. A follow button the page has disabled (for an account that moved, for example) is left as it is
- Public pages of Mastodon 3.x: on account pages
- Misskey: on profiles and in account lists such as followers. Misskey 11 shows no follow button to visitors who are not signed in
- Pixelfed: on profiles, beside the author of a post, in hover cards and among the members of a starter kit
- PeerTube: the subscribe buttons of channels, on a channel's page, on a video's page, in an account's list of channels and in search results. Following a channel is what subscribing to it is. A replaced subscribe button no longer opens the menu of other ways to subscribe, such as RSS. The button on an account's page that subscribes to all of its channels is not replaced

### Pages covered

- Mastodon: post pages and timelines of the standard web interface
- Public pages of Mastodon 3.x: the post pages, account pages, public timeline and hashtag pages it shows to visitors who are not signed in
- Misskey: notes and timelines of the standard web interface
- PeerTube: video pages of the standard web interface, and the pages listed under Follow. Videos played from a playlist are not covered
- Pixelfed: post pages of the web interface Pixelfed 0.16 and later serve, including a post or a comment opened over another page, and the pages listed under Follow. Posts from other servers shown on a Pixelfed instance are not covered
- NodeBB: topics of NodeBB 4 forums with the standard Harmony theme. A forum can choose not to hand its posts out to other servers, and the buttons then fail

### Other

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
