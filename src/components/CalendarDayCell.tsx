import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { Thumbnail } from "@/components/ui/Thumbnail";
import { Colors } from "@/constants/colors";
import { THUMBNAIL_MISSING_SENTINEL } from "@/services/thumbnailService";
import { useTranslation } from "@/i18n/useTranslation";
import type { CalendarViewMode, DayInfo } from "@/types";
import { describeDateKey } from "@/utils/dateUtils";

interface CalendarDayCellProps {
    day: number | null;
    dateKey: string;
    isToday: boolean;
    isSelected: boolean;
    dayInfo: DayInfo | undefined;
    viewMode: CalendarViewMode;
    onPress: (day: number) => void;
    isWeekend: boolean;
    isSunday: boolean;
    /** 週表示で曜日ラベルを表示するために使用 */
    dayLabel?: string;
}

/**
 * カレンダーの日付セル（月表示・週表示の両方で使用）
 * 滑った日はその日の映像で埋まる。選択は枠、今日はアルペングロー、日記は小さな印
 * 月表示: 映像 + 日番号
 * 週表示: 曜日ラベル + 縦長の映像 + 日番号 + 本数、下にスキー場名
 */
export function CalendarDayCell({
    day,
    dateKey,
    isToday,
    isSelected,
    dayInfo,
    viewMode,
    onPress,
    isWeekend,
    isSunday,
    dayLabel,
}: CalendarDayCellProps) {
    const { t, locale } = useTranslation();
    const isWeek = viewMode === "week";

    if (day === null) {
        return <View style={styles.cell} />;
    }

    const videoCount = dayInfo?.videoCount ?? 0;
    const hasVideos = videoCount > 0;
    const hasImage =
        hasVideos
        && dayInfo?.thumbnailUri != null
        && dayInfo.thumbnailUri !== THUMBNAIL_MISSING_SENTINEL;

    const weekdayColor = isSunday
        ? Colors.danger
        : isWeekend
            ? Colors.accent
            : Colors.ink;
    const numberColor = hasImage ? Colors.onMedia : isToday ? Colors.alpenglow : weekdayColor;

    // 日付・本数・日記の有無を読み上げる。サムネイルと印は文字を持たない
    const accessibilityLabel = [
        describeDateKey(dateKey, locale),
        hasVideos ? t("a11y.videoCount", { count: videoCount }) : null,
        dayInfo?.hasDiary ? t("a11y.hasDiary") : null,
        isToday ? t("a11y.today") : null,
    ]
        .filter((part): part is string => part != null)
        .join(t("a11y.listSeparator"));

    const tileStyle = [styles.tile, isWeek ? styles.weekTile : styles.monthTile];
    const overlay = (
        <>
            <Text
                style={[
                    styles.number,
                    isWeek && styles.weekNumber,
                    (hasVideos || isToday) && styles.numberStrong,
                    { color: numberColor },
                ]}
                maxFontSizeMultiplier={1.3}
            >
                {day}
            </Text>
            {isWeek && hasVideos && (
                <Text
                    style={[styles.count, { color: hasImage ? Colors.onMedia : Colors.inkSecondary }]}
                    maxFontSizeMultiplier={1.2}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                >
                    {t("calendar.videoCountShort", { count: videoCount })}
                </Text>
            )}
            {dayInfo?.hasDiary && (
                <View
                    style={[
                        styles.diaryMark,
                        { backgroundColor: hasImage ? Colors.onMediaGold : Colors.gold },
                    ]}
                />
            )}
        </>
    );

    return (
        <PressableScale
            style={styles.cell}
            onPress={() => onPress(day)}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ selected: isSelected }}
        >
            {isWeek && dayLabel && (
                <Text style={[styles.weekday, { color: weekdayColor }]} maxFontSizeMultiplier={1.3}>
                    {dayLabel}
                </Text>
            )}
            <View
                style={[
                    styles.ring,
                    isToday && styles.ringToday,
                    isSelected && styles.ringSelected,
                ]}
            >
                {hasImage ? (
                    <Thumbnail uri={dayInfo.thumbnailUri!} recyclingKey={dateKey} style={tileStyle}>
                        <View style={styles.shade} />
                        {overlay}
                    </Thumbnail>
                ) : (
                    <View style={[tileStyle, hasVideos && styles.tileWithoutImage]}>{overlay}</View>
                )}
            </View>
            {isWeek && dayInfo?.resortNames[0] && (
                <Text style={styles.resort} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                    {dayInfo.resortNames[0]}
                </Text>
            )}
        </PressableScale>
    );
}

const RING = 2;
const RING_GAP = 2;
const TILE_RADIUS = 11;

const styles = StyleSheet.create({
    cell: {
        flex: 1,
    },
    // The ring keeps its space when invisible, so selecting a day moves nothing
    ring: {
        padding: RING_GAP,
        borderWidth: RING,
        borderColor: Colors.transparent,
        borderRadius: TILE_RADIUS + RING_GAP + RING,
    },
    ringToday: {
        borderColor: Colors.alpenglow,
    },
    ringSelected: {
        borderColor: Colors.accent,
    },
    tile: {
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: TILE_RADIUS,
    },
    monthTile: {
        height: 44,
    },
    weekTile: {
        height: 92,
    },
    tileWithoutImage: {
        backgroundColor: Colors.accentSoft,
    },
    shade: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: Colors.scrimSoft,
    },
    number: {
        fontSize: 16,
        fontVariant: ["tabular-nums"],
    },
    weekNumber: {
        fontSize: 20,
        fontWeight: "600",
    },
    numberStrong: {
        fontWeight: "700",
    },
    count: {
        fontSize: 12,
        fontWeight: "600",
    },
    diaryMark: {
        position: "absolute",
        bottom: 5,
        width: 14,
        height: 3,
        borderRadius: 2,
    },
    weekday: {
        textAlign: "center",
        fontSize: 13,
        fontWeight: "600",
        marginBottom: 4,
    },
    resort: {
        textAlign: "center",
        fontSize: 11,
        lineHeight: 14,
        color: Colors.inkSecondary,
        marginTop: 4,
    },
});
