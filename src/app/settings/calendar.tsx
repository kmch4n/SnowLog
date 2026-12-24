import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Group, GroupDivider } from "@/components/ui/Group";
import { Icon } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN } from "@/constants/theme";
import { useAppPreference } from "@/hooks/useAppPreference";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticSelection } from "@/services/hapticsService";
import type { WeekStartDay } from "@/types";

const OPTIONS: { value: WeekStartDay; labelKey: string }[] = [
    { value: "monday", labelKey: "settings.calendar.monday" },
    { value: "sunday", labelKey: "settings.calendar.sunday" },
];

/**
 * カレンダー設定画面
 * 週の開始曜日を切り替える
 */
export default function CalendarSettingsScreen() {
    const { t } = useTranslation();
    const [weekStartDay, setWeekStartDay] = useAppPreference(
        "weekStartDay",
        "monday"
    );

    return (
        <ScrollView
            style={styles.container}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.content}
        >
            <Group title={t("settings.calendar.weekStartDay")} flush>
                {OPTIONS.map((opt, index) => {
                    const isActive = weekStartDay === opt.value;
                    return (
                        <View key={opt.value}>
                            {index > 0 && <GroupDivider />}
                            <PressableScale
                                style={styles.row}
                                onPress={() => {
                                    hapticSelection();
                                    setWeekStartDay(opt.value);
                                }}
                                accessibilityRole="button"
                                accessibilityState={{ selected: isActive }}
                            >
                                <Text style={styles.label}>{t(opt.labelKey)}</Text>
                                {isActive && (
                                    <Icon
                                        name={IconNames.checkmark}
                                        size={17}
                                        weight="semibold"
                                        color={Colors.accent}
                                        fallback="✓"
                                    />
                                )}
                            </PressableScale>
                        </View>
                    );
                })}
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
        paddingVertical: SCREEN_MARGIN,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 52,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 10,
    },
    label: {
        flex: 1,
        fontSize: 17,
        color: Colors.ink,
    },
});
