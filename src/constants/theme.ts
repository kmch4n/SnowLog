import { Platform, type TextStyle } from "react-native";

/**
 * Digits-and-punctuation face for figures: season totals, months, hero dates.
 * It has no letters, so never use it for text that may contain any.
 * Source and licence: assets/fonts/SnowLogBib-OFL.txt.
 */
export const NUMERAL_FONT = Platform.select({
    android: "SnowLogBib-Regular",
    default: "SnowLog Bib",
});

/** Corner radii. A shape nested in another stays concentric with it. */
export const Radius = {
    card: 22,
    media: 18,
    control: 14,
    tile: 8,
    capsule: 999,
} as const;

/** Horizontal margin between the screen edge and its content. */
export const SCREEN_MARGIN = 16;

/** Smallest touch target Apple's guidelines allow. */
export const MIN_TOUCH = 44;

/** System text styles, sized after the iOS defaults. All scale with Dynamic Type. */
export const Type = {
    title: { fontSize: 22, fontWeight: "700" },
    headline: { fontSize: 17, fontWeight: "600" },
    body: { fontSize: 16, fontWeight: "400" },
    callout: { fontSize: 15, fontWeight: "500" },
    footnote: { fontSize: 13, fontWeight: "400" },
    caption: { fontSize: 12, fontWeight: "500" },
} as const satisfies Record<string, TextStyle>;
