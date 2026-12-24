import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Group, GroupDivider } from "@/components/ui/Group";
import { Icon } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN, Type } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import type { BulkImportGpsGroup } from "@/types";

interface GpsConfirmationDialogProps {
    groups: BulkImportGpsGroup[];
    noGpsCount: number;
    onToggleGroup: (resortName: string) => void;
    onConfirm: () => void;
    onSkip: () => void;
    isApplying: boolean;
}

/**
 * 一括インポート後の GPS スキー場確認画面
 */
export function GpsConfirmationDialog({
    groups,
    noGpsCount,
    onToggleGroup,
    onConfirm,
    onSkip,
    isApplying,
}: GpsConfirmationDialogProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const hasConfirmed = groups.some((g) => g.confirmed);

    return (
        <View style={styles.container}>
            <ScrollView
                contentInsetAdjustmentBehavior="automatic"
                contentContainerStyle={styles.content}
            >
                <Text style={styles.title} accessibilityRole="header">
                    {t("import.gpsConfirm.title")}
                </Text>
                <Text style={styles.subtitle}>{t("import.gpsConfirm.description")}</Text>

                {/* スキー場グループリスト */}
                <Group
                    flush
                    footer={
                        noGpsCount > 0
                            ? t("import.gpsConfirm.noGps", { count: noGpsCount })
                            : undefined
                    }
                >
                    {groups.map((group, index) => (
                        <View key={group.resortName}>
                            {index > 0 && <GroupDivider inset={SCREEN_MARGIN + 42} />}
                            <PressableScale
                                style={styles.groupRow}
                                onPress={() => onToggleGroup(group.resortName)}
                                disabled={isApplying}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: group.confirmed }}
                            >
                                <View
                                    style={[
                                        styles.checkbox,
                                        group.confirmed && styles.checkboxChecked,
                                    ]}
                                >
                                    {group.confirmed && (
                                        <Icon
                                            name={IconNames.checkmark}
                                            size={14}
                                            color={Colors.onAccent}
                                            weight="bold"
                                            fallback="✓"
                                        />
                                    )}
                                </View>
                                <View style={styles.groupInfo}>
                                    <Text style={styles.resortName}>{group.resortName}</Text>
                                    <Text style={styles.groupMeta}>
                                        {t("import.gpsConfirm.distanceLabel", {
                                            count: group.videoIds.length,
                                            distance: group.distanceKm.toFixed(1),
                                        })}
                                    </Text>
                                    {group.sameDayUnassignedVideoIds.length > 0 && (
                                        <Text style={styles.groupMeta}>
                                            {t("import.gpsConfirm.sameDayTarget", {
                                                count: group.sameDayUnassignedVideoIds.length,
                                            })}
                                        </Text>
                                    )}
                                </View>
                            </PressableScale>
                        </View>
                    ))}
                </Group>
            </ScrollView>

            <View style={[styles.buttonRow, { paddingBottom: insets.bottom + 16 }]}>
                <Button
                    testID="gps-confirm-skip"
                    variant="soft"
                    label={t("import.gpsConfirm.skip")}
                    onPress={onSkip}
                    disabled={isApplying}
                    style={styles.button}
                />
                <Button
                    testID="gps-confirm-apply"
                    label={t("import.gpsConfirm.apply")}
                    onPress={onConfirm}
                    disabled={!hasConfirmed}
                    isBusy={isApplying}
                    style={styles.button}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        justifyContent: "center",
        paddingVertical: 24,
    },
    title: {
        ...Type.title,
        color: Colors.ink,
        textAlign: "center",
        paddingHorizontal: 24,
        marginBottom: 6,
    },
    subtitle: {
        fontSize: 15,
        lineHeight: 22,
        color: Colors.inkSecondary,
        textAlign: "center",
        paddingHorizontal: 24,
        marginBottom: 24,
    },
    groupRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 64,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 12,
    },
    checkbox: {
        width: 28,
        height: 28,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: Colors.inkTertiary,
        justifyContent: "center",
        alignItems: "center",
    },
    checkboxChecked: {
        backgroundColor: Colors.accent,
        borderColor: Colors.accent,
    },
    groupInfo: {
        flex: 1,
        gap: 2,
    },
    resortName: {
        fontSize: 17,
        fontWeight: "600",
        color: Colors.ink,
    },
    groupMeta: {
        fontSize: 14,
        color: Colors.inkSecondary,
    },
    buttonRow: {
        flexDirection: "row",
        gap: 12,
        paddingHorizontal: SCREEN_MARGIN,
        paddingTop: 12,
    },
    button: {
        flex: 1,
    },
});
