import { DynamicColorIOS, Platform } from "react-native";

import { DARK_PALETTE, LIGHT_PALETTE, type Palette } from "./palette";

const TOKENS = Object.keys(LIGHT_PALETTE) as (keyof Palette)[];

/** CSS custom property that carries a token on Web. */
function cssVariable(token: keyof Palette): string {
    return `--sl-${token}`;
}

/** Web has no DynamicColorIOS; the browser resolves the appearance from CSS. */
function installWebPalette(): void {
    if (typeof document === "undefined") return;
    const declare = (palette: Palette) =>
        TOKENS.map((token) => `${cssVariable(token)}:${palette[token]}`).join(";");
    const style = document.createElement("style");
    style.textContent =
        `:root{color-scheme:light dark;${declare(LIGHT_PALETTE)}}`
        + `@media (prefers-color-scheme:dark){:root{${declare(DARK_PALETTE)}}}`;
    document.head.appendChild(style);
}

if (Platform.OS === "web") installWebPalette();

/**
 * `DynamicColorIOS` returns an opaque object that UIKit resolves per appearance.
 * It is typed as a string here because several component props (`tintColor` of
 * GlassView, navigation options) accept it at runtime but declare `string`.
 */
function token(name: keyof Palette): string {
    if (Platform.OS === "ios") {
        return DynamicColorIOS({
            light: LIGHT_PALETTE[name],
            dark: DARK_PALETTE[name],
        }) as unknown as string;
    }
    if (Platform.OS === "web") return `var(${cssVariable(name)})`;
    return LIGHT_PALETTE[name];
}

/**
 * Semantic colour tokens. Every token below `media` follows the system
 * appearance; the ones for content over footage never change.
 */
export const Colors = {
    // Footage and the scrims that keep text on it readable
    stage: "#000000",
    onMedia: "#FFFFFF",
    onMediaSecondary: "rgba(255,255,255,0.82)",
    onMediaGold: "#FFD25E",
    scrimSoft: "rgba(0,0,0,0.35)",
    scrimStrong: "rgba(0,0,0,0.62)",
    transparent: "transparent",
    shadow: "#0C1A2A",
    /** UIKit's systemRed, for the swipe action that iOS users know */
    swipeDelete: "#FF3B30",

    canvas: token("canvas"),
    surface: token("surface"),
    fill: token("fill"),
    fillStrong: token("fillStrong"),

    ink: token("ink"),
    inkSecondary: token("inkSecondary"),
    inkTertiary: token("inkTertiary"),
    hairline: token("hairline"),

    accent: token("accent"),
    accentSoft: token("accentSoft"),
    onAccent: token("onAccent"),
    alpenglow: token("alpenglow"),
    gold: token("gold"),
    danger: token("danger"),
    dangerSoft: token("dangerSoft"),
    success: token("success"),

    tag: {
        technique: { bg: token("techniqueBg"), text: token("techniqueText") },
        skier: { bg: token("skierBg"), text: token("skierText") },
        custom: { bg: token("customBg"), text: token("customText") },
    },

    /** Heatmap steps: none, 1, 2, 3 or more videos */
    heat: [token("fill"), token("heat1"), token("heat2"), token("accent")] as const,
    ridgeFar: token("ridgeFar"),
    ridgeNear: token("ridgeNear"),

    /** Tiles behind settings symbols; white symbols sit on them in both appearances */
    tile: {
        blue: "#1F6FE0",
        violet: "#7A4FC4",
        amber: "#B26A00",
        coral: "#C94F2E",
        slate: "#51657C",
        green: "#2B7D47",
    },
} as const;
