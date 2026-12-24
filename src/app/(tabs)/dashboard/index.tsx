import { useRouter } from "expo-router";
import { useCallback } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import { Colors } from "@/constants/colors";
import { ActivityHeatmap } from "@/components/dashboard/ActivityHeatmap";
import { DashboardSection } from "@/components/dashboard/DashboardSection";
import { HorizontalBarChart } from "@/components/dashboard/HorizontalBarChart";
import { MonthlyBarChart } from "@/components/dashboard/MonthlyBarChart";
import { SummaryCards } from "@/components/dashboard/SummaryCards";
import { VideoCardCompact } from "@/components/VideoCardCompact";
import { useDashboard } from "@/hooks/useDashboard";
import { useTranslation } from "@/i18n/useTranslation";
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
                    <ActivityIndicator size="large" color={Colors.alpineBlue} />
                </View>
            ) : error ? (
                <View style={styles.centeredState}>
                    <Text style={styles.emptyIcon}>⚠️</Text>
                    <Text style={styles.emptyTitle}>{t("dashboard.loadFailed")}</Text>
                    <Text style={styles.emptyText}>{error}</Text>
                </View>
            ) : isEmpty ? (
                <View style={styles.centeredState}>
                    <Text style={styles.emptyIcon}>📊</Text>
                    <Text style={styles.emptyTitle}>{t("dashboard.empty")}</Text>
                    <Text style={styles.emptyText}>
                        {t("dashboard.emptySeason", { season: season.label })}
                    </Text>
                </View>
            ) : (
                <>
                    {/* サマリーカード */}
                    <SummaryCards summary={stats.summary} />

                    {/* スキー場ランキング */}
                    <DashboardSection title={t("dashboard.resortRanking")}>
                        <HorizontalBarChart
                            data={stats.resortRanking.map((r) => ({
                                label: r.skiResortName,
                                value: r.visitDays,
                                subLabel: t("dashboard.videoCountShort", { count: r.videoCount }),
                            }))}
                            maxItems={5}
                            barColor={Colors.alpineBlue}
                            onItemPress={(item) => handleResortPress(item.label)}
                        />
                    </DashboardSection>

                    {/* テクニック分布 */}
                    <DashboardSection title={t("dashboard.techniqueBreakdown")}>
                        <HorizontalBarChart
                            data={stats.techniqueDistribution.map((t) => ({
                                label: t.name,
                                value: t.count,
                            }))}
                            maxItems={7}
                            barColor={Colors.morningGold}
                        />
                    </DashboardSection>

                    {/* 月別トレンド */}
                    <DashboardSection title={t("dashboard.monthlyTrend")}>
                        <MonthlyBarChart
                            data={stats.monthlyTrend}
                            onBarPress={(item) => handleMonthPress(item.yearMonth)}
                        />
                    </DashboardSection>

                    {/* アクティビティヒートマップ */}
                    <DashboardSection title={t("dashboard.heatmap")}>
                        <ActivityHeatmap
                            days={stats.heatmapDays}
                            season={season}
                            onDayPress={(day) => handleDayPress(day.dateKey)}
                        />
                    </DashboardSection>

                    {/* 最近の動画 */}
                    {stats.recentVideos.length > 0 && (
                        <DashboardSection
                            title={t("dashboard.recentVideos")}
                            rightAction={{
                                label: t("dashboard.seeMore"),
                                // Search keeps its last filter, so name the one wanted here (#115)
                                onPress: () =>
                                    openSearch({ dateFrom: season.dateFrom, dateTo: season.dateTo }),
                            }}
                        >
                            {stats.recentVideos.map((video) => (
                                <VideoCardCompact
                                    key={video.id}
                                    video={video}
                                    onPress={() => handleVideoPress(video.id)}
                                    showResort
                                />
                            ))}
                        </DashboardSection>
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
            {seasons.map((s) => {
                const isActive = s.startYear === selected.startYear;
                return (
                    <TouchableOpacity
                        key={s.startYear}
                        style={[styles.seasonChip, isActive && styles.seasonChipActive]}
                        onPress={() => onSelect(s)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                    >
                        <Text
                            style={[
                                styles.seasonText,
                                isActive && styles.seasonTextActive,
                            ]}
                        >
                            {s.label}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.glacierWhite,
    },
    content: {
        flexGrow: 1,
        paddingTop: 12,
        paddingBottom: 32,
    },
    centeredState: {
        flexGrow: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 32,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: 12,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: Colors.textPrimary,
        marginBottom: 8,
    },
    emptyText: {
        fontSize: 14,
        color: Colors.textSecondary,
        textAlign: "center",
        lineHeight: 20,
    },
    seasonScroll: {
        // 横スクロールの ScrollView は既定で flexGrow: 1。content が flexGrow なので、
        // 0 にしないと空のシーズンでチップが縦に引き伸ばされる
        flexGrow: 0,
        marginBottom: 12,
    },
    seasonRow: {
        paddingHorizontal: 16,
        gap: 8,
    },
    seasonChip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: Colors.frostGray,
    },
    seasonChipActive: {
        backgroundColor: Colors.alpineBlue,
    },
    seasonText: {
        fontSize: 14,
        fontWeight: "600",
        color: Colors.textSecondary,
    },
    seasonTextActive: {
        color: Colors.headerText,
    },
});
