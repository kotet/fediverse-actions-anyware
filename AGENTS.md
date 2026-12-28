# AGENTS.md

## 関連ドキュメント

- [docs/development.md](docs/development.md) — 開発フロー（lint・インストール・動作確認の手順）
- [docs/human-only-verification.md](docs/human-only-verification.md) — 動作確認を人間とエージェントに振り分ける基準（人間へ依頼する手順は常設せず都度書く）

## ブラウザ操作

Firefox の操作には **firefox-devtools MCP** を使う。サーバーの定義はリポジトリ直下の `.mcp.json` にあり、`.claude/settings.json` の `enabledMcpjsonServers` で有効にしている。

**ブラウザで動作を確認したら、必ずスクリーンショットを撮り、画像を見て判定する。** `evaluate_script` で読んだ計算済みスタイルや属性が正しくても、描かれているとは限らない。撮る状態と範囲は [docs/development.md](docs/development.md) の「見た目は必ずスクリーンショットで確かめる」に従う。

### `web-ext run` は使用しない

`web-ext run` は MCP が接続している Firefox とは別プロセスを起動するため、MCP 経由で操作できない。拡張機能のインストールには `mcp__firefox-devtools__install_extension` を使う。

例外は Android での確認で、MCP が使えないため `web-ext run -t firefox-android` を使う（[docs/development.md](docs/development.md) の「Android での動作確認」）。

### ポップアップはタブで開いて操作する

`.mcp.json` で MCP サーバーに `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` を渡しているため、`moz-extension://` のページへ `navigate_page` できる。この環境変数が無いと BiDi が拒否する（`not allowed in this context`）。ツールバーから開く本物のポップアップパネルは操作できないので、同じ `popup.html` をタブで開いて代わりにする。

1. `install_extension` でインストールしたあと、`list_extensions` で UUID を調べる。**UUID は Firefox のプロファイルが作り直されると変わる**（同じプロファイルでの再インストールでは変わらなかった）。値を覚えておかず、その都度調べる。
2. `navigate_page` で `moz-extension://<UUID>/popup/popup.html` を開き、`take_snapshot`・`click_by_uid`・`screenshot_page` で操作と観測をする。

守ること:

- **状態はポップアップ UI の操作で作る。** このタブでは `evaluate_script` が拡張機能の realm で動き、`browser.storage` などの API をすべて呼べる。ストレージを直接書き換えて状態を作ると、UI の不具合を見逃すため、`evaluate_script` は読み取りだけに使う。
- **一覧は遅れて描かれる。** `popup.html` の初期状態は「No accounts registered.」を表示しており、一覧はストレージ・各アカウントの認証状態・権限を読み終えてから描かれる（`refreshAccountList`）。`navigate_page` はその前に戻るので、直後のスナップショットではアカウントがあっても空に見える。「Add」を押したあとも同じ。少し待ってスナップショットを取り直して確かめる。

本物のパネルとの違い:

- パネルの枠など、ブラウザ chrome が描画する部分は写らない。幅は `popup.css` が `body` を 280px に固定しているので、本物と同じになる。
- Mastodon アカウントの追加は、OAuth のタブを開いたあと `window.close()` を呼ぶ（`src/popup/add-account-view.ts`）。タブで開いたポップアップも閉じる可能性がある（未確認）。
- Android 用のレイアウト（`html.android`）は再現しない。Android での見た目はエミュレーターで確認する。

ログインと認可、実アカウントでの公開操作は引き続き人間に依頼する。何を依頼し、どこからをエージェントが引き受けるかは [docs/human-only-verification.md](docs/human-only-verification.md) の基準に従う。

### Android エミュレーター

- **エミュレーターを起動したら、`scripts/start-android-emulator.sh` が `Screen:` に続けて表示する URL を、その時点ですぐユーザーに伝える。** ユーザーはこのページで画面を見て操作する。確認が終わってからまとめて伝えるのでは遅い。
  - **URL は応答の本文に書き写す。** コマンドの出力はユーザーには表示されないので、「上記の URL」のように出力を指す書き方では届かない。
- エミュレーターとその中の Firefox には、ユーザーの機密情報は入っていない。**初期設定はエージェントが `adb` で進めてよく、ユーザーに頼まない。** 利用規約への同意（Firefox の初回画面の「Continue」）、既定のブラウザにするかの確認、「USB 経由のリモートデバッグ」の有効化も含む。手順は [docs/development.md](docs/development.md) の「Android での動作確認」。
- エミュレーター内のポップアップは、エージェントが `adb` のタップで操作してよい。
- ログインと認可、実アカウントでの公開操作は人間に依頼する。ユーザーがログインしている間は、画面の取得も操作もしない。

### コンソール出力の取得

ページのコンソールを読むツールはない。`restart_firefox` で `prefs: { "devtools.console.stdout.content": true }` と `env: ["MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1"]` を指定すると、`console.log` が Firefox の stdout に流れ、`get_firefox_output` で読めるようになる。再起動でプロファイルが作り直されるため、拡張機能の再インストールが必要。

### ページの realm には CSP が効く

`evaluate_script` はページの realm で動くため、Mastodon の CSP により `<style>` 要素の注入がブロックされる（`sheet` が生成されない）。スタイルを試す場合は `element.style.setProperty(..., "important")` を使う。コンテンツスクリプトが注入する CSS はページの CSP の対象外。

## ホームインスタンスへの通信はバックグラウンドで行う

コンテンツスクリプトからの `fetch` はホストページの CSP (`connect-src`) の対象になる。Mastodon は自身のオリジンしか許可しないため、他インスタンスへのリクエストは必ず失敗する（`securitypolicyviolation` イベントで実測）。host permission では回避できない。

ホームインスタンスへ出る通信は `src/background/` に置き、他の realm からは `runtime.sendMessage` で依頼する。ポップアップと `oauth-callback.html` は拡張機能ページなので、この制約を受けず直接リクエストできる。

ユニットテストの happy-dom に CSP は無いため、**この誤りはテストでは検出できない。**

## Firefox MV3 の注意点

Chrome/Edge との仕様差異により、以下を必ず `manifest.json` に含めること。

- `browser_specific_settings.gecko.id` — Firefox MV3 では必須
- `background.scripts` — Firefox は `service_worker` を無視するため、フォールバックとして必要
