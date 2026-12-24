---
title: Apple フルードインターフェース原則の RN 適用規約
updated: 2026-12-25
status: active
---

# Apple フルードインターフェース原則の RN 適用規約

WWDC「Designing Fluid Interfaces」(2018) 等の設計原則を SnowLog（Reanimated 4 / RNGH / iOS 主対象）向けに翻訳した規約。
新規のアニメーション・ジェスチャー・押下フィードバックを書くときはここに従う。

## Spring 既定値

- アニメーションは原則 `withSpring` を使う。固定 duration の `withTiming` はフェード等の非空間的な変化のみ。
- 設定値は `src/constants/motion.ts` の定数（`SPRING_DEFAULT` / `SPRING_MOMENTUM`）を使い、インラインで数値を書かない。
  - `SPRING_DEFAULT`: critically damped（`dampingRatio: 1`, `duration: 350`）。通常の UI 遷移すべて。オーバーシュートしない。
  - `SPRING_MOMENTUM`: `dampingRatio: 0.8`, `duration: 350`。**ユーザーのフリック/スロー等、運動量を持つジェスチャーの着地のみ**。タップで出るメニューが跳ねるのは誤り。

## Reduced Motion

- Reanimated の `with*` / entering / exiting / layout は**デフォルトで `ReduceMotion.System` を尊重する**。追加の `.reduceMotion(System)` 指定は不要（no-op）。
- **`ReduceMotion.Never` の明示指定は禁止**（理解を助ける opacity 変化などに限り、理由コメント付きで例外可）。
- **RN core の `LayoutAnimation` は禁止**。Reduce Motion を無視するため。Reanimated の `layout={LinearTransition...}` 等で代替する。

## ジェスチャー原則

- ドラッグ中は 1:1 トラッキング。掴んだ位置のオフセットを尊重し、要素中心にスナップさせない。
- release 時のコミット/キャンセル判定は **velocity を第一基準**にし、ゆっくりした意図的なドラッグを拾うために距離しきい値を補助に使う（velocity OR 距離。位置だけで判定しない）。実例: `src/app/(tabs)/calendar/index.tsx` の `shouldCommit`。
- release 後の spring には gesture の velocity を `withSpring(target, { ...config, velocity })` で引き渡し、指とアニメーションの継ぎ目を消す。
- 割り込み可能にする: アニメーション中も入力をロックしない。再アニメーションは常に現在の表示値（SharedValue の現在値）から始める。
- 境界では rubber-band（進行に応じた減衰）。ハードストップさせない。
- FlatList / ScrollView と共存する Pan は `activeOffsetY` 等で意図判定してから activate する。

## ハプティクス

- 必ず `services/hapticsService.ts` 経由（既存規約）。因果イベントと同フレームで発火し、意味のある瞬間（成功・エラー・コミット・スナップ）に限る。
- RNGH コンポーネントでは JS コールバック（例: `ReanimatedSwipeable` の `onSwipeableOpenStartDrag`）を優先する。worklet から `runOnJS` で発火する構成は、JS コールバックで代替できない場合の最終手段。

## 素材（Liquid Glass）

- 半透明面は `components/ui/GlassSurface.tsx` 経由（既存規約）。半透明面の上に半透明面を重ねない。
- `isInteractive` な GlassView はネイティブの押下フィードバックを持つ。**`PressableScale` 等の追加押下アニメーションを重ねない**。
- ガラスを使うのは操作層（ナビゲーションバー、タブバー、一括操作のカプセル）だけ。カードや一覧などのコンテンツには使わない。バーのボタンは自前で描かず `components/ui/headerActions.tsx` でネイティブの項目にする（ガラスは OS が付ける）。
- 大タイトルは、画面のルートがスクロールビュー（`contentInsetAdjustmentBehavior="automatic"`）のときだけ畳まれる。View で包まない。

- `Link.Menu` / `Link.Preview` の中身は VoiceOver からも Maestro からも見えない（expo/expo#46875、SDK 58 で修正）。
  さらにメニュー項目が隣の要素として並び、親の `gap` に数えられる。`VideoCardFrame` のように `accessible` な `View` で包むこと。

## 色とダークモード

- 色は `constants/colors.ts` のトークンだけを使う（リテラルは lint が落とす）。値は `constants/palette.ts` に light / dark の組で置き、コントラストは `scripts/tests/palette.test.cjs` が WCAG AA で見る。
- 映像の上の文字は `onMedia` 系と `Scrim` を使う。映像は外観設定で変わらないため、`ink` を置くとダークで読めなくなる。
- `alpenglow` はシーズンの最高点と「今日」だけ。飾りに使わない。
- 数字用の書体 `NUMERAL_FONT` には文字が入っていない。単位や「月」を付けるときは別の `Text` に分けて `System` を当てる。

## 押下フィードバック

- 主要ボタンは `components/ui/PressableScale.tsx` を使う: press-in の瞬間（touch-up ではなく）に scale 0.97 へ、release で復帰。
- 新規ボタンで `TouchableOpacity activeOpacity` を増やさない（既存分の移行は漸進的でよい）。

## Dynamic Type

- テキストのフォントスケーリングを無効化しない。レイアウトが壊れる箇所は `maxFontSizeMultiplier` で上限を設ける（本文には設けない）。
