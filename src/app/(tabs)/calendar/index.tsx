import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
    FlatList,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
    FadeIn,
    FadeOut,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";

import { CalendarMonthGrid } from "@/components/CalendarMonthGrid";
import { CalendarWeekStrip } from "@/components/CalendarWeekStrip";
import { DiaryCard } from "@/components/DiaryCard";
import { DiaryEditModal } from "@/components/DiaryEditModal";
import { GroupDivider } from "@/components/ui/Group";
import { Icon } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SPRING_MOMENTUM } from "@/constants/motion";
import { MIN_TOUCH, Radius, SCREEN_MARGIN, Type } from "@/constants/theme";
import { hapticLight } from "@/services/hapticsService";
import { VIDEO_ROW_DIVIDER_INSET, VideoCardCompact } from "@/components/VideoCardCompact";
import { useCalendarEnhanced } from "@/hooks/useCalendarEnhanced";
import { useDiaryEntry } from "@/hooks/useDiaryEntry";
import { useTranslation } from "@/i18n/useTranslation";

function formatMonthTitle(year: number, month: number, locale: "ja" | "en"): string {
    if (locale === "ja") return `${year}年 ${month}月`;
    return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
    });
}

function formatPanelTitle(month: number, day: number, locale: "ja" | "en"): string {
    if (locale === "ja") return `${month}月${day}日`;
    return new Date(2000, month - 1, day).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
    });
}

/**
 * カレンダー画面
 * 月次/週次カレンダーで動画の撮影日を確認し、日付タップで当日の動画一覧を表示する
 */
// 月↔週スワイプ切替のコミット判定しきい値
const VIEW_TOGGLE_VELOCITY_COMMIT = 300; // px/s
const VIEW_TOGGLE_DISTANCE_COMMIT = 60; // px

/** 境界に近づくほど追従を減衰させる（ハードストップさせない） */
function rubberband(value: number, dimension: number, constant = 0.55): number {
    "worklet";
    return (value * dimension * constant) / (dimension + constant * Math.abs(value));
}

