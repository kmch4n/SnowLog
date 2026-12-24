import { useRouter } from "expo-router";
import { useCallback } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { ActivityHeatmap } from "@/components/dashboard/ActivityHeatmap";
import { RankedBars } from "@/components/dashboard/RankedBars";
import { SeasonRidgeline } from "@/components/dashboard/SeasonRidgeline";
import { SeasonSummary } from "@/components/dashboard/SeasonSummary";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group, GroupDivider } from "@/components/ui/Group";
import { PressableScale } from "@/components/ui/PressableScale";
import { VIDEO_ROW_DIVIDER_INSET, VideoCardCompact } from "@/components/VideoCardCompact";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN, Type } from "@/constants/theme";
import { useDashboard } from "@/hooks/useDashboard";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticSelection } from "@/services/hapticsService";
import type { FilterOptions } from "@/types";
import type { Season } from "@/types/dashboard";
import { endOfMonth, startOfMonth } from "@/utils/dateUtils";
import { buildSearchHref } from "@/utils/searchRouteParams";

/**
 * ダッシュボード画面
 * シーズン単位の滑走統計をビジュアル表示する
 */
export default function DashboardScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { stats, statsSeasonStartYear, isLoading, error, season, setSeason, availableSeasons } =
        useDashboard();

    const openSearch = useCallback(
        (filter: FilterOptions) => {
            router.push(buildSearchHref(filter));
        },
        [router]
    );

    const handleVideoPress = useCallback(
        (id: string) => {
            router.push(`/video/${id}`);
        },
        [router]
    );

    const handleResortPress = useCallback(
        (skiResortName: string) => {
            openSearch({
                skiResortName,
                dateFrom: season.dateFrom,
                dateTo: season.dateTo,
            });
        },
        [openSearch, season.dateFrom, season.dateTo]
    );

    const handleMonthPress = useCallback(
        (yearMonth: string) => {
            const [yearText, monthText] = yearMonth.split("-");
            const year = Number(yearText);
            const month = Number(monthText);
            if (!Number.isFinite(year) || !Number.isFinite(month)) {
                return;
            }

            openSearch({
                dateFrom: startOfMonth(year, month),
                dateTo: endOfMonth(year, month),
            });
        },
        [openSearch]
    );

    const handleDayPress = useCallback(
        (dateKey: string) => {
            const [yearText, monthText, dayText] = dateKey.split("-");
            const year = Number(yearText);
            const month = Number(monthText);
            const day = Number(dayText);
            if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
                return;
            }

            const dateFrom = Math.floor(new Date(year, month - 1, day, 0, 0, 0, 0).getTime() / 1000);
            const dateTo = Math.floor(new Date(year, month - 1, day, 23, 59, 59, 999).getTime() / 1000);

            openSearch({ dateFrom, dateTo });
        },
        [openSearch]
    );

    // 選択中のシーズンの統計がまだ無いときだけ読み込み表示にする。タブに戻ったときの
    // 同じシーズンの再取得で中身を消すと、スクロール位置が先頭に戻ってしまう
    const hasStatsForSeason = stats !== null && statsSeasonStartYear === season.startYear;
    const showSpinner = isLoading && !hasStatsForSeason;
    const isEmpty = !stats || stats.summary.totalVideoCount === 0;

    return (
        <ScrollView
            style={styles.container}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            {/* シーズン切替。空のシーズンや読み込み失敗のときも出す。消すと別のシーズンへ戻れない */}
            <SeasonSelector
                seasons={availableSeasons}
                selected={season}
                onSelect={setSeason}
            />

            {showSpinner ? (
                <View style={styles.centeredState}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                </View>
            ) : error ? (
                <EmptyState
                    icon={IconNames.warning}
                    title={t("dashboard.loadFailed")}
                    body={error}
                    placement="top"
                />
            ) : isEmpty ? (
                <EmptyState
                    icon={IconNames.chart}
                    title={t("dashboard.empty")}
                    body={t("dashboard.emptySeason", { season: season.label })}
                    placement="top"
                />
            ) : (
                <>
                    <SeasonRidgeline
                        days={stats.heatmapDays}
                        months={stats.monthlyTrend}
                        season={season}
                        onMonthPress={handleMonthPress}
                    />

                    <SeasonSummary summary={stats.summary} />

                    {/* スキー場ランキング */}
                    <Group title={t("dashboard.resortRanking")} flush>
                        <RankedBars
                            items={stats.resortRanking.map((r) => ({
                                label: r.skiResortName,
                                value: r.visitDays,
                                unit: t("dashboard.unitDays", { count: r.visitDays }),
                                valueText: t("a11y.skiDays", { count: r.visitDays }),
                                detail: t("dashboard.videoCountShort", { count: r.videoCount }),
                            }))}
                            maxItems={5}
                            onItemPress={(item) => handleResortPress(item.label)}
                        />
                    </Group>

                    {/* テクニック分布 */}
                    <Group title={t("dashboard.techniqueBreakdown")} flush>
                        <RankedBars
                            items={stats.techniqueDistribution.map((item) => ({
                                label: item.name,
                                value: item.count,
                                unit: t("dashboard.unitVideos", { count: item.count }),
                                valueText: t("a11y.videoCount", { count: item.count }),
                            }))}
                            maxItems={7}
                        />
                    </Group>

                    {/* アクティビティヒートマップ */}
                    <Group title={t("dashboard.heatmap")}>
                        <ActivityHeatmap
                            days={stats.heatmapDays}
                            season={season}
                            onDayPress={(day) => handleDayPress(day.dateKey)}
                        />
                    </Group>

                    {/* 最近の動画 */}
                    {stats.recentVideos.length > 0 && (
                        <Group
                            title={t("dashboard.recentVideos")}
                            flush
                            accessory={
                                <PressableScale
                                    // Search keeps its last filter, so name the one wanted here (#115)
                                    onPress={() =>
                                        openSearch({ dateFrom: season.dateFrom, dateTo: season.dateTo })
                                    }
                                    hitSlop={12}
                                    accessibilityRole="button"
                                >
                                    <Text style={styles.seeMore}>{t("dashboard.seeMore")}</Text>
                                </PressableScale>
                            }
                        >
                            {stats.recentVideos.map((video, index) => (
                                <View key={video.id}>
                                    {index > 0 && <GroupDivider inset={VIDEO_ROW_DIVIDER_INSET} />}
                                    <VideoCardCompact
                                        video={video}
                                        onPress={() => handleVideoPress(video.id)}
                                        showResort
                                    />
                                </View>
                            ))}
                        </Group>
                    )}
                </>
            )}
        </ScrollView>
    );
}

// --- シーズンセレクター ---

interface SeasonSelectorProps {
    seasons: Season[];
    selected: Season;
    onSelect: (season: Season) => void;
}

function SeasonSelector({ seasons, selected, onSelect }: SeasonSelectorProps) {
    if (seasons.length <= 1) return null;

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.seasonRow}
            style={styles.seasonScroll}
        >
            {seasons.map((s) => (
                <Chip
                    key={s.startYear}
                    label={s.label}
                    isSelected={s.startYear === selected.startYear}
                    onPress={() => {
                        hapticSelection();
                        onSelect(s);
                    }}
                />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    content: {
        flexGrow: 1,
        paddingTop: 8,
        paddingBottom: 32,
    },
    centeredState: {
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingVertical: 48,
    },
    seasonScroll: {
        // 横スクロールの ScrollView は既定で flexGrow: 1。content が flexGrow なので、
        // 0 にしないと空のシーズンでチップが縦に引き伸ばされる
        flexGrow: 0,
        marginBottom: 4,
    },
    seasonRow: {
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 4,
        gap: 8,
    },
    seeMore: {
        ...Type.callout,
        color: Colors.accent,
    },
});
