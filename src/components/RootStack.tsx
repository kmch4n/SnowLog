import { Stack } from "expo-router";

import { useHeaderOptions } from "@/hooks/useHeaderOptions";
import { useTranslation } from "@/i18n/useTranslation";

/** The app's stack. Shared by the native and Web root layouts so they cannot drift. */
export function RootStack() {
    const { t } = useTranslation();
    const headerOptions = useHeaderOptions();

    return (
        <Stack screenOptions={headerOptions}>
            {/* The title is what the back button announces on the screens above */}
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("common.back") }} />
            <Stack.Screen
                name="video-import"
                options={{ presentation: "modal", title: t("import.title") }}
            />
            <Stack.Screen name="video/[id]" options={{ title: "" }} />
            <Stack.Screen
                name="settings/techniques"
                options={{ title: t("settings.techniques.title") }}
            />
            <Stack.Screen
                name="settings/favorite-resorts"
                options={{ title: t("settings.favoriteResorts.title") }}
            />
            <Stack.Screen name="settings/tags" options={{ title: t("settings.tags.title") }} />
            <Stack.Screen
                name="settings/calendar"
                options={{ title: t("settings.calendar.title") }}
            />
            <Stack.Screen
                name="settings/duplicate-candidates"
                options={{ title: t("settings.duplicateCandidates.title") }}
            />
        </Stack>
    );
}
