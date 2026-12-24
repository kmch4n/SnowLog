/**
 * Web用ルートレイアウト
 * expo-sqlite / Drizzle はブラウザ非対応のため、DBマイグレーションをスキップする
 */
import { ThemeProvider } from "@react-navigation/native";
import { useFonts } from "expo-font";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { ErrorBoundaryScreen } from "@/components/ErrorBoundaryScreen";
import { RootStack } from "@/components/RootStack";
import { installWebAlert, WebAlertHost } from "@/components/WebAlertHost";
import { getNavigationTheme } from "@/constants/navigationTheme";
import { NUMERAL_FONT } from "@/constants/theme";
import { installWebDragClickGuard } from "@/utils/webDragClickGuard";

// react-native-web の Alert.alert は何もしないので、確認ダイアログを出せる実装に差し替える
installWebAlert();
// マウスでスワイプした後の click が下の Touchable の onPress を発火させないようにする
installWebDragClickGuard();

export default function RootLayout() {
    const colorScheme = useColorScheme();
    // iOS and Android embed the numeral face at build time; the browser loads it here
    useFonts({ [NUMERAL_FONT]: require("../../assets/fonts/SnowLogBib-Regular.ttf") });

    return (
        // ネイティブの _layout.tsx と同じく、ドラッグ並べ替え等のジェスチャーにはルートが要る
        <GestureHandlerRootView style={{ flex: 1 }}>
            <ThemeProvider value={getNavigationTheme(colorScheme === "dark")}>
                <RootStack />
                <WebAlertHost />
            </ThemeProvider>
        </GestureHandlerRootView>
    );
}

export function ErrorBoundary({
    error,
    retry,
}: {
    error: Error;
    retry: () => Promise<void>;
}) {
    return (
        <ErrorBoundaryScreen
            error={error}
            retry={() => {
                void retry();
            }}
        />
    );
}
