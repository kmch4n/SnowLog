---
title: テストの実態と実行方法
updated: 2026-12-09
status: active
---

# テストの実態と実行方法

## 実行方法と、どこで走るか

```bash
npm test            # node --test "scripts/tests/*.test.cjs"
npm run test:web    # Web をビルドし、headless Chrome で全ルートを描画して確かめる
```

`scripts/tests/` に `node:test` ベースのテストが 55 ファイル・419 ケースある（2026-12-24 時点）。Swift の `SnowLogMediaCore` には別に XCTest が 26 ケースあり、EAS の `ios-test` プロファイルで走る（下の節）。
`scripts/tests/helpers/` はテストではなく共有ハーネス（後述）。ファイル一覧はここに書かない（書くと腐る）。

- `npm test` は 2026-10-26 に追加した。それまで `test` script が無く、テストの存在に気づきにくかった。
  直接叩く場合は glob をクォートで囲むこと。**`node --test scripts/tests/` のようなディレクトリ指定は
  Node 25 / Windows で `MODULE_NOT_FOUND` になり動かない**（2026-07-15 に確認）。
- **CI**（`.github/workflows/ci.yml`、2026-10-26 追加。Issue #82）が push / PR ごとに
  lint・`tsc --noEmit`・`npm test`・`npm run test:web` を回す。EAS ビルドと iOS 実機確認は CI では代替できない。
- `npm run test:web`（`scripts/webSmoke.cjs`）は `dist/` に Web を書き出し、各ルートの本文に固有の
  ロケールキーの文言が出るかを見る。#84 はバンドルは通って実行時に落ちたので、ビルドだけでは捕まらない。
  Chrome が要る（`CHROME_PATH` で指定可）。デスクトップのセッションでは Chrome が終了時に D-Bus 経由で
  キーリングを ~25 秒待つので、スクリプトは `--password-store=basic` と `DBUS_SESSION_BUS_ADDRESS=/dev/null` を渡している。

## 過去の失敗: main で落ち続けたテスト（2026-07-16 解消）

かつて `homeSwipeDelete.test.cjs` の「iOS-style icon and compact system red surface」ケースが
main で 1 件落ち続けていた。原因は**テストの陳腐化**（動作の退行ではない）。
`b908ad3` がスワイプ削除とテストを同時に追加した当時、`VideoCardCompact.tsx` は `expo-symbols` を直接 import しており、
テストはその正確なスナップショットだった。翌日 `d8cb778` がアイコンを `@/components/ui/Icon` ラッパー経由に refactor した際、
`scripts/tests/` を 1 行も更新しなかったための取り残し。

これを 2026-07-16 に解消した（コミット `aa9134c`）。ただし**期待値を Icon ラッパーに追随させるだけでは同じ罠を張り直す**
（`import { Icon } from "./ui/Icon"` を期待させても `@/` エイリアスに変えた瞬間また落ちる）。
そのためテストは「有効な契約」だけに絞り、**「窓口を迂回していないか」の検査は lint に移した**（次節）。

教訓: テストが落ちたら、まず自分の変更が原因か、それとも既存の取り残しかを、ベースラインを取って切り分けること。

## テストの性質は 2 種類ある — 一括りにしないこと

方式が異なる。**「SnowLog のテストはソース文字列を見ているだけ」は誤り**（2026-07-15 に実地確認）。
振る舞い検証が 14 本・ソース読み取りが 3 本で、いまや前者が多数派。

| 方式 | ファイル | 性質 |
| --- | --- | --- |
| **振る舞いを検証**（代表例） | `versionUtils` / `bulkImportProgressUtils` / `videoListEquality` / `parseTechniques` / `calendarUtils` / `dateUtils` / `geoUtils` / `photosErrors` / `assetId` / `duplicateDetectionService` / `tagRepository` / `appPreferenceRepository` | `tsc` で対象 `.ts` を temp dir にコンパイル → `require` → 実際に関数を呼んで `assert`。信頼できる。末尾 2 本は実 SQLite を使う（後述） |
| **ソース読み取り**（3 本） | `homeSwipeDelete` / `videoDetailKeyboardAccessory` / `webShimParity` | `readFileSync` してソース文字列を見る。前 2 本は実装の書き方を固定するスナップショット。`webShimParity` だけ性質が違う（後述） |

正規表現方式の 2 本だけが次の弱点を持つ。

- 振る舞いが正しくても、書き方を変えた（抽象化した・変数名を変えた）だけで落ちる
- 逆に、書き方さえ合っていれば実際に壊れていても通る

リファクタでこの 2 本が落ちたら、まず**テストが実装の変更に追随していないだけではないか**を疑う。
実際 `homeSwipeDelete` の失敗はこれ（上記）。一方、振る舞い検証の 3 本が落ちたら**本物の退行を疑ってよい**。

### `webShimParity` は同じ弱点を持たない（2026-08-30 追加）

