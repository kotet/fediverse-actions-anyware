# 開発フロー

このプロジェクトでのブラウザ拡張機能の開発・動作確認フロー。

環境要件・ブラウザ操作の制約・Firefox MV3 の注意点については `AGENTS.md` を参照。

## ツールの役割

| ツール | 用途 | 備考 |
|--------|------|------|
| `make build` | 開発用ビルド。TypeScript のコンパイルと `dist/` への出力 | esbuild + 静的ファイルコピー。モック実装を含む |
| `make build-release` | 公開用ビルド。`dist-release/` へ出力し、AMO に提出する zip を `web-ext-artifacts/release/` に作る | モック実装を含まない（ポップアップに `Mock` の選択肢が出ない） |
| `make source-archive` | AMO に提出するソースコードの zip を `web-ext-artifacts/release/` に作る | `git archive` で HEAD のコミット済みファイルだけを固める。追跡中のファイルに未コミットの変更があるか、HEAD に `0.2.0` のようなタグが無いと失敗する |
| `.github/workflows/release.yml` | `0.2.0` のようなタグの push で、公開用ビルドとソースコードの zip を AMO に提出する | 2回目以降の提出のみ。掲載ページの説明文も `amo/metadata.json` で書き換える。必要なリポジトリシークレットはファイル冒頭のコメントを参照 |
| `amo/privacy-policy.txt` | AMO の掲載ページのプライバシーポリシーの原本 | 自動では提出されない。変更したら Developer Hub の「Manage Privacy Policy」に手で貼り付ける |
| `make lint` | マニフェストやコードの静的検証 | `make build` と公開用ビルドを内包し、両方を lint する。公開用ビルドはタグが無くても `--allow-untagged` でバージョン `0.0.0` として作るので、提出には使えない。エラー 0 を目指す |
| `make typecheck` | TypeScript の型チェックのみ | ビルドせず型エラーだけ確認 |
| firefox-devtools MCP | Firefox の操作・拡張機能のインストール | Claude Code から直接操作できる |

## バージョン

バージョンは git のタグだけが持つ。`manifest.json` と `package.json` には `version` を書かず、ビルドが `scripts/extension-version.mjs` で決めて出力先の manifest に書き込む。

- git の作業ツリーでは、HEAD に付いた `0.2.0` 形式のタグを使う。タグが無ければ、開発用ビルドは `0.0.0` になり、公開用ビルドは失敗する（`make lint` が使う `--allow-untagged` 付きの場合だけ `0.0.0` になる）。
- ソースコードの zip では、`VERSION` ファイルを使う。`.gitattributes` の `export-subst` により、`git archive` が中のプレースホルダーをタグ名に置き換えるため、審査者は git の履歴なしに同じバージョンでビルドできる。

## ディレクトリ構成

| パス | 役割 |
|------|------|
| `src/` | TypeScript ソースファイル |
| `dist/` | 開発用ビルドの成果物（gitignore 対象） |
| `dist-release/` | 公開用ビルドの成果物（gitignore 対象） |
| `manifest.json` | 拡張機能マニフェスト（ビルド時に `dist/` へコピー） |
| `src/popup/popup.html`, `src/popup/popup.css`, `src/content/content.css` | 静的ファイル（ビルド時に `dist/` へコピー） |

## 開発サイクル

### 1. コードを編集する

`src/background/`・`src/content/`・`src/popup/` 以下の `.ts` ファイルを編集する。
`manifest.json` や `src/popup/popup.html`・`src/popup/popup.css`・`src/content/content.css` の変更も `make build` で `dist/` に反映される。

### 2. ビルドして lint で検証する

```sh
make lint
```

エラーがなければ次のステップへ進む。警告は内容を確認したうえで対応を判断する。

### 3. Firefox に拡張機能をインストールする

レイアウトシフトを確認する場合は、**インストールする前**に比較用のスクリーンショットを撮っておく。拡張機能を入れたあとでは比較対象を作れない。

```
mcp__firefox-devtools__navigate_page
  url: "https://mastodon.archive.org/@internetarchive/116818894033044875"

mcp__firefox-devtools__screenshot_page
  saveTo: "temp_agent_scripts/before.png"
```

Claude Code から次の MCP ツールを呼び出す。

```
mcp__firefox-devtools__install_extension
  type: "path"
  path: "/workspaces/fediverse-actions-anyware/dist"
```

すでにインストール済みの場合は再インストールになる（リロード操作は不要）。

### 4. 動作確認する

#### 何を実機で確認するか

ユニットテストは happy-dom 上で動くため、次の性質に依存するものは原理的に検証できない。**実機確認の対象はこれに限られる。** DOM の構造とロジックだけで決まることはユニットテストで担保し、実機では見ない。

