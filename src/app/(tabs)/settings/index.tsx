import { useRouter, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";

import { Group, GroupDivider } from "@/components/ui/Group";
import type { IconName } from "@/components/ui/Icon";
import { SETTINGS_DIVIDER_INSET, SettingsRow } from "@/components/ui/SettingsRow";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticError, hapticSuccess, hapticWarning } from "@/services/hapticsService";
import { cleanupOrphanedFiles } from "@/services/orphanedFileCleanupService";

type SettingsRoute =
    | "/settings/calendar"
    | "/settings/techniques"
    | "/settings/favorite-resorts"
    | "/settings/tags"
    | "/settings/duplicate-candidates";

interface SettingsItem {
    label: string;
    description: string;
    route: SettingsRoute;
    icon: IconName;
    tileColor: string;
}

export default function SettingsScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const [isCleaning, setIsCleaning] = useState(false);

    const items = useMemo<SettingsItem[]>(
        () => [
            {
                label: t("settings.menu.calendar"),
                description: t("settings.descriptions.calendar"),
                route: "/settings/calendar",
                icon: IconNames.calendar,
                tileColor: Colors.tile.coral,
            },
            {
                label: t("settings.menu.techniques"),
                description: t("settings.descriptions.techniques"),
                route: "/settings/techniques",
                icon: IconNames.skiing,
                tileColor: Colors.tile.blue,
            },
            {
                label: t("settings.menu.favoriteResorts"),
                description: t("settings.descriptions.favoriteResorts"),
                route: "/settings/favorite-resorts",
                icon: IconNames.starFill,
                tileColor: Colors.tile.amber,
            },
            {
                label: t("settings.menu.tags"),
                description: t("settings.descriptions.tags"),
                route: "/settings/tags",
                icon: IconNames.tag,
                tileColor: Colors.tile.green,
            },
            {
                label: t("settings.menu.duplicateCandidates"),
                description: t("settings.descriptions.duplicateCandidates"),
                route: "/settings/duplicate-candidates",
                icon: IconNames.duplicate,
                tileColor: Colors.tile.violet,
            },
        ],
        [t]
    );

    async function runManualCleanup(): Promise<void> {
        if (isCleaning) return;
        setIsCleaning(true);
        try {
            const result = await cleanupOrphanedFiles();
            hapticSuccess();
            Alert.alert(
                t("settings.storageCleanup.completedTitle"),
                result.deletedFiles > 0
                    ? t("settings.storageCleanup.completedBody", {
                        count: result.deletedFiles,
                    })
                    : t("settings.storageCleanup.noFilesBody")
            );
        } catch {
            hapticError();
            Alert.alert(
                t("settings.storageCleanup.failedTitle"),
                t("settings.storageCleanup.failedBody")
            );
        } finally {
            setIsCleaning(false);
        }
    }

    function confirmManualCleanup(): void {
        if (isCleaning) return;
        hapticWarning();
        Alert.alert(
            t("settings.storageCleanup.confirmTitle"),
            t("settings.storageCleanup.confirmBody"),
            [
                { text: t("common.cancel"), style: "cancel" },
                {
                    text: t("settings.storageCleanup.action"),
                    onPress: () => {
                        runManualCleanup().catch(() => {});
                    },
                },
            ]
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.content}
        >
            <Group flush>
                {items.map((item, index) => (
                    <View key={item.route}>
                        {index > 0 && <GroupDivider inset={SETTINGS_DIVIDER_INSET} />}
                        <SettingsRow
                            icon={item.icon}
                            tileColor={item.tileColor}
                            label={item.label}
                            description={item.description}
                            onPress={() => router.push(item.route as Href)}
                        />
                    </View>
                ))}
            </Group>
            {/* バックアップは iOS の iCloud バックアップに任せる（#90）。アプリに専用の操作は無い */}
            <Group flush footer={t("settings.backupNote")}>
                <SettingsRow
                    icon={IconNames.trash}
                    tileColor={Colors.tile.slate}
                    label={
                        isCleaning
                            ? t("settings.storageCleanup.cleaning")
                            : t("settings.menu.storageCleanup")
                    }
                    description={t("settings.descriptions.storageCleanup")}
                    onPress={confirmManualCleanup}
                    disabled={isCleaning}
                    showsChevron={false}
                />
            </Group>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    content: {
        paddingTop: 8,
        paddingBottom: 32,
    },
});