ソースを読む点は同じだが、**特定の書き方を固定していない**。native と `.web` の 2 ファイルから
export 名を取り出して突き合わせるだけなので、両方で同じリネームをすれば緑のまま通る。
上の 2 本のような「抽象化しただけで落ちる」性質は無い。

代わりに固有の弱点がある。**パーサが壊れると検査が素通りする。** `export { … } from` を読む分岐を落としても、
`mediaService` は native と shim の両方が同じ re-export 行を使っているため両側から同時に名前が消え、
差分が空になってパリティ検査は緑のままになる（変異で実測）。そのためファイル内に
**パーサ自身を検査するケースと、ペアが 0 件でないことを確かめるケースを置いてある。この 2 つを冗長として消さないこと。**

### `i18nKeys` も同じ種類の弱点を持つ（2026-10-26 追加）

`ja.ts` のキーと `src/` の参照を AST で突き合わせ、「使われているキーが存在する」「存在するキーが使われている」の
両方向を見る（#83）。後者は **prefix が空文字になった瞬間に全キーを生かして素通りする**。
`DiaryOptionChips` の `` t(`${labelPrefix}.${v}`) `` がまさにそれで、`labelPrefix="…"` の JSX 属性値から解決している。
空 prefix の禁止、検出 prefix の一覧固定、未知の非リテラル `t()` 引数での失敗はこの罠への対策なので、
冗長として消さないこと。新しい動的キーを足して落ちたら、prefix 一覧か `KNOWN_INDIRECT_ARGUMENTS` を更新する。

## assert を書いたら変異させて確かめる（緑は何も証明しない）

このリポジトリで繰り返し起きた失敗なので明文化する。**通っている assert が、実装を壊しても通り続けることがある。**
実例:

- 旧 `homeSwipeDelete` の `/IOS_DESTRUCTIVE_RED/` は **const 宣言行にマッチ**していた。
  色を `#00FF00` に変えても通る。「破壊的操作は赤」を守っているつもりで何も守っていなかった
- 同 `/fontWeight: "600"/` は**3 箇所にマッチ**。対象の指定を消しても他がヒットして通る
- `geoUtils` で「最寄り 5 件」を「≤maxResults / 昇順 / threshold 内」で検証しても、
  **sort と slice を入れ替えた実装が 3 つとも通過**する（本来 11.7km の最寄りを落として 16.7km を先頭に返すのに）

対策は 1 つだけ: **assert を足したら、それが守るはずの実装を実際に壊して、落ちることを目で見る。**
落ちなければその assert は無効。「手法の限界」と書きたくなったら、まず assert の選び方を疑うこと
（上記 geoUtils の件は限界ではなく、`deepEqual(top5, all.slice(0,5))` 1 行で殺せた）。

変異させるときの注意:
- **`sed` / `perl` の空振り（no-op）に注意。** 適用されたと思い込んで「捕捉できなかった」と誤結論した事故が 2 回ある。
  `git diff` で適用を確認してから結果を読む
- **極端な変異は偽の安心を与える。** 地球半径を 637 にすれば緩い assert でも落ちるが、
  現実的な `6371 → 6378`（赤道半径との取り違え）は「400km 前後」のような緩い範囲を**すり抜ける**。
  ありそうな実バグで変異させる
- **通るのが正しい変異もある。** `geoUtils` の null 座標ガードは実データに該当が無く到達不能なので、
  削除しても通る。これは assert の欠陥ではない

### 実例: フィクスチャが甘くて assert が無効だった（2026-08-30）

`duplicateDetectionService` にテストを足したとき、「ファイル名のコピー標識が正規化される」テストが
**`stripTrailingCopyMarkers` を丸ごと削除しても緑のまま**通った。原因は assert ではなくフィクスチャ。
3 本の動画に同じ `capturedAt` と同じ `duration` を与えていたため、
`durationDiff 0`（+2）と `capturedAtDiff 0`（+3）だけで `score >= 5` のショートカットに乗り、
**ファイル名が何であれグループが成立**していた。撮影時刻と長さをばらして、
ファイル名バケット経由でしか一致しない状況にして初めて assert が効くようになった。

教訓: 「その assert が守るはずの入力経路以外で、テストが通ってしまわないか」を確認する。
変異させて緑だったとき、疑うべきは assert だけでなくフィクスチャの方でもある。

### 変異が効かない箇所は「到達不能なコード」を意味することがある

同じモジュールで、次の 2 箇所はどう変異させてもテストが落ちない。**assert の欠陥ではなく、コードが到達不能**である。

- `buildGroups` の `groupIds.length < 2` — 直前の `!adjacency.has(video.id)` と冗長。
  adjacency にある動画は必ず隣接を 1 つ以上持つので、連結成分は常に 2 件以上になる。
  **片方だけ消しても挙動が変わらない**ので、片方を消して「テストが無い」と結論しないこと。
- `sharedReasons.slice(0, 4)` — 理由は 4 分類（長さ / 撮影時刻 / ファイル名 / スキー場）で
  ペアあたり各 1 件まで、かつ `intersectReasons` は縮めるだけなので 5 件目が構造的に発生しない。

