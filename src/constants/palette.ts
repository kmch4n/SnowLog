/**
 * Raw colour values for both appearances.
 *
 * Imports nothing, so `scripts/tests/palette.test.cjs` can compile it with plain
 * `tsc` and check contrast. Screens use the tokens in `colors.ts` instead.
 *
 * Light is snow in open shade; dark is a floodlit slope at night.
 */
export interface Palette {
    /** Screen background */
    canvas: string;
    /** Cards, rows and grouped lists */
    surface: string;
    /** Chips, fields and tracks */
    fill: string;
    /** A selected or pressed fill, and empty image placeholders */
    fillStrong: string;
    ink: string;
    inkSecondary: string;
    inkTertiary: string;
    hairline: string;
    /** Interactive elements */
    accent: string;
    accentSoft: string;
    onAccent: string;
    /** First light on the summit: the season's peak and today, nothing else */
    alpenglow: string;
    /** Favourites */
    gold: string;
    danger: string;
    dangerSoft: string;
    success: string;
    techniqueBg: string;
    techniqueText: string;
    skierBg: string;
    skierText: string;
    customBg: string;
    customText: string;
    heat1: string;
    heat2: string;
    ridgeFar: string;
    ridgeNear: string;
}

export const LIGHT_PALETTE: Palette = {
    canvas: "#F0F4F9",
    surface: "#FFFFFF",
    fill: "#E3EAF2",
    fillStrong: "#CFDBE7",
    ink: "#0C1A2A",
    inkSecondary: "#45576B",
    inkTertiary: "#56697E",
    hairline: "#D3DDE8",
    accent: "#0A5BD3",
    accentSoft: "#DCE8FB",
    onAccent: "#FFFFFF",
    alpenglow: "#DE5735",
    gold: "#9A6700",
    danger: "#C22B2B",
    dangerSoft: "#FBE3E1",
    success: "#1F7A3D",
    techniqueBg: "#DCE8FB",
    techniqueText: "#0A4FB8",
    skierBg: "#EFE3F6",
    skierText: "#6A2C91",
    customBg: "#DFF1E4",
    customText: "#1F6B36",
    heat1: "#A9C8F2",
    heat2: "#5B94E6",
    ridgeFar: "#DCE6F2",
    ridgeNear: "#6E9BE0",
};

export const DARK_PALETTE: Palette = {
    canvas: "#08121D",
    surface: "#122031",
    fill: "#1D2E43",
    fillStrong: "#2C4159",
    ink: "#F1F6FB",
    inkSecondary: "#B0C0D0",
    inkTertiary: "#92A5B9",
    hairline: "#24374D",
    accent: "#6AA9FF",
    accentSoft: "#17345C",
    onAccent: "#06182E",
    alpenglow: "#FF9A7A",
    gold: "#F2C14E",
    danger: "#FF837A",
    dangerSoft: "#43201F",
    success: "#6FD08C",
    techniqueBg: "#17345C",
    techniqueText: "#A3CBFF",
    skierBg: "#33234B",
    skierText: "#D9B9F6",
    customBg: "#173821",
    customText: "#98DFAC",
    heat1: "#1F4678",
    heat2: "#3A78C9",
    ridgeFar: "#13273C",
    ridgeNear: "#4479BD",
};
