import { Stack } from "expo-router";

import { useHeaderOptions } from "@/hooks/useHeaderOptions";
import { useTranslation } from "@/i18n/useTranslation";

export default function DashboardLayout() {
    const { t } = useTranslation();
    const headerOptions = useHeaderOptions({ largeTitle: true });

    return (
        <Stack screenOptions={headerOptions}>
            <Stack.Screen name="index" options={{ title: t("dashboard.title") }} />
        </Stack>
    );
}
