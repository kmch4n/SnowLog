import { Stack } from "expo-router";

import { useHeaderOptions } from "@/hooks/useHeaderOptions";
import { useTranslation } from "@/i18n/useTranslation";

export default function HomeLayout() {
    const { t } = useTranslation();
    const headerOptions = useHeaderOptions();

    return (
        <Stack screenOptions={headerOptions}>
            <Stack.Screen name="index" options={{ title: t("home.title") }} />
        </Stack>
    );
}