どちらも「落ちようがない assert」になるため、テストを書いていない。

## アーキテクチャ上の単一窓口は lint で守る（テストではない）

`expo-symbols` は `src/components/ui/Icon.tsx`、`expo-haptics` は `src/services/hapticsService.ts` からのみ
import してよい、という規約がある（`.claude/CLAUDE.md` に明文化）。これを機械的に守るのは**テストではなく `eslint.config.js` の
`no-restricted-imports`**（2026-07-16 追加、コミット `95711da`）。

なぜ lint か:
- `npm run lint` は PR 前必須の既存ゲート。`node --test` は npm script すら無く気づかれにくい（上記）。窓口ガードは気づかれる方に置く。
- 正規表現でソースを grep する方式は引用符やクォート種別・`import type` を取りこぼす。lint は AST を見るので漏れない。
- エディタに即座に赤線が出る。

実装メモ: flat config で同じ `no-restricted-imports` キーのブロックを重ねると**マージではなく上書き**になる。
そのため base で両パッケージを禁止し、窓口ファイルごとに override（自分が担当するパッケージだけ許可）を置いている。
`import type` も意図的に禁止（型も Icon.tsx 経由に集約済み。`src/constants/icons.ts` 参照）。

新しく「このモジュール経由でのみ使う」窓口を作ったら、テストを書くのではなくここに 1 エントリ足すのが正着。

## 純粋関数のテスト基盤は既にある（新しいランナーを入れないこと）