| 依存する性質 | 検証できない理由 |
|--------------|------------------|
| CSS の解決結果 | カスケードも配色も解決されない |
| レイアウト計算 | 寸法・位置が得られず、レイアウトシフトを判定できない |
| ホストページの実装 | fixture は静的 HTML で、フレームワークが付けるハンドラや仮想化による要素の出入りを含まない |
| DOM の生成タイミング | クライアントサイドレンダリング・SPA 遷移・再描画は実環境依存 |
| 実環境の通信 | fetch・CORS・認証は実環境依存 |

#### コーディングエージェントが観測できる経路

MCP から観測できるのは次の3経路だけ。**確認したいことをこのいずれかで判定できる形に落とせるなら、エージェントだけで完結する。**

| 経路 | 判定できるもの |
|------|----------------|
| `screenshot_page` | ページに描画されるもの（見た目・寸法・位置）。撮影前後の比較でレイアウトシフト |
| `take_snapshot` | DOM に存在するもの（要素の有無・個数・状態） |
| `evaluate_script` | ページの realm から読めるもの（属性値・計算済みスタイル・URL） |

ポップアップ UI も、`popup.html` をタブで開けばこの3経路で観測できる（`AGENTS.md` の「ポップアップはタブで開いて操作する」）。

裏を返すと、**観測がこの経路の外に出るものはエージェントでは確認できない。** ブラウザ chrome が描画するもの（本物のポップアップパネルの枠を含む）、コンソールにしか現れないもの、実インスタンスの資格情報や副作用を伴うもの、人間の知覚で判断するものが該当する。これらは人間が Firefox を操作して確認する。

#### 見た目は必ずスクリーンショットで確かめる

ブラウザで動作を確認したときは、**ボタンの見た目に関わる状態ごとにスクリーンショットを撮り、画像を見て判定する。** 「置き換わった」「押した後の状態になった」と報告する前に、その状態が画面に描かれていることを画像で確かめる。

`evaluate_script` で読める計算済みスタイルや属性だけでは、描かれているとは言えない。値が正しくても、ほかのプロパティやホストページの CSS によって描画が消えることがある（PeerTube では、下線の `::after` の色と太さは正しかったが、ホストのルールで `display: none` になっていて、下線が描かれていなかった）。

- **撮る状態**: 少なくとも、置き換えた直後と、押した後（アクティブになった状態）。失敗の表示などを変えたときはその状態も撮る。
- **撮る範囲**: 下線はボタンの枠の外（下）に描かれるので、`screenshot_by_uid` でボタンそのものを撮ると写らない。アクションバーなど、ボタンを囲む要素を撮るか、`screenshot_page` で撮る。`screenshot_page` は縮小されて細い線が見えにくいので、要素を指定するほうがよい。
- **見るもの**: 下線が見えるか、状態に応じた色・太さになっているか、ホストのボタンの見た目（アイコン・数・配置）が崩れていないか。
- **保存先**: 残す場合は `temp_agent_scripts/` に保存する（`.gitignore` 済み）。
- **報告**: 画像で確かめたことと、値だけで判断したことを分けて書く。

#### 確認の前提を作る

アカウントが1つも登録されていないとボタンは描画されない。**通信を伴わない範囲の確認はモックアカウントで足りる。** モックアカウントがあるのは開発用ビルド（`dist/`）だけで、公開用ビルド（`dist-release/`）では選択肢自体が出ない。

**開発用ビルドは、新規インストール時に認証済みのモックアカウントを1つ登録してアクティブにする。** `install_extension` で入れた直後からボタンが表示されるので、モックアカウント1つで足りる確認なら人間への依頼は要らない。`restart_firefox` でプロファイルを作り直した後の再インストールでも同じ状態から始まる。登録するのは `runtime.onInstalled` の `reason` が `"install"` のときだけで、更新時には登録し直さない。

それ以外の状態が要る場合、アカウントの登録・切替・削除はポップアップ UI から行う。**モックアカウントの追加・削除と、アクティブなアカウントの切替は、エージェントがポップアップをタブで開いて操作する**（`AGENTS.md` の「ポップアップはタブで開いて操作する」）。ストレージを直接書き換えて状態を作らないこと。

**Mastodon アカウントの登録はログインと認可を伴うため、人間に依頼する。** 依頼文の書き方は [human-only-verification.md](human-only-verification.md) の「人間に依頼する手順を書くとき」に従い、インスタンスとアクティブにするアカウントまで指定する。状態さえ作ってもらえば、その後の観測はエージェントで完結する。必要な状態は最初にまとめて依頼する。

レイアウトシフトを見るなら、拡張機能をインストールする前に比較用のスクリーンショットが要る（手順3）。スクリーンショットは `temp_agent_scripts/` に保存する（`.gitignore` 済み）。

#### コンソール出力を読む場合

ページのコンソールを直接読むツールはない。`restart_firefox` で stdout に流す回避策が必要（`AGENTS.md` 参照）。再起動でプロファイルが作り直されるため、拡張機能の再インストールが必要になり、登録済みのアカウントや OAuth で得たトークンなどプロファイルに保存された状態も失われる（登録し直しは人間への再依頼になる）。**コンソールを読む確認と OAuth を要する確認の両方が必要なら、コンソール側を先に済ませること。**

