import { DarkTheme, DefaultTheme, type Theme } from "@react-navigation/native";

import { DARK_PALETTE, LIGHT_PALETTE } from "./palette";

/**
 * React Navigation computes with theme colours, so it needs plain values rather
 * than the dynamic tokens in `colors.ts`.
 */
export function getNavigationTheme(isDark: boolean): Theme {
    const base = isDark ? DarkTheme : DefaultTheme;
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    return {
        ...base,
        colors: {
            primary: palette.accent,
            background: palette.canvas,
            card: palette.canvas,
            text: palette.ink,
            border: palette.hairline,
            notification: palette.danger,
        },
    };
}
