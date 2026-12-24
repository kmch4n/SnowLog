import { useMemo } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import { NUMERAL_FONT, SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import type { HeatmapDay, MonthlyTrend, Season } from "@/types/dashboard";
import { buildSeasonRidge } from "@/utils/seasonRidge";

const CHART_HEIGHT = 190;
/** Room above the highest bar for its label */
const HEADROOM = 30;
const PLOT_HEIGHT = CHART_HEIGHT - HEADROOM;
const BAR_GAP = 2;

interface SeasonRidgelineProps {
    days: HeatmapDay[];
    months: MonthlyTrend[];
    season: Season;
    onMonthPress: (yearMonth: string) => void;
}

/**
 * The season as a mountain ridge: one bar per quarter-month in front of a
 * smoothed silhouette of the same counts, with the peak in alpenglow. The month
 * buttons under it are the accessible version of the chart.
 */
export function SeasonRidgeline({ days, months, season, onMonthPress }: SeasonRidgelineProps) {
    const { t, locale } = useTranslation();
    const { width } = useWindowDimensions();
    const ridge = useMemo(() => buildSeasonRidge(days, season), [days, season]);
    const step = width / ridge.counts.length;

    return (
        <View>
            <View style={styles.chart} aria-hidden importantForAccessibility="no-hide-descendants">
                <Silhouette values={ridge.silhouette} step={step} />
                {ridge.counts.map((count, i) => {
                    if (count === 0) return null;
                    return (
                        <View
                            key={i}
                            style={[
                                styles.bar,
                                {
                                    left: i * step + BAR_GAP / 2,
                                    width: step - BAR_GAP,
                                    height: Math.max((count / ridge.max) * PLOT_HEIGHT, 4),
                                },
                                i === ridge.peakIndex && styles.peakBar,
                            ]}
                        />
                    );
                })}
                {ridge.peakIndex !== null && (
                    <Text
                        maxFontSizeMultiplier={1.2}
                        style={[
                            styles.peakLabel,
                            {
                                left: Math.min(
                                    Math.max((ridge.peakIndex + 0.5) * step - PEAK_LABEL_WIDTH / 2, 8),
                                    width - PEAK_LABEL_WIDTH - 8
                                ),
                            },
                        ]}
                    >
                        {t("dashboard.videoCountShort", { count: ridge.max })}
                    </Text>
                )}
            </View>

            <View style={styles.months}>
                {months.map((item) => {
                    const month = formatMonthLabel(item.yearMonth, locale);
                    return (
                        <PressableScale
                            key={item.yearMonth}
                            style={styles.month}
                            onPress={() => onMonthPress(item.yearMonth)}
                            accessibilityRole="button"
                            accessibilityLabel={[
                                month,
                                t("a11y.videoCount", { count: item.videoCount }),
                                t("a11y.skiDays", { count: item.skiDays }),
                            ].join(t("a11y.listSeparator"))}
                        >
                            <Text
                                style={[styles.days, item.skiDays === 0 && styles.daysNone]}
                                maxFontSizeMultiplier={1.2}
                            >
                                {item.skiDays}
                            </Text>
                            <Text
                                style={styles.monthLabel}
                                numberOfLines={1}
                                maxFontSizeMultiplier={1.15}
                            >
                                {month}
                            </Text>
                        </PressableScale>
                    );
                })}
            </View>

            <Text style={styles.legend}>{t("dashboard.ridgeLegend")}</Text>
        </View>
    );
}

/** Straight segments between neighbouring values, drawn as slanted columns. */
function Silhouette({ values, step }: { values: number[]; step: number }) {
    // The ridge starts and ends at the ground, half a step outside the bars
    const points = [0, ...values, 0];
    return points.slice(1).map((value, i) => {
        const from = points[i] * PLOT_HEIGHT;
        const to = value * PLOT_HEIGHT;
        if (from === 0 && to === 0) return null;
        const drop = Math.abs(to - from);
        return (
            <View
                key={i}
                style={[
                    styles.slope,
                    {
                        left: (i - 0.5) * step,
                        // Neighbours overlap by a hair so no seam shows between them
                        width: step + 0.6,
                        // The slanted lower edge ends below the clipped ground line
                        height: (from + to) / 2 + drop,
                        bottom: -drop,
                        transform: [{ skewY: `${Math.atan2(from - to, step)}rad` }],
                    },
                ]}
            />
        );
    });
}

function formatMonthLabel(yearMonth: string, locale: "ja" | "en"): string {
    const month = Number(yearMonth.split("-")[1]);
    if (!Number.isFinite(month)) return yearMonth;
    if (locale === "ja") return `${month}月`;
    return new Date(2000, month - 1, 1).toLocaleString("en-US", { month: "short" });
}

const PEAK_LABEL_WIDTH = 72;

const styles = StyleSheet.create({
    chart: {
        height: CHART_HEIGHT,
        overflow: "hidden",
        borderBottomWidth: 1,
        borderBottomColor: Colors.hairline,
    },
    slope: {
        position: "absolute",
        backgroundColor: Colors.ridgeFar,
    },
    bar: {
        position: "absolute",
        bottom: 0,
        borderTopLeftRadius: 3,
        borderTopRightRadius: 3,
        backgroundColor: Colors.ridgeNear,
    },
    peakBar: {
        backgroundColor: Colors.alpenglow,
    },
    peakLabel: {
        position: "absolute",
        top: 6,
        width: PEAK_LABEL_WIDTH,
        textAlign: "center",
        fontSize: 14,
        fontWeight: "700",
        color: Colors.ink,
    },
    months: {
        flexDirection: "row",
    },
    month: {
        flex: 1,
        minHeight: 56,
        alignItems: "center",
        justifyContent: "center",
        gap: 1,
    },
    days: {
        fontFamily: NUMERAL_FONT,
        fontSize: 19,
        color: Colors.ink,
    },
    daysNone: {
        color: Colors.inkTertiary,
    },
    monthLabel: {
        fontSize: 11,
        color: Colors.inkSecondary,
    },
    legend: {
        fontSize: 13,
        lineHeight: 18,
        color: Colors.inkSecondary,
        paddingHorizontal: SCREEN_MARGIN + 4,
    },
});