Issue [#38](https://github.com/kmch4n/SnowLog/issues/38)（closed）は「テスト基盤が無いので Vitest / Jest を導入する」と提案していたが、
**`versionUtils.test.cjs` が確立した「tsc でコンパイルして require する」パターンがそのまま使える**。
新しいランナーの導入も、Expo / RN との設定調整も要らない。

2026-07-16 に #38 が挙げる 4 関数すべてにテストを追加して完了済み
（`parseTechniques` / `calendarUtils` / `dateUtils` / `geoUtils`）。Vitest / Jest は導入していない。
**再提案しないこと。**

### コンパイル可否は「import の形」で決まる（重要）

このパターンが素で通るかは、対象ファイルの import 形態で 4 段階に分かれる。**実測済み。**

| import 形態 | 例 | 素の `tsc <file>` | require 先 |
| --- | --- | --- | --- |
| import なし | `parseTechniques.ts` | 通る | `out/parseTechniques.js`（平坦） |
| **相対**の型 import | `dateUtils.ts`（`../types/dashboard`） | 通る | `out/utils/dateUtils.js`（**ネスト**） |
| **エイリアス**の型 import | `calendarUtils.ts`（`@/types`） | **TS2307 で失敗** | 一時 tsconfig が必要 |
| エイリアスの**値** import | `geoUtils.ts`（`@/constants/skiResorts.json`） | **失敗** | tsconfig + ランタイムフックが必要 |

- **エイリアスの import が型だけなら `ts.transpileModule` で 1 ファイルだけ変換してもよい**（2026-12-10、
  `searchRouteParams.test.cjs`）。型チェックをしないので `import type` は消え、一時 tsconfig が要らない。
  型の正しさは CI の `tsc --noEmit` が見る。値の import が残るモジュールには使えない。
- 型 import でも**エイリアスなら素の tsc は解決できない**（`paths` が無いため）。`import type` だから安全、ではない。
- 相対 import があると rootDir が `src/` に繰り上がり、emit が `out/utils/*.js` に**ネスト**する。
  require パスを間違えやすい（既存の `videoListEquality.test.cjs` も `outDir/utils/...` を見ている）。
- 一時 tsconfig を書く場合、**実 `tsconfig.json` を `extends` してはいけない**。
  `expo/tsconfig.base` 由来の `moduleResolution: "bundler"` が `module: "commonjs"` と衝突し TS5095 で落ちる。
  `baseUrl` + `@/*` paths だけを書いた**自己完結**の tsconfig にする。パスは**絶対**にすること
  （相対は tsconfig の置き場所基準で解決され、repo を指さない）。実例は `calendarUtils.test.cjs`。

### 日付系は TZ を固定する

この開発機のローカルは Asia/Tokyo。**TZ を固定しないと現地では緑になり、UTC 環境で初めて割れる**——最悪の見落とし方。
`calendarUtils.test.cjs` / `dateUtils.test.cjs` は先頭（最初の `Date` 生成より前）で
`process.env.TZ = "Asia/Tokyo"` を設定している。Node は同一プロセス内の再代入を以後の `Date` に反映する（実測）。
新しく日付系テストを足すときは、必ず `TZ=UTC node --test ...` でも緑になることを確認すること。

`Intl` を使う関数（`formatDate` / `formatDateShort` / `formatDateTime`）は、TZ を固定しても
**ICU のバージョンで書式が揺れる**。厳密なグリフ比較はせず、ロケール分岐と値の存在だけを見る。

### エイリアス経由の**値** import を含むモジュールのテスト方法

`geoUtils.ts` の `import ... from "@/constants/skiResorts.json"` のような**値**の `@/` import は、
型 import より一段難しい。**tsc は emit 時に specifier を書き換えない**ので、一時 tsconfig で型解決しても
出力に `require("@/constants/skiResorts.json")` が残り、Node が実行時に解決できない。

**解決策: `outDir` を `<tmpRoot>/node_modules/@` にするだけ。**（`geoUtils.test.cjs` が実例）

tsc は JSON を outDir 側へ構造ごとコピーするので、emit 後は
`<tmpRoot>/node_modules/@/utils/geoUtils.js` と `<tmpRoot>/node_modules/@/constants/skiResorts.json` が並ぶ。
Node は親方向へ探索するとき basename が `node_modules` のディレクトリを候補にするため、
`require("@/constants/skiResorts.json")` が**素の解決で通る**。`resolveJsonModule: true` も要る。

つまり型 import 版（`calendarUtils.test.cjs`）との差分は実質 **2 行**。
**`Module._resolveFilename` などのフックを書く必要はない**（一度そう設計したが不要と判明）。
今後 `src/utils/` に `@/` 値 import を持つモジュールが増えても、このレシピがそのまま効く。

## リポジトリは実 SQLite で検証する（2026-07-25 追加）

`src/database/repositories/*.ts` は上のパターンでは**触れない**。`db` を `src/database/index.ts` から
import しており、そこがモジュール読み込み時に `expo-sqlite` を開くためである。
結果として join・並び順・往復回数といった「クエリそのもの」が長らく無検証で、
実際に `getTagsForVideos` のバグが 1 件出荷された（`6aecfbe`。join 行をそのまま展開して
`Tag` に `videoId` が混入し、単件版と構造が食い違っていた）。

`scripts/tests/helpers/repositoryHarness.cjs` がこれを埋める。手順は 4 つ。

1. 対象リポジトリを `tsc --rootDir src` でコンパイルする
2. emit 内の bare `require()` を絶対パスへ書き換える
3. `drizzle/*.sql` を全部 `node:sqlite` のインメモリ DB へ再生する
4. emit された `database/index.js` だけを差し替える。既定は `drizzle-orm/sqlite-proxy` 版、
   `{ driver: "expo-sqlite" }` を渡すと出荷ドライバ `drizzle-orm/expo-sqlite` 版（後述）

`index.js` より上はすべて出荷コードそのもの。スキーマも手書きコピーではなく出荷マイグレーションなので腐らない。
proxy のコールバックが全クエリを記録するので、**往復回数を assert できる**のがこの方式の要。
`tagRepository.test.cjs` の「バッチは 1 クエリ / 単件版は動画 3 件で 5 クエリ」がそれ。

### マイグレーションの途中で止められる（2026-09-13 追加）

`createRepositoryHarness(entryPoints, { stopAfterMigrations: n })` で最初の n 本だけ適用し、
`harness.applyRemainingMigrations()` で残りを流せる。**移行前のスキーマに行を作ってから移行を走らせる**
ためのもの。全マイグレーション適用後に行を作ると、移行コードは「その行が書かれた当時は存在しなかった列」を
見た状態から始まってしまい、検証したいものと別のものを検証することになる（実例: `videoStorageMigration.test.cjs`）。

オプションを省いたときの挙動は変えていないので、既存のリポジトリテストには影響しない。

### トランザクションの検証は `driver: "expo-sqlite"` で行う（2026-10-26 改訂・実測）

**旧版はここに「sqlite-proxy でもトランザクションは本物」と書いていたが、出荷ドライバについては誤り**だった。

- `drizzle-orm/sqlite-proxy` の `transaction()` はコールバックを **await する**。
  そのため `async (tx) => { await tx... }` でも原子的に動き、テストは緑になる。
- アプリが使う `drizzle-orm/expo-sqlite` は**同期**である（`node_modules/drizzle-orm/expo-sqlite/session.js` の
  `transaction()`）。`begin` を流し、コールバックを呼び、戻った瞬間に `commit` を流す。
  async コールバックは最初の `await` で Promise を返して戻るので、**COMMIT が先に走り、残りの文は
  autocommit で実行される**。途中で投げても何も巻き戻らない（reject は try/catch にも捕まらない）。

この食い違いのせいで、`applyStorageBackfill`（起動のたびに走る）と `commitImportedVideoWithTags` /
`commitConvertedVideo` が async コールバックのまま出荷され、`videoStorageMigration.test.cjs` の
「失敗したら何も書かない」ケースは proxy 上で緑のままだった。3 つとも同期コールバックに直した。

対策は 3 つある。

1. **原子性を主張するテストは `createRepositoryHarness(entryPoints, { driver: "expo-sqlite" })` で書く。**
   `node:sqlite` の `DatabaseSync` を包んだ偽の expo-sqlite クライアント（`prepareSync` →
   `executeSync` / `executeForRawResultSync`）の上で、出荷ドライバそのものを動かす。
   既定（省略時）は従来どおり sqlite-proxy なので、往復回数を数える既存テストには影響しない。
   `repositoryHarnessDriver.test.cjs` が、このモードで async コールバックが実際に原子的で**ない**ことを
   カナリアとして確かめている。drizzle の更新でこれが落ちたら、ここと下のガードを見直すこと。
2. **障害は後ろの文に注入する。** `BEFORE UPDATE` / `BEFORE DELETE ... RAISE(ABORT)` トリガで、
   それより前の書き込みが成功した後に落とす（`videoStorageMigration.test.cjs` / `videoTransferJobRepository.test.cjs`）。
   最初の文で落とすと、async 版でも何も書かれないので壊れた実装が通る。
   なお unique index 衝突での注入は使えない——プランナが SQL を発行する前に衝突を解消してしまい、
   プランナが動いたことしか証明しない。
3. **`syncTransactions.test.cjs` が `src/` の `.transaction(` をすべて走査し、コールバックが
   インラインの非 async・ブロック本体の関数であることを要求する。** tsc は async コールバックを型エラーにしない
   （戻り値はジェネリック）ので、テストで止めるしかない。式本体のアロー（`(tx) => tx.insert(...)`）と
   名前渡し（`db.transaction(work)`）も同じ理由で落とす。

書き方: コールバック内の各文は `.run()` / `.all()` / `.get()` で実行する（`setTagsForVideo` が手本）。
**`.run()` を書き忘れた文はビルダーのまま捨てられ、一度も実行されない。** 型エラーにも lint にもならず、
上のガードでも検出できない。変異で確かめたところ、マーカー挿入の `.run()` を落とすと
`videoStorageMigration.test.cjs` の正常系が落ちる——正常系の assert が書き込み結果まで見ていることが必要である。

### 踏んだ落とし穴（3 つとも実測）

- **emit を repo 内に置いてはいけない。** 素直にやると bare の `require("drizzle-orm")` を
  解決させるため `node_modules/` 配下へ emit したくなるが、**このチェックアウトは OneDrive 同期配下にあり
  `fs.rmSync` が例外を投げずに失敗する**（戻り値も正常、ディレクトリは残る）。毎回 emit が漏れ続ける。
  `os.tmpdir()` へ出し、specifier 側を書き換えるのが正解。`git stash` が同じ理由で壊れたこともある。
- **`--rootDir src` は必須。** 省くと tsc が entry point の import から共通ルートを推測するため、
  `src/types` に届く `tagRepository` は `<out>/database/` へ、届かない `appPreferenceRepository` は
  `<out>/` 直下へ emit される。同じレシピで置き場所が変わる。
- **`statement.setReturnArrays(true)` が要る。** sqlite-proxy は行を**位置配列**で受け取る。
  `Object.values()` で代用すると同名カラムが黙って潰れる。join では容易に起きる。

### サービスを実 SQLite のリポジトリと組み合わせる（2026-12-10、`importService.test.cjs`）

`importService.ts` は harness に入れられない。依存するファイル系サービスが `@/` エイリアスと Expo のネイティブ
モジュールを持ち込み、tsc が TS2307 で落ちるため。やり方:

1. harness で使うリポジトリと純粋な util（`videoRepository`・`tagRepository`・`dateUtils` など）をコンパイルする
2. `importService.ts` だけを `ts.transpileModule` で `<harness.outDir>/services/` に置く。相対 import の
   リポジトリと util は本物の emit に解決される（`harness.outDir` はこのために公開した）
3. 残り（`expo-crypto`・`../i18n`・ファイル系サービス）は `Module._load` で記録つきの偽物に差し替える

これで「失敗したら行・タグ・管理コピー・サムネイルが残らない」を実際の行で確かめられる。タグの書き込み失敗は、
存在しないタグ ID の外部キー違反で起こせる（動画の行が入った後に落ちるので、行の後始末まで試せる）。
12 通りの変異（後始末の削除、保存方式の固定、保護の解放忘れ、フォールバックの削除など）をすべて捕まえた。

### 日記の upsert は列の一覧を実行時に読む（2026-12-10）

`upsertDiaryEntry` は ON CONFLICT で更新する列を手で並べている。列を足して一覧を伸ばし忘れると、初回は保存され
編集は黙って捨てられる。`diaryEntryRepository.test.cjs` は `PRAGMA table_info` から列を読んで値を作るので、
その時点で落ちる。なお **drizzle は `undefined` の値を set から外す**ので、省いた項目は前の値のまま残る。
アプリは `DiaryEditModal` が毎回全項目を渡し、消すときは `null` を送っている。

### 原子性が未検証のトランザクション

`setTagsForVideo`（`tagRepository`）と `reorderTechniqueOptions`（`techniqueOptionRepository`）は
途中で失敗したときの巻き戻しを `repositoryRollback.test.cjs`（2026-12-25）が確かめる。
複数行を書く処理を足すときも、上の `driver: "expo-sqlite"` とトリガ注入で書くこと。sqlite-proxy の上で書くと、
async に退行しても緑のままになる。

## 検証の主役は CI とシミュレーター（2026-12-25 に「手動が主」から変更）

変更の種類ごとに必要な証拠は `docs/spec/verification-and-release.md` の「Evidence required by change type」、
どの操作に証拠があるかは `docs/spec/verification-matrix.md` を見る。マージに実機での通し確認は要らない。
実機でしか確かめられないこと（iCloud、回線、復元など）に触ったら、「未確認のリスク」として PR に名指しで書く。
「実機で確認してください」とだけ書いて済ませない。
`*.web.tsx` に触ったら Web のスモークも確認する。

## Mac なしでネイティブを確かめる: EAS の 2 つのプロファイル（2026-11-09 追加）

どちらも署名の資格情報も実機の登録も要らない。EAS は **コミット済みのツリー**をビルドするので、
先にコミットするか、一時的な変更なら `EAS_NO_VCS=1` を付けて作業ツリーを送る。無料プランは iOS ビルドが
月 15 回まで（1 回 45 分まで）なので、むやみに回さない。

| プロファイル | 何を証明するか | 実行 |
| --- | --- | --- |
| `simulator` | 全ネイティブモジュール込みでアプリがコンパイルできる（依存更新・ネイティブ追加の確認） | `npx eas-cli build -p ios --profile simulator --non-interactive --wait` |
| `ios-test` | `modules/snowlog-media` の `SnowLogMediaCore` の XCTest がシミュレータで通る（#86 §10.1 の I1） | `npx eas-cli build -p ios --profile ios-test --non-interactive --wait` |

**既知の不安定**: `simulator` ビルドが `Script 'Copy generated compatibility header' failed └─Pods/RNScreens` で落ちることがある
（2026-11-16、build `2c9f1f37`）。Xcode ログにスクリプト自身の出力は残らず、同じネイティブ構成の再実行（`c5bc1982`）は通った。
並列ビルドでヘッダーの生成より先にコピーが走る順序の問題と見ている。この失敗だけなら一度再実行し、2 回続いたら調べる。

`ios-test` の仕組みは `.eas/build/ios-test.yml` にある。要点は次のとおり。

- Expo の autolinking は、`includeTests` を付けない限り test spec を `pod install` に渡さない。付けると
  全 Expo pod の test spec が有効になって壊れる。そこで `use_expo_modules!` より前に
  `pod "SnowLogMediaCore", ..., testspecs: ["Tests"]` を差し込む（先に宣言済みの pod は autolinking が触らない）。
- scheme は CocoaPods が作る `SnowLogMediaCore-Unit-Tests`。シミュレータは `eas/start_ios_simulator` が起動したもの
  （2026-11-09 時点で iPhone 17）。
- テストが落ちると「Run XCTest」ステップが落ち、ビルドが ERRORED になる。わざと落とす対照ビルドで確認済み
  （build `3d72602f`: `Executed 1 test, with 1 failure` → `** TEST FAILED **`）。
- 結果の `.xcresult` は zip にして build artifact に上がる。ログは `eas build:view <id> --json` の `logFiles`。
  brotli 圧縮なので `curl --compressed` で取る。
- テスト対象を `SnowLogMediaCore` に置くのは、ExpoModulesCore と React に依存しない pod なら、アプリをホストにせずに
  テストできるから。PhotoKit を扱うロジックと偽の PhotoKit アダプター（#86 Task C）はこちらに置く。

`ios-test` が示せるのは、偽のアダプターが通る経路でアプリが何を要求するかまで。実際の通信量は示せない
（#86 §10.1 の I2・I3 と、実機での計測が別に要る）。

## iOS シミュレータで画面を確かめる: GitHub Actions + Maestro（2026-11-16 追加）

実機も Mac も使わずに、**本物の iOS アプリの画面**を確かめる手段。`.github/workflows/ios-simulator.yml` が
GitHub の `macos-26` ランナー（Xcode 26.2。EAS と同じ）でシミュレータ向けにビルドし、日本語・Asia/Tokyo の
iPhone シミュレータに入れて `.maestro/*.yaml` を流す。公開リポジトリなので無料で、EAS のビルド回数も使わない。

- いつ走るか（2026-12-09 から、#96 Phase C）:
  - アプリに関わるパス（`src/`・`modules/`・`.maestro/` など。一覧はワークフローの `paths`）を変えた main への push と PR で、
    **smoke**（`01_tabs`・`02_import`）が自動で走る。ドキュメントやテストだけの変更では走らない。
  - 手動実行（dispatch）は既定で **full**（全フロー）。フロー名を指定して一部だけ流すこともできる。
  - smoke に入れるフローはヘッダーに `tags: [smoke]`。02 で取り込んだ動画を使うフローは `tags: [needs-import]` を付け、
    名前で指定されたら 02 が自動で前に足される（`scripts/maestroSuite.cjs`）。
- 実行と結果の取得は **`scripts/ios-sim.sh`** を使う。dispatch → run ID の特定 → 完了待ち → 証拠のダウンロード →
  `report.md` の表示までやり、run が失敗なら終了コードが 0 以外になる。
  - `scripts/ios-sim.sh --ref <branch> [--suite smoke|full] [--flows "05_techniques"]`（ブランチは push 済みであること）
  - 自動で走った run は `scripts/ios-sim.sh --run <id>`
- 時間の実測: full（run 48280188246）は全体で約 55 分、smoke（PR #100 の run 48324860272）は約 35 分。full の内訳はビルド 11 分、シミュレータ起動 9 分
  （起動を 2 回するため）、Maestro ドライバーの準備 6 分、6 フローで 24 分（1 フロー 3〜5 分）。
- 結果は `ios-simulator` アーティファクトに入る。成功でも失敗でも上がる:
  - `report.json`・`report.md`: フローごとの passed/failed/timeout/not-run・秒数・足りないスクリーンショット、
    コミット・イベント・suite・macOS・Xcode・端末・ランタイム。`report.md` は run のサマリーにも出る
  - `screens/*.png`（各ステップのスクリーンショット）、`hierarchy_*.json`（各フローが終わった時点の画面を Maestro が
    どう見ているか）、`junit/*.xml`、`app.log`、`photos_assets.txt`、`xcodebuild.log`
  - **変更を入れたら、ここで画面を見てから報告する。** 緑でも見た目が崩れていることはある。
- 失敗の判定: Maestro が失敗した、1 フローが 15 分を超えた、成功したのに `takeScreenshot` の PNG が欠けている、
  ビルドが失敗した、結果の無いフローがある。どれか一つで run は赤になる。**自動リトライはしない**
  （たまに落ちるものは下の「落とし穴」に記録する）。
- **ccache は効かなかったので入れていない**（2026-12-09、run 48324860272）。`USE_CCACHE=1` で pod install し、
  Expo SDK 55 のテンプレートの Podfile もそれを読むのに、ビルド後の ccache は 0 件だった（libwebp などの C は
  コンパイルされていた）。SDK 55 は React Native 本体をビルド済みのもの（`RCT_USE_PREBUILT_RNCORE=1`）で使うので、
  毎回のビルドは主に Swift と Expo の pod と JS バンドル。効果が小さい割に原因を追う run が高いので見送った。
- フロー（ファイル名の順に流れ、03 以降は 02 で取り込んだ動画を使う）:
  - `01_tabs`: 新規インストールで全タブ
  - `02_import`: 写真ピッカーで動画を選び、GPS からのスキー場候補を確かめて保存し、ホーム・統計・カレンダーに出る
    ことまで。プレビューの先頭のコマ（#97）は「変更」ボタンの中にあって Maestro から見えないので、`12_selected.png` を目で見る
  - `03_detail_and_search`: 詳細でタイトルとメモを入力してすぐ戻り、開き直して残っていること。検索で `a_x`（出ない）・
    `a_r`・`100%`（出る）
  - `04_resort_input`: 詳細のスキー場欄に正確な名前を入力して欄を離れると保存され、全部消すと消えること
  - `05_techniques`: 既定の滑走種別を削除し、キーボードを出したまま「追加」をタップして新しい種別が末尾に入り、
    アプリを再起動しても削除が残ること。追加欄がキーボードに隠れているとタップがキーに当たるので、#99 の再発をここで捕まえる
  - `06_tags`: キーボードを出したまま「追加」をタップしてカスタムタグが入り、再起動しても残ること
  - `07_bulk_import`（needs-import）: 3 本まとめて選び、02 で取り込んだ白馬はスキップ、蔵王は GPS 確認で
    山形蔵王温泉スキー場が出て、位置情報なしは「GPS情報なし: 1本」。適用後、Home の完了アラートが 2 本取り込み・1 本スキップ。
    複数選択の PHPicker はセルにアクセシビリティラベルが無い（単体のピッカーにはある）ので位置でタップし、右上の「完了」で確定
  - `08_capture_date`（needs-import）: 詳細の撮影日時ボタンからピッカーを開き、キャンセルでは変わらず、11月3日を選んで保存すると
    詳細とホームのカードに出て、再起動（起動時の撮影日修復が走る）後も 11月3日のまま。取り込んだテスト動画はどれも 2026年11月なので、
    どのカードが先頭でもピッカーは 11 月で開く
    続けて 9月3日へ動かし、カレンダーの日とダッシュボードのシーズンも移ること
  - `09_favorite_and_delete`（needs-import）: お気に入りが再起動後も残る。削除のキャンセル、削除、同じ動画の再取り込み
  - `10_diary`: 日記の保存・再起動・カレンダーの印・削除
  - `11_photos_denied`（needs-import）: 写真へのアクセス拒否。案内が出て、欠損扱いにはならず、許可を戻すと直ること
  - `12_photos_limited`: 限定アクセスで範囲外の動画を選ぶと、1 本でも一括でも断られ、記録が残らないこと
  - 一括インポートの中止はフローにしない。2026-12-25 に 2 回試したが、短い動画 12 本は停止を押す前に取り込みが終わり、
    待ち方を変えても競争になる（run 51630443509・51637738152）。`importHooks.test.cjs` が毎回同じ条件で確かめる
  - `14_english`: 英語表示の 5 タブとインポート画面
  - どの操作にどの証拠があるか、何も無いのはどこかは `docs/spec/verification-matrix.md`
  - 画面から戻る操作は `subflows/back.yaml`（「戻る」を押し、無ければ左端からスワイプ）
- テスト動画は `.maestro/media/*.mov`。作り直すときは `bash scripts/make_maestro_media.sh`（ffmpeg と python3）。
  撮影日と位置は `scripts/write_quicktime_metadata.py` が iPhone のカメラと同じ `moov/meta`（mdta の keys）に書く。
- 要素の指定は **`testID`**（`id:`）を使う。文字の正規表現は別の文言にも当たる（「インポート」が空の画面の説明文に
  当たって、ボタンではなく説明文をタップしていた）。写真ピッカーのセルは「ビデオ, 三秒, 11月07日, 1:15」のような
  ラベルを持つので、長さと日付で選べる。新しい画面のセレクタは、前の実行の `hierarchy_*.json` から拾う。
- 落とし穴:
  - フローのループは一覧を fd 3 から読み、Maestro には `/dev/null` を渡している。標準入力から読ませると、
    Maestro が残りのフロー名を食ってしまう恐れがある。
  - Maestro の初回のドライバー起動は遅い（数分）。ワークフローは先に `maestro hierarchy` を流して温める。
  - `takeScreenshot` は隠しディレクトリ `.maestro/` の下に書く。`upload-artifact` は隠しファイルを既定で
    上げないので、ワークフローが PNG をコピーしている。絶対パスは受け付けない。
  - **ffmpeg の `-movflags use_metadata_tags` で書いた位置は、写真ライブラリに入らない**（#98）。ffmpeg はその keys を
    `moov/udta/meta` に iTunes 形式で書き、Photos はそこを読まない。2026-11-16 の run 8・9 で -180（位置なし）のままだった
    原因はこれ。2026-11-27 の試行（macos-26・iOS 26）では、`moov/meta` の keys（Python で直接書く・exiftool の
    `Keys:GPSCoordinates`・AVFoundation の書き出し）と、`use_metadata_tags` を付けない ffmpeg の `©xyz` のどれでも位置が入った。
    ただし `©xyz` だけの動画は撮影日が mvhd の時刻になり、9 時間ずれた。撮影日も正しく入る `moov/meta` を使う。
  - gh トークンに `workflow` 権限が無いので、`.github/workflows/` の変更は SSH で push する。
  - **03 が一度だけ落ちた**（2026-12-09、run 48270165035）。開き直した詳細のタイトルに `Run_100%` が無く、
    既定のタイトルのままだった（メモは保存されていた）。詳細画面のコードが同じ前後の実行（48269741717・48280188246）では通った。
    入力が欄に届かなかったのか自動保存が漏れたのかは、この実行の証拠からは分からない。再び落ちたら Issue にする。
- 示せないもの: iCloud からの実際のダウンロード、アプリの起動中に限定アクセスの範囲を変える操作、回線の切り替え、性能と触覚。
  これらは実機（`docs/verification/`）で見る。

## `pr/pv`（PV）は別のテスト面

2026-07-29 に `pr/pv/`（Remotion 製の紹介映像）が入った。`pr/web` と同じく**独立した npm プロジェクト**で、
テストの走らせ方がリポジトリ本体と違う。上の `scripts/tests/*.test.cjs` の話は一切当てはまらない。

```bash
cd pr/pv
node --test "src/*.test.ts"   # 4 ファイル・22 件
npx tsc --noEmit
npx remotion compositions     # 尺が意図どおりか
```

- `tsc` へのコンパイルは不要。**Node 25 の型ストリッピングで `.ts` を直接実行する。**
  そのため `src` 内の相対 import は**必ず拡張子付き**（`./script.ts`）で書く。
- **緑のテストは何も保証しない。** ここで実際に起きた事故:
  - `tsc` も 22 件のテストも通ったまま、テロップがスマホのモックに隠れて 78 秒中 33 秒が読めなかった。
  - `timeline.ts` に `node:fs` が混入し、Studio が起動しなくなる状態でテストは全て緑だった。
    `calculateMetadata` は**ブラウザ文脈**（Studio はページ内、レンダリングはヘッドレス Chrome）で
    評価される。`Root.tsx` から辿れるモジュールに `node:` / `import.meta.url` / `process` を入れてはいけない。
    テストは素の Node で走るので、この壊れ方は**構造的に検出できない**。
  - 動画の1フレーム目が真っ白なまま気づかれなかった。
- したがって**静止画を出して目視する**のが主要な検証手段:
  `npx remotion still SnowLogPv out/x.png --frame=N`。シーンごとの Composition も登録済み。
- 素材は `.temp/`（gitignore）から `bash pr/pv/scripts/prepare-assets.sh` で生成する。
  `pr/pv/public/` は README 以外追跡しない。
