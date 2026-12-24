import { useRef } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Colors } from "../../constants/colors";
import { useTranslation } from "../../i18n/useTranslation";
import type { HeatmapDay, Season } from "../../types/dashboard";
import { describeDateKey } from "../../utils/dateUtils";

interface ActivityHeatmapProps {
    days: HeatmapDay[];
    season: Season;
    onDayPress?: (day: HeatmapDay) => void;
}

const DAY_LABELS = {
    ja: ["月", "火", "水", "木", "金", "土", "日"],
    en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};
const LABEL_WIDTH = 30;
/** The season scrolls sideways instead of shrinking the days to unusable dots. */
const CELL_SIZE = 20;
const CELL_GAP = 4;
const PITCH = CELL_SIZE + CELL_GAP;

function formatMonthLabel(month: number, locale: "ja" | "en"): string {
    if (locale === "ja") return `${month}月`;
    return new Date(2000, month - 1, 1).toLocaleString("en-US", { month: "short" });
}

/** 色の強度を算出（0=空、1、2、3本以上） */
function getColor(count: number): string {
    return Colors.heat[Math.min(count, Colors.heat.length - 1)];
}

/** GitHub風アクティビティヒートマップ */
export function ActivityHeatmap({ days, season, onDayPress }: ActivityHeatmapProps) {
    const { t, locale } = useTranslation();
    const scrollRef = useRef<ScrollView>(null);

    // シーズン開始日（10月1日）から終了日（9月30日）までの全日付を生成
    const startDate = new Date(season.dateFrom * 1000);
    // 週の開始を月曜日に揃える
    const startDay = startDate.getDay(); // 0=日, 1=月, ...
    const mondayOffset = startDay === 0 ? -6 : 1 - startDay;
    const gridStart = new Date(startDate);
    gridStart.setDate(gridStart.getDate() + mondayOffset);

    const endDate = new Date(season.dateTo * 1000);

    // 週数を計算
    const totalDays = Math.ceil(
        (endDate.getTime() - gridStart.getTime()) / (1000 * 60 * 60 * 24)
    );
    const totalWeeks = Math.ceil(totalDays / 7);

    const gridWidth = totalWeeks * PITCH;
    const gridHeight = 7 * PITCH;

    // 日付→カウント のルックアップ
    const dayMap = new Map(days.map((d) => [d.dateKey, d.count]));

    // 月境界ラベル
    const monthLabels: { x: number; label: string }[] = [];
    let lastMonth = -1;

    // セルデータを生成
    const cells: { x: number; y: number; count: number; dateKey: string }[] = [];
    const cursor = new Date(gridStart);
    for (let week = 0; week < totalWeeks; week++) {
        for (let dow = 0; dow < 7; dow++) {
            if (cursor > endDate && cursor > startDate) {
                // シーズン範囲外はスキップ
            } else if (cursor >= startDate && cursor <= endDate) {
                const dk = formatDateKey(cursor);
                cells.push({
                    x: week * PITCH,
                    y: dow * PITCH,
                    count: dayMap.get(dk) ?? 0,
                    dateKey: dk,
                });

                // 月境界ラベル
                const month = cursor.getMonth();
                if (month !== lastMonth && dow === 0) {
                    lastMonth = month;
                    monthLabels.push({
                        x: week * PITCH,
                        label: formatMonthLabel(cursor.getMonth() + 1, locale),
                    });
                }
            }
            cursor.setDate(cursor.getDate() + 1);
        }
    }

    // 10月始まりなので、最初に滑った週の 1 つ前から見せる
    const firstActive = cells.find((cell) => cell.count > 0);
    const initialX = firstActive ? Math.max(firstActive.x - PITCH, 0) : 0;

    return (
        <View>
            <View style={styles.body}>
                {/* 曜日ラベルはスクロールしても残す */}
                <View style={styles.dayLabels}>
                    {DAY_LABELS[locale].map((label) => (
                        <View key={label} style={styles.dayLabelCell}>
                            <Text style={styles.dayLabelText} maxFontSizeMultiplier={1.2}>
                                {label}
                            </Text>
                        </View>
                    ))}
                </View>
                <ScrollView
                    ref={scrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    onContentSizeChange={() =>
                        scrollRef.current?.scrollTo({ x: initialX, animated: false })
                    }
                >
                    <View>
                        <View style={styles.monthRow}>
                            {monthLabels.map((ml) => (
                                <Text
                                    key={`${ml.label}-${ml.x}`}
                                    style={[styles.monthLabel, { left: ml.x }]}
                                    maxFontSizeMultiplier={1.3}
                                >
                                    {ml.label}
                                </Text>
                            ))}
                        </View>
                        <View style={{ width: gridWidth, height: gridHeight }}>
                            {cells.map((cell) => (
                                <TouchableOpacity
                                    key={`${cell.x}-${cell.y}`}
                                    activeOpacity={0.8}
                                    disabled={onDayPress == null || cell.count === 0}
                                    onPress={() => onDayPress?.({ dateKey: cell.dateKey, count: cell.count })}
                                    // 動画の無い日は 300 を超える。読み上げの対象から外す
                                    accessible={cell.count > 0}
                                    accessibilityRole="button"
                                    accessibilityLabel={[
                                        describeDateKey(cell.dateKey, locale),
                                        t("a11y.videoCount", { count: cell.count }),
                                    ].join(t("a11y.listSeparator"))}
                                    style={[
                                        styles.cell,
                                        {
                                            left: cell.x,
                                            top: cell.y,
                                            backgroundColor: getColor(cell.count),
                                        },
                                    ]}
                                />
                            ))}
                        </View>
                    </View>
                </ScrollView>
            </View>

            {/* 凡例 */}
            <View style={styles.legendRow}>
                <Text style={styles.legendText}>{t("dashboard.heatmapLess")}</Text>
                {[0, 1, 2, 3].map((level) => (
                    <View
                        key={level}
                        style={[
                            styles.legendCell,
                            { backgroundColor: getColor(level) },
                        ]}
                    />
                ))}
                <Text style={styles.legendText}>{t("dashboard.heatmapMore")}</Text>
            </View>
        </View>
    );
}

/** Date を "YYYY-MM-DD" に変換 */
function formatDateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

const MONTH_ROW_HEIGHT = 22;

const styles = StyleSheet.create({
    body: {
        flexDirection: "row",
    },
    monthRow: {
        height: MONTH_ROW_HEIGHT,
    },
    monthLabel: {
        position: "absolute",
        fontSize: 12,
        color: Colors.inkSecondary,
    },
    cell: {
        position: "absolute",
        width: CELL_SIZE,
        height: CELL_SIZE,
        borderRadius: 5,
    },
    dayLabels: {
        width: LABEL_WIDTH,
        paddingTop: MONTH_ROW_HEIGHT,
    },
    dayLabelCell: {
        height: PITCH,
        paddingBottom: CELL_GAP,
        justifyContent: "center",
    },
    dayLabelText: {
        fontSize: 11,
        color: Colors.inkTertiary,
    },
    legendRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 5,
        marginTop: 10,
    },
    legendText: {
        fontSize: 12,
        color: Colors.inkSecondary,
    },
    legendCell: {
        width: 12,
        height: 12,
        borderRadius: 3,
    },
});
