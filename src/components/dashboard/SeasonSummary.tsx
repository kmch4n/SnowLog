import { StyleSheet, Text, View } from "react-native";

import { Colors } from "@/constants/colors";
import { NUMERAL_FONT, SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import type { DashboardSummary } from "@/types/dashboard";
import { formatDurationHM } from "@/utils/dateUtils";

interface SeasonSummaryProps {
    summary: DashboardSummary;
}

/** Season totals set straight on the background, like results on a start list. */
export function SeasonSummary({ summary }: SeasonSummaryProps) {
    const { t, locale } = useTranslation();
    return (
        <View style={styles.container}>
            <View style={styles.row}>
                <Figure value={summary.totalSkiDays} label={t("dashboard.summary.skiDays")} />
                <Figure value={summary.totalVideoCount} label={t("dashboard.summary.videos")} />
                <Figure value={summary.uniqueResortCount} label={t("dashboard.summary.resorts")} />
            </View>
            <View style={styles.duration} accessible>
                <Text style={styles.durationLabel}>{t("dashboard.summary.duration")}</Text>
                {/* Contains letters, so it stays in the system face */}
                <Text style={styles.durationValue}>
                    {formatDurationHM(summary.totalDurationSeconds, locale)}
                </Text>
            </View>
        </View>
    );
}

function Figure({ value, label }: { value: number; label: string }) {
    return (
        <View style={styles.figure} accessible>
            <Text
                style={styles.value}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.2}
            >
                {value}
            </Text>
            <Text style={styles.label} maxFontSizeMultiplier={1.5}>
                {label}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: SCREEN_MARGIN + 4,
        paddingTop: 28,
        paddingBottom: 32,
        gap: 18,
    },
    row: {
        flexDirection: "row",
        gap: 12,
    },
    figure: {
        flex: 1,
    },
    value: {
        fontFamily: NUMERAL_FONT,
        fontSize: 54,
        lineHeight: 58,
        color: Colors.ink,
    },
    label: {
        fontSize: 13,
        color: Colors.inkSecondary,
    },
    duration: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 8,
        paddingTop: 14,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: Colors.hairline,
    },
    durationLabel: {
        fontSize: 15,
        color: Colors.inkSecondary,
    },
    durationValue: {
        fontSize: 20,
        fontWeight: "700",
        color: Colors.ink,
    },
});
