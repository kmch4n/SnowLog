import { StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import {
    SNOW_CONDITION_OPTIONS,
    WEATHER_OPTIONS,
} from "@/constants/diaryOptions";
import { IconNames } from "@/constants/icons";
import { Radius, SCREEN_MARGIN, Type } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import type { DiaryEntry } from "@/types";
import { getDiaryDetails, type DiaryDetail } from "@/utils/diarySummary";

/** Parse snow_condition JSON string into string array (safe fallback) */
function parseSnowConditions(raw: string | null): string[] {
    if (raw == null) return [];
    try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [raw];
    } catch {
        return raw !== "" ? [raw] : [];
    }
}

interface DiaryCardProps {
    diary: DiaryEntry | null;
    onPress: () => void;
}

/**
 * Compact diary summary card displayed in the calendar day panel.
 * Shows a placeholder "add" button when no diary exists.
 */
export function DiaryCard({ diary, onPress }: DiaryCardProps) {
    const { t } = useTranslation();
    if (diary == null) {
        return (
            <PressableScale
                style={styles.addButton}
                onPress={onPress}
                accessibilityRole="button"
                accessibilityLabel={t("diary.addButton")}
            >
                <Icon
                    name={IconNames.pencil}
                    size={18}
                    weight="medium"
                    color={Colors.accent}
                    fallback=""
                />
                <Text style={styles.addButtonText}>{t("diary.addButton")}</Text>
            </PressableScale>
        );
    }

    const weatherOption = WEATHER_OPTIONS.find(
        (o) => o.value === diary.weather
    );
    const snowOptions = parseSnowConditions(diary.snowCondition)
        .map((v) => SNOW_CONDITION_OPTIONS.find((o) => o.value === v))
        .filter((o): o is (typeof SNOW_CONDITION_OPTIONS)[number] => o != null);

    const hasTopBadges = weatherOption != null || snowOptions.length > 0;
    const hasSummary = hasTopBadges || diary.skiResortName != null || diary.impressions !== "";

    const formatDetail = (detail: DiaryDetail): string => {
        switch (detail.field) {
            case "temperature":
                return `${t("diary.temperatureLabel")} ${detail.value}${t("diary.temperatureUnit")}`;
            case "companions":
                return `${t("diary.companionsLabel")} ${detail.value}`;
            case "fatigueLevel":
                return `${t("diary.fatigueLabel")} ${t(`diary.fatigue.${detail.value}`)}`;
            case "expenses":
                return `${t("diary.expensesLabel")} ${detail.value} ${t("diary.expensesUnit")}`;
            case "numberOfRuns":
                return `${t("diary.runsLabel")} ${detail.value}`;
        }
    };

    return (
        <PressableScale style={styles.card} onPress={onPress} accessibilityRole="button">
            {hasTopBadges && (
                <View style={styles.badgeRow}>
                    {weatherOption && (
                        <View style={styles.badge}>
                            <Text style={styles.badgeText}>
                                {weatherOption.icon
                                    ? `${weatherOption.icon} ${t(`diary.weather.${weatherOption.value}`)}`
                                    : t(`diary.weather.${weatherOption.value}`)}
                            </Text>
                        </View>
                    )}
                    {snowOptions.map((opt) => (
                        <View key={opt.value} style={styles.badge}>
                            <Text style={styles.badgeText}>
                                {t(`diary.snow.${opt.value}`)}
                            </Text>
                        </View>
                    ))}
                </View>
            )}

            {diary.skiResortName != null && (
                <Text style={styles.resortName}>{diary.skiResortName}</Text>
            )}

            {diary.impressions !== "" && (
                <Text style={styles.impressions} numberOfLines={4}>
                    {diary.impressions}
                </Text>
            )}

            {/* 任意項目だけの日記が空の箱に見えないように（#114） */}
            {!hasSummary && (
                <Text style={styles.impressions} numberOfLines={4}>
                    {getDiaryDetails(diary).map(formatDetail).join(t("a11y.listSeparator"))}
                </Text>
            )}
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    addButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 50,
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 8,
        paddingVertical: 10,
        borderRadius: Radius.capsule,
        backgroundColor: Colors.accentSoft,
    },
    addButtonText: {
        ...Type.headline,
        fontSize: 16,
        color: Colors.accent,
    },
    card: {
        gap: 10,
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 8,
        padding: SCREEN_MARGIN,
        borderRadius: Radius.card,
        backgroundColor: Colors.surface,
    },
    badgeRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    badge: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: Radius.capsule,
        backgroundColor: Colors.fill,
    },
    badgeText: {
        fontSize: 14,
        color: Colors.ink,
    },
    resortName: {
        fontSize: 14,
        color: Colors.inkSecondary,
    },
    impressions: {
        fontSize: 16,
        lineHeight: 24,
        color: Colors.ink,
    },
});
