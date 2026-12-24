---
title: バックログ
updated: 2026-11-16
status: active
---

# バックログ

コードや git log からは読み取れない「これからやりたいこと」の置き場。

**大原則: GitHub Issues が正。** SnowLog は Issue 運用がしっかりしており（2026-11-16 時点で open 9 件 / 全 93 件）、
やることは基本すべて Issue 化されている。ここに同じ内容を書くと二重管理になり、必ず片方が腐る。
このファイルには **Issue になっていないものだけ** を置く。Issue 化できたらここから消す。

## Issue 化されていない項目

**現在なし。** この節が空であることが本来あるべき状態で、何か思いついたら Issue にしてここには書かない。

## 既に Issue がある主要テーマ（重複して書かないこと）

作業前にこの対応表を見て、既存 Issue を確認する。**2026-11-16 時点の open 9 件すべて**を載せている。
古い表は新しく立った Issue を落としたまま残っていて役に立たなかったので、更新するときは
`gh issue list --state open` から作り直すこと。追記していくと必ず漏れる。

| テーマ | Issue |
| --- | --- |
| 動画の保存方式の選択。Task B・D の中核は実装済み（1.4.0 に入った）。ローカルモジュール `modules/snowlog-media` と I1 用の EAS custom build（`.eas/build/ios-test.yml`、プロファイル `ios-test`）を 2026-11-09 に追加。残るは Task A の実機計測・C・E・F・G 2026-11-16: Task C のうち PhotoKit を使わない core（経路の判定・リクエストの登録・監視・分割コピーなど）を実装し、XCTest 26 件が EAS で通った。PhotoKit 側は未着手 | [#86](https://github.com/kmch4n/SnowLog/issues/86) |
| iCloud バックアップから新しい iPhone に復元したあと、写真の参照（`assetId`）を付け直す。2026-11-09 に JSON 復元の前提から書き直した。まず実機で ID が残るかを測る | [#85](https://github.com/kmch4n/SnowLog/issues/85) |
| `video-import.tsx` の分割。2026-12-10 にフック 3 つ・サービス・純粋関数へ分けて 531 行になった。残りは iCloud 取得と権限拒否の実機確認（シミュレーターでは確かめられない） | [#80](https://github.com/kmch4n/SnowLog/issues/80) |
| iCloud ダウンロードの制御（#86 のサブ Issue） | [#70](https://github.com/kmch4n/SnowLog/issues/70) |
| カスタムタグ UI の見直し | [#69](https://github.com/kmch4n/SnowLog/issues/69) |
| 動画の撮影日を手で直せるようにする（#54 から分離。他アプリから保存した動画は撮影日が保存日になる）。2026-12-10 に詳細画面の日時ピッカーを実装（`captured_at_manual` で起動時修復から守る）。一括編集は対象外。取り込み時に自動で付いた日付タイトルも、手を加えていなければ新しい日付に付け替わる | [#93](https://github.com/kmch4n/SnowLog/issues/93) |
| Large Title ヘッダー。2026-12-25 に `feat/ui-refresh` で実装（青いヘッダーは廃止）。マージ待ち | [#47](https://github.com/kmch4n/SnowLog/issues/47) |
| Liquid Glass の拡張。2026-12-25 に `feat/ui-refresh` で操作層だけに整理。マージ待ち | [#46](https://github.com/kmch4n/SnowLog/issues/46) |
| ホームの長押し選択をコンテキストメニューに。2026-12-25 に `feat/ui-refresh` で実装。マージ待ち | [#45](https://github.com/kmch4n/SnowLog/issues/45) |

2026-10-31 に close: #84（Web が起動しない）、#82（CI 不在）、#81（`.gitattributes`）。
2026-11-02 に close: #83（`common.*` は削除）、#88（復元の設定上書きとタグ取りこぼし）。
2026-11-03 に close: #87（限定アクセスでの「ファイル無し」誤判定）、#89（シーズンを 10/1 区切りに）、#90（JSON バックアップを廃止し iCloud バックアップに一本化）。
2026-11-09 に close: #78（依存更新。1.4.0 の後に入れた）、#79（ラベル。VoiceOver での確認は対象外と決めた）、#91（範囲外の動画はインポートしない）、#54（Instagram との直接連携は不可。写真に保存してから取り込む方法は今のまま使える）。#78・#91 は実機未確認で、次の TestFlight で確かめる。
2026-11-16 に close: #92（`video/[id].tsx` を 634 行に。自動保存と再生元の解決をフックへ）。同日、3 体のサブエージェントの監査で見つけた不具合（検索の `_`、統計の空シーズン、スキー場入力、既定の滑走種別の復活など）を Issue を立てずに直した。一覧は `docs/verification/post-1.4.0-testflight.md` §5。
2026-11-27 に close: #97（インポートのプレビューが灰色の枠だった。修正前は実機でも同じだったとソースから確定）、#98（シミュレータのテスト動画に位置が入らなかった。ffmpeg の `use_metadata_tags` が原因）。同日、1.4.0 はビルド 27 ではなく `main` から作り直して出すと決まった。

### バックアップ往復（#72、のち廃止）と `.web` シム（#74）は closed

2026-08-31 に両方 close した。**ただしどちらも「完全に確認が済んだ」という意味ではない**ので、
再提案・再調査の前にここを読むこと。

- **[#72](https://github.com/kmch4n/SnowLog/issues/72)** — JSON のエクスポートとインポートは、実機で一度も動かさないまま
  1.4.0 で廃止した（#90）。バックアップは iOS の iCloud バックアップに任せる。[doc-drift.md](doc-drift.md) 項目 1 を参照。
- **[#74](https://github.com/kmch4n/SnowLog/issues/74)** — export 欠落 9 件は埋め、
  `scripts/tests/webShimParity.test.cjs` で再発を止めた。受け入れ基準の
  「Web で 4 操作をクリックして確認」は #84 の修正後、2026-10-31 にブラウザで確認済み。

## 完了済み（2026-03-26 に挙がっていた 3 件）

再提案を防ぐため記録を残す。いずれも実装済み。

| 項目 | 実装先 |
| --- | --- |
| 撮影地からスキー場をサジェスト | `src/utils/geoUtils.ts`（GPS → Haversine 最近傍）、`src/hooks/useSkiResortSuggestions.ts`、`src/constants/skiResorts.json`（378 件・座標入り）。Issue [#68](https://github.com/kmch4n/SnowLog/issues/68) / コミット `a0bfd29`・`0305ba4` |
| 動画詳細の拡充表示（時刻・解像度・秒数） | `src/app/video/[id].tsx`（値は `src/hooks/usePlaybackSource.ts` が取る） — `mediaService` の `getAssetInfoAsync` から `width` / `height` / `duration` を取得して表示 |
| 写真アプリで開くボタン | `src/app/video/[id].tsx` — `Linking.openURL("photos-redirect://")` |
