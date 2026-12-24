import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Platform, useColorScheme } from "react-native";

import { DARK_PALETTE, LIGHT_PALETTE } from "@/constants/palette";

const HAS_GLASS = Platform.OS === "ios" && isLiquidGlassAvailable();

interface HeaderOptionsConfig {
    /** Large title that collapses on scroll. The screen's root must be its scroll view. */
    largeTitle?: boolean;
}

/**
 * Shared navigation bar options. Bars have no colour of their own: on iOS 26+
 * the system draws glass buttons and a scroll-edge effect, older iOS gets a
 * system blur, and Web and Android get a bar in the canvas colour.
 */
export function useHeaderOptions({
    largeTitle = false,
}: HeaderOptionsConfig = {}): NativeStackNavigationOptions {
    const palette = useColorScheme() === "dark" ? DARK_PALETTE : LIGHT_PALETTE;

    const shared: NativeStackNavigationOptions = {
        headerTintColor: palette.ink,
        headerTitleStyle: { color: palette.ink, fontWeight: "600" },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: palette.canvas },
    };

    if (Platform.OS !== "ios") {
        return { ...shared, headerStyle: { backgroundColor: palette.canvas } };
    }

    return {
        ...shared,
        headerTransparent: true,
        headerBlurEffect: HAS_GLASS ? undefined : "systemChromeMaterial",
        headerLargeTitleEnabled: largeTitle,
        headerLargeTitleStyle: { color: palette.ink, fontWeight: "700" },
        headerLargeTitleShadowVisible: false,
    };
}
