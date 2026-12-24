# UI refresh — design

**Status:** Approved for autonomous implementation (owner request, 2026-12-24); merge waits for the owner's TestFlight review.
**Issues:** #45 (context menus), #46 (Liquid Glass coverage), #47 (large titles and scroll-edge headers)

## Intent

SnowLog works, but it looks like a 2018 list app: an opaque blue bar on every screen, 72×54 thumbnails, emoji as icons, bordered grey boxes, and a light-only palette inside an app that declares automatic appearance. The product is a library of ski footage, so the footage should be what people see first. The refresh follows the direction of iOS 26/27 and of recent Apple Design Award winners: content edge to edge, a thin glass control layer above it, colour that means something, and data drawn as a picture of the thing it measures.

## Gap analysis

| Area | Before | Target |
| --- | --- | --- |
| Navigation bars | Opaque `#1565C0`, white text, everywhere | Transparent; system glass buttons; content scrolls under with the system scroll-edge effect |
| Home | Text rows with 72×54 thumbnails, floating text button | Full-bleed hero of the leading video, two-column grid, native bar buttons and menus |
| Actions | Long press silently enters selection; sort is an alert | Long press opens an iOS context menu; sort, layout and selection live in a pull-down menu |
| Dashboard | Four emoji cards, four bar charts | One drawing: the season as a ridgeline, with ski days set in bib numerals |
| Calendar | Dots and count badges | Days filled with the footage shot on them |
| Detail | Player under a blue bar, sections split by rules | Black stage at the top, form on rounded groups below, actions in the bar |
| Settings | Plain rows | Inset grouped rows with coloured symbol tiles |
| Appearance | Light colours only while the system chrome turns dark | Every colour has a light and a dark value |
| Icons | Emoji mixed with SF Symbols | SF Symbols only (diary weather and mood options keep their emoji: they are the user's vocabulary) |

## Principles

1. **Footage first.** Where a video exists, show it large. Chrome never sits on its own coloured band.
2. **Glass is for controls.** Bars, floating toolbars and the segmented switch may be glass. Cards, rows and forms are opaque. Glass never sits on glass.
3. **One loud thing.** The season ridgeline is the signature element. Everything else stays quiet.
4. **Colour carries meaning.** Blue is interactive. Alpenglow (the coral light on a summit at dawn) marks the season's peak and today, nothing else. Gold is a favourite. Red destroys.
5. **Both appearances are designed.** Day is snow in open shade; night is a floodlit slope.

## Tokens

Palette (`src/constants/palette.ts`, light / dark): canvas `#F0F4F9` / `#08121D`; surface `#FFFFFF` / `#122031`; ink `#0C1A2A` / `#F1F6FB`; accent `#0A5BD3` / `#6AA9FF`; alpenglow `#DE5735` / `#FF9A7A`; gold `#9A6700` / `#F2C14E`.

Type: the system face for all text. Season figures, calendar months and hero dates use *SnowLog Bib*, a digits-and-punctuation subset of Archivo Expanded ExtraBold (SIL OFL 1.1), after the numerals on race bibs. Latin and Japanese text never uses it.

Shape: media 18, cards 22, controls 14, small tiles 8, capsules for chips and switches. Nested shapes stay concentric with their container.

## Screens

**Home**

```
┌──────────────────────────┐
│ ▒▒ (すべて|★) ▒▒ (＋)(…) │  glass over the hero
│                          │
│      hero footage        │
│                          │
│ かぐら            12.03  │
│ 12本                     │
├────────────┬─────────────┤
│   clip     │    clip     │
│ title/date │ title/date  │
├────────────┴─────────────┤
│ 白馬八方尾根        5件  │
│  ...                     │
```

The first video of the first section is the hero and introduces that section, so nothing is shown twice. An odd remainder gets a full-width card first. A list layout remains available for people with many clips, and it keeps swipe to delete.

**Dashboard.** Season picker, then the ridgeline: 48 thin bars (four per month) over a softened back range, the busiest one in alpenglow. Months under it are buttons that open Search. Summary figures sit beneath it without boxes.

**Calendar.** A day with footage shows its thumbnail under a white date. Selection is an accent ring.

**Detail.** The player sits below the bar on black, then a sheet-shaped form rises over it.

## Approaches considered

- *Restyle in place* (new colours, same layouts): cheap, but leaves the footage tiny and the design ordinary. Rejected.
- *Rewrite in SwiftUI through `@expo/ui`*: closest to native, but it splits the Web preview and most tests from the product. Rejected.
- **Chosen:** native bars, menus and tabs through Expo Router and React Native Screens, with redesigned React Native content.

## Non-goals

No data model change beyond one display preference. No change to import, deletion or playback rules. No new native dependency.

## Verification

Palette contrast test in both appearances; a lint rule against raw colours; unit tests for library layout and ridgeline maths; a layout audit that reads the simulator's view hierarchy on every screen and fails on clipped, zero-size, overlapping or undersized controls; galleries in light, dark and large text.