export default function CalendarScreen() {
    const router = useRouter();
    const { t, locale } = useTranslation();
    const {
        year,
        month,
        selectedDay,
        setSelectedDay,
        viewMode,
        toggleViewMode,
        weekStartDay,
        dayInfoMap,
        todayKey,
        prevMonth,
        nextMonth,
        weekDates,
        weekTitle,
        prevWeek,
        nextWeek,
        selectedDateVideos,
        periodVideos,
        selectedDateKey,
        refreshDiaryKeys,
    } = useCalendarEnhanced();

    const { diary, save: saveDiary, remove: removeDiary, refresh: refreshDiary } = useDiaryEntry(selectedDateKey);
    const [diaryModalVisible, setDiaryModalVisible] = useState(false);

    const handleVideoPress = useCallback(
        (id: string) => {
            router.push(`/video/${id}`);
        },
        [router]
    );

    const handleDiaryClose = useCallback(() => {
        setDiaryModalVisible(false);
        refreshDiary();
        refreshDiaryKeys();
    }, [refreshDiary, refreshDiaryKeys]);

    const isMonthView = viewMode === "month";

    // --- 月↔週スワイプ切替（月表示: 上スワイプで週へ / 週表示: 下スワイプで月へ） ---

    const dragY = useSharedValue(0);

    const commitViewToggle = useCallback(() => {
        hapticLight();
        toggleViewMode();
    }, [toggleViewMode]);

    const viewTogglePan = useMemo(
        () =>
            Gesture.Pan()
                // 縦方向の意図が明確になってから activate する（日付タップと共存させる）
                .activeOffsetY([-12, 12])
                .onChange((e) => {
                    const inDirection = isMonthView
                        ? e.translationY < 0
                        : e.translationY > 0;
                    // 有効方向はヒントとして追従、逆方向は強めに抵抗する
                    dragY.value = rubberband(e.translationY, inDirection ? 160 : 48);
                })
                .onEnd((e) => {
                    const shouldCommit = isMonthView
                        ? e.velocityY < -VIEW_TOGGLE_VELOCITY_COMMIT ||
                          e.translationY < -VIEW_TOGGLE_DISTANCE_COMMIT
                        : e.velocityY > VIEW_TOGGLE_VELOCITY_COMMIT ||
                          e.translationY > VIEW_TOGGLE_DISTANCE_COMMIT;
                    if (shouldCommit) {
                        runOnJS(commitViewToggle)();
                    }
                    // 指の velocity を引き継いで着地させる
                    dragY.value = withSpring(0, {
                        ...SPRING_MOMENTUM,
                        velocity: e.velocityY,
                    });
                }),
        [isMonthView, commitViewToggle, dragY]
    );

    const calendarDragStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: dragY.value }],
        opacity: 1 - Math.min(Math.abs(dragY.value) / 240, 0.35),
    }));

    // 選択日のパネルタイトル
    const panelTitle = selectedDay !== null
        ? isMonthView
            ? formatPanelTitle(month, selectedDay, locale)
            : (() => {
                const d = weekDates.find((wd) => wd.getDate() === selectedDay);
                return d ? formatPanelTitle(d.getMonth() + 1, d.getDate(), locale) : "";
            })()
        : "";

    const listHeader = useMemo(() => (
        <>
            {/* 期間の移動。見出しをタップすると月と週が切り替わる */}
            <View style={styles.navRow}>
                <PressableScale
                    style={styles.navTitle}
                    onPress={toggleViewMode}
                    accessibilityRole="button"
                >
                    <Text style={styles.monthTitle}>
                        {isMonthView
                            ? formatMonthTitle(year, month, locale)
                            : weekTitle}
                    </Text>
                    <Text style={styles.viewModeHint}>
                        {isMonthView
                            ? t("calendar.switchToWeek")
                            : t("calendar.switchToMonth")}
                    </Text>
                </PressableScale>

                <PressableScale
                    style={styles.navButton}
                    onPress={isMonthView ? prevMonth : prevWeek}
                    accessibilityRole="button"
                    accessibilityLabel={t("calendar.previousPeriod")}
                >
                    <Icon
                        name={IconNames.chevronLeft}
                        size={18}
                        color={Colors.accent}
                        weight="semibold"
                        fallback="‹"
                    />
                </PressableScale>
                <PressableScale
                    style={styles.navButton}
                    onPress={isMonthView ? nextMonth : nextWeek}
                    accessibilityRole="button"
                    accessibilityLabel={t("calendar.nextPeriod")}
                >
                    <Icon
                        name={IconNames.chevronRight}
                        size={18}
                        color={Colors.accent}
                        weight="semibold"
                        fallback="›"
                    />
                </PressableScale>
            </View>

            {/* カレンダーグリッド（ビュー切替アニメーション + スワイプ切替付き） */}
            <View style={styles.calendarContainer}>
                <GestureDetector gesture={viewTogglePan}>
                    <Animated.View style={calendarDragStyle}>
                        {isMonthView ? (
                            <Animated.View
                                key="month"
                                entering={FadeIn.duration(200)}
                                exiting={FadeOut.duration(150)}
                            >
                                <CalendarMonthGrid
                                    year={year}
                                    month={month}
                                    selectedDay={selectedDay}
                                    dayInfoMap={dayInfoMap}
                                    todayKey={todayKey}
                                    weekStartDay={weekStartDay}
                                    onSelectDay={setSelectedDay}
                                />
                            </Animated.View>
                        ) : (
                            <Animated.View
                                key="week"
                                entering={FadeIn.duration(200)}
                                exiting={FadeOut.duration(150)}
                            >
                                <CalendarWeekStrip
                                    weekDates={weekDates}
                                    selectedDay={selectedDay}
                                    dayInfoMap={dayInfoMap}
                                    todayKey={todayKey}
                                    weekStartDay={weekStartDay}
                                    onSelectDay={setSelectedDay}
                                />
                            </Animated.View>
                        )}
                    </Animated.View>
                </GestureDetector>
            </View>

            {/* 選択日のヘッダー + 日記カード */}
            {selectedDay !== null && (
                <>
                    <View style={styles.panelHeader}>
                        <Text style={styles.panelTitle}>{panelTitle}</Text>
                        <Text style={styles.panelCount}>
                            {t("calendar.videoCount", { count: selectedDateVideos.length })}
                        </Text>
                    </View>
                    <DiaryCard
                        diary={diary}
                        onPress={() => setDiaryModalVisible(true)}
                    />
                </>
            )}

            {/* 日付を選んでいないときは、表示中の期間の動画を並べる */}
            {selectedDay === null && periodVideos.length > 0 && (
                <View style={styles.panelHeader}>
                    <Text style={styles.panelTitle}>
                        {isMonthView ? t("calendar.monthVideos") : t("calendar.weekVideos")}
                    </Text>
                    <Text style={styles.panelCount}>
                        {t("calendar.videoCount", { count: periodVideos.length })}
                    </Text>
                </View>
            )}
        </>
    ), [
        isMonthView, year, month, selectedDay, dayInfoMap, todayKey, weekStartDay,
        weekDates, weekTitle, panelTitle, selectedDateVideos.length, periodVideos.length, diary,
        prevMonth, nextMonth, prevWeek, nextWeek, toggleViewMode, setSelectedDay,
        viewTogglePan, calendarDragStyle,
        t, locale,
    ]);

    return (
        <>
            {/* The list is the root view, so the large title collapses as it scrolls */}
            <FlatList
                style={styles.container}
                contentInsetAdjustmentBehavior="automatic"
                data={selectedDay !== null ? selectedDateVideos : periodVideos}
                keyExtractor={(item) => item.id}
                ListHeaderComponent={listHeader}
                renderItem={({ item }) => (
                    <VideoCardCompact
                        video={item}
                        onPress={() => handleVideoPress(item.id)}
                        showResort
                    />
                )}
                ItemSeparatorComponent={() => <GroupDivider inset={VIDEO_ROW_DIVIDER_INSET} />}
                ListEmptyComponent={
                    selectedDay !== null ? (
                        <Text style={styles.panelEmpty}>{t("calendar.empty")}</Text>
                    ) : null
                }
                contentContainerStyle={styles.listContent}
            />

            {/* Diary edit modal */}
            {selectedDateKey != null && (
                <DiaryEditModal
                    visible={diaryModalVisible}
                    dateKey={selectedDateKey}
                    diary={diary}
                    onSave={saveDiary}
                    onDelete={removeDiary}
                    onClose={handleDiaryClose}
                />
            )}
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    navRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: SCREEN_MARGIN,
        paddingTop: 4,
        paddingBottom: 12,
    },
    navTitle: {
        flex: 1,
        minHeight: MIN_TOUCH,
        justifyContent: "center",
        paddingLeft: 4,
    },
    navButton: {
        width: MIN_TOUCH,
        height: MIN_TOUCH,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: Radius.capsule,
        backgroundColor: Colors.fill,
    },
    monthTitle: {
        ...Type.title,
        color: Colors.ink,
    },
    viewModeHint: {
        fontSize: 13,
        color: Colors.inkSecondary,
        marginTop: 1,
    },
    calendarContainer: {
        paddingBottom: 12,
    },
    listContent: {
        flexGrow: 1,
        paddingBottom: 32,
    },
    panelHeader: {
        flexDirection: "row",
        alignItems: "baseline",
        paddingHorizontal: SCREEN_MARGIN + 4,
        paddingTop: 12,
        paddingBottom: 10,
    },
    panelTitle: {
        ...Type.title,
        flex: 1,
        color: Colors.ink,
    },
    panelCount: {
        ...Type.callout,
        color: Colors.inkSecondary,
    },
    panelEmpty: {
        fontSize: 15,
        color: Colors.inkSecondary,
        textAlign: "center",
        paddingVertical: 24,
    },
});