#### 想定される失敗と切り分け

| 症状 | 考えられる原因 | 確認・対処 |
|------|----------------|------------|
| ボタンが1つも出ない | サーバーが返す HTML はアプリシェルのみで、投稿は API 取得後にクライアントが描画する。`content.ts` はこれをデバウンス付き `MutationObserver` で待つため、監視が動いていないと0件のままになる | コンソールで `[content] Extracted 0 post(s).` が出たまま更新されないか確認する。`[content] Extracted 1 post(s).` に変われば監視は動いている |
| `This site does not support the replace-underline mode.` が出る | ページアダプターが `ActionButtonReplacer` を実装していない | 使用中のアダプターを確認する。`MockPageAdapter` は意図的に非対応 |
| `No active home account.` が出る | アクティブアカウントが未選択 | ポップアップをタブで開き、一覧でラジオボタンを選択する |
| ボタンは出るがアクションが失敗する | ホームインスタンスへの通信はバックグラウンドが行う。コンテンツスクリプトから直接 `fetch` すると、ホストページの CSP（`connect-src`）で必ず失敗する（`AGENTS.md` の「ホームインスタンスへの通信はバックグラウンドで行う」） | 失敗しているのが依頼（`runtime.sendMessage`）か通信かを分ける。バックグラウンドまで届いていれば `ActionError` が返り、届かなければ送信側で例外になる |
| タイムラインで一部の投稿にしかボタンが出ない | Mastodon は画面外の投稿をアンマウントする（仮想化）ため、アクションバー自体が存在しない | 想定どおりの挙動。スクロールしてマウントされた投稿には `MutationObserver` が追従する |
| 返信を押すと新しいタブが開く | 拡張内にコンポーザを持たないため、ホームインスタンス上の該当投稿を開く方式 | 想定どおりの挙動。投稿を解決できなければタブは開かず `ActionError` が返る |
| ページの表示が崩れる | 元ボタンを削除してしまっている | `replaceActionButton` が元ボタンを `display: none` で隠すだけになっているか確認する。削除すると React の再描画が失敗する |

### 5. 繰り返す

コードを修正したら手順 2 に戻る。Firefox を再起動する必要はなく、手順 3 の再インストールだけで変更が反映される。

## Android での動作確認

開発コンテナに Android エミュレーターと Firefox for Android が入っている。ホストで KVM が使えることが前提。

1. `scripts/start-android-emulator.sh` でエミュレーターを起動する。終わると、画面を見て操作するためのページの URL が `Screen:` に続けて表示される。**エージェントが起動した場合は、この URL をすぐ応答の本文に書き写してユーザーに伝える。** コマンドの出力はユーザーに表示されないため、「上記の URL」では伝わらない。起動済みのときに実行し直すと、同じ URL がもう一度表示される。
2. Firefox を初期設定する。スクリプトが Firefox を入れ直した直後は、設定が初期状態に戻っている。エミュレーターに機密情報は入っていないので、エージェントが `adb` で進めてよい。
   1. 初回画面（「Welcome to Firefox」）の「Continue」を押す。既定のブラウザにするかの確認は「CANCEL」、続く画面は「Not now」で閉じる。
   2. メニュー（⋮）→「Settings」を開き、下のほうの「Remote debugging via USB」を有効にする。これが無効だと、次の手順が `Timeout while waiting for the Android Firefox Debugger Socket` で失敗する。

   画面は `adb -s emulator-5554 exec-out screencap -p > <ファイル>` で取得し、項目の座標は `adb -s emulator-5554 shell uiautomator dump` の `bounds` で調べる。
3. 拡張機能を一時的にインストールする。

   ```sh
   make build
   npx web-ext run -t firefox-android --source-dir dist --adb-device emulator-5554 --firefox-apk org.mozilla.firefox
   ```

表示ページ（`scripts/view-android-emulator.mjs`）では、クリックがタップ、ドラッグがスワイプになる。文字は Android の画面上のキーボードで入力する。ログイン画面も含めて画面がそのまま見えるので、URL は共有しない。開けないときは、VS Code の「ポート」で `8787` を転送する。

終了するときは `adb -s emulator-5554 emu kill` を実行する。表示ページも少し後に自動で終了する。

## Firefox MV3 向けの注意点

- `browser_specific_settings.gecko.data_collection_permissions` は新規の拡張機能では必須で、無いと AMO への提出がブロックされる。外部へ送るデータを変えたときは、申告の値も見直すこと。
- `gecko.strict_min_version` は `140.0`。組み込みの同意画面が 140 以降でしか使えないため。
- `gecko_android.strict_min_version` は `142.0`。Android 版で組み込みの同意画面が使えるのが 142 以降のため。このキーがあると AMO は Android 向けにも掲載する。

詳細は [Firefox MV3 ドキュメント](https://mzl.la/4r6SF1L) を参照。
