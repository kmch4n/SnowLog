import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import {
    Alert,
    InteractionManager,
    Platform,
    RefreshControl,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BulkActionToolbar } from "@/components/BulkActionToolbar";
import { LibraryHero } from "@/components/library/LibraryHero";
import type { VideoCardActions } from "@/components/library/VideoCardFrame";
import { VideoTile } from "@/components/library/VideoTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { headerActionOptions, type HeaderAction } from "@/components/ui/headerActions";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { VideoCardCompact } from "@/components/VideoCardCompact";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN, Type } from "@/constants/theme";
import { bulkSetFavorite, toggleFavorite } from "@/database/repositories/videoRepository";
import { useAppPreference } from "@/hooks/useAppPreference";
import { useFootageStatusBar } from "@/hooks/useFootageStatusBar";
import { useSelectionMode } from "@/hooks/useSelectionMode";
import { useVideos } from "@/hooks/useVideos";
import { useTranslation } from "@/i18n/useTranslation";
import { consumePendingBulkImportSummary } from "@/services/bulkImportSummaryService";
import { hapticError, hapticLight, hapticSelection, hapticWarning } from "@/services/hapticsService";
import { deleteVideosWithCleanup } from "@/services/videoDeletionService";
import type { FilterOptions, VideoSortOrder, VideoWithTags } from "@/types";
import {
    buildLibraryRows,
    buildVideoSections,
    UNSET_RESORT_SENTINEL,
    type LibraryRow,
    type LibraryViewMode,
} from "@/utils/libraryRows";

const SORT_ORDER_KEY = "home_sort_order";
const DEFAULT_SORT_ORDER: VideoSortOrder = "newest";
const SORT_ORDERS: VideoSortOrder[] = ["newest", "oldest", "resort"];

const VIEW_MODE_KEY = "home_view_mode";
const DEFAULT_VIEW_MODE: LibraryViewMode = "grid";
const VIEW_MODES: LibraryViewMode[] = ["grid", "list"];

const NAV_BAR_HEIGHT = 44;
/** The tab bar floats over the list and is not part of the safe area. */
const TAB_BAR_CLEARANCE = 72;
/** Only iOS draws the bar over the content; elsewhere the hero starts below it. */
const BAR_OVERLAYS_CONTENT = Platform.OS === "ios";

function isVideoSortOrder(value: string): value is VideoSortOrder {
    return (SORT_ORDERS as string[]).includes(value);
}

function isLibraryViewMode(value: string): value is LibraryViewMode {
    return (VIEW_MODES as string[]).includes(value);
}

type LibraryTab = "all" | "favorites";

const keyExtractor = (row: LibraryRow) => row.key;

/**
 * ホーム画面
 * 先頭の動画を全面に見せ、続きをスキー場ごとのグリッド（またはリスト）で並べる
 */
export default function HomeScreen() {
    const router = useRouter();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<LibraryTab>("all");

    const favoritesFilter = useMemo<FilterOptions>(() => ({ favoritesOnly: true }), []);
    const [sortOrderRaw, setSortOrderRaw] = useAppPreference(SORT_ORDER_KEY, DEFAULT_SORT_ORDER);
    const sortOrder = isVideoSortOrder(sortOrderRaw) ? sortOrderRaw : DEFAULT_SORT_ORDER;
    const [viewModeRaw, setViewModeRaw] = useAppPreference(VIEW_MODE_KEY, DEFAULT_VIEW_MODE);
    const viewMode = isLibraryViewMode(viewModeRaw) ? viewModeRaw : DEFAULT_VIEW_MODE;

    const { videos: allVideos, isLoading: allLoading, refresh: refreshAll } = useVideos();
    const { videos: favVideos, isLoading: favLoading, refresh: refreshFav } = useVideos(favoritesFilter);

    useFocusEffect(
        useCallback(() => {
            const summary = consumePendingBulkImportSummary();
            if (!summary) return undefined;

            const task = InteractionManager.runAfterInteractions(() => {
                const parts: string[] = [
                    t("import.bulk.summarySuccess", { count: summary.successCount }),
                ];
                if (summary.skippedCount > 0) {
                    parts.push(t("import.bulk.summarySkipped", { count: summary.skippedCount }));
                }
                if (summary.errorCount > 0) {
                    parts.push(t("import.bulk.summaryError", { count: summary.errorCount }));
                }
                if (summary.notAccessibleCount > 0) {
                    parts.push(
                        t("import.bulk.summaryNotAccessible", { count: summary.notAccessibleCount })
                    );
                }

                Alert.alert(t("import.bulk.summaryTitle"), parts.join("\n"));
            });

            return () => task.cancel();
        }, [t])
    );

    const {
        isSelectionMode,
        selectedIds,
        selectedCount,
        enterSelectionMode,
        exitSelectionMode,
        toggleSelection,
    } = useSelectionMode();
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);
    const [deletingVideoId, setDeletingVideoId] = useState<string | null>(null);

    const isFavorites = activeTab === "favorites";
    const currentVideos = isFavorites ? favVideos : allVideos;
    const isLoading = isFavorites ? favLoading : allLoading;

    const rows = useMemo(
        () => buildLibraryRows(buildVideoSections(currentVideos, sortOrder), viewMode),
        [currentVideos, sortOrder, viewMode]
    );
    const hasHero = rows[0]?.kind === "hero";

    const handleImportPress = useCallback(() => {
        router.push("/video-import");
    }, [router]);

    const handleBulkFavorite = useCallback(async () => {
        hapticLight();
        setIsBulkProcessing(true);
        try {
            const selectedVideos = currentVideos.filter((v) => selectedIds.has(v.id));
            const allFavorited = selectedVideos.every((v) => v.isFavorite === 1);
            await bulkSetFavorite(Array.from(selectedIds), !allFavorited);
            exitSelectionMode();
            refreshAll();
            refreshFav();
        } catch {
            // 選択は残す。もう一度押せば同じ操作をやり直せる
            hapticError();
            Alert.alert(t("home.bulkFavorite.failedTitle"), t("home.bulkFavorite.failedBody"));
        } finally {
            setIsBulkProcessing(false);
        }
    }, [t, selectedIds, currentVideos, exitSelectionMode, refreshAll, refreshFav]);

    const handleBulkDelete = useCallback(() => {
        Alert.alert(
            t("home.bulkDelete.title"),
            t("home.bulkDelete.body", { count: selectedCount }),
            [
                { text: t("common.cancel"), style: "cancel" },
                {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: async () => {
                        hapticWarning();
                        setIsBulkProcessing(true);
                        try {
                            await deleteVideosWithCleanup(Array.from(selectedIds));
                            exitSelectionMode();
                            refreshAll();
                            refreshFav();
                        } catch {
                            hapticError();
                            Alert.alert(
                                t("home.swipeDelete.deleteFailedTitle"),
                                t("home.swipeDelete.deleteFailedBody")
                            );
                            // 一部だけ消えた可能性があるので、一覧はいまの状態に合わせる
                            refreshAll();
                            refreshFav();
                        } finally {
                            setIsBulkProcessing(false);
                        }
                    },
                },
            ]
        );
    }, [t, selectedIds, selectedCount, exitSelectionMode, refreshAll, refreshFav]);

    /** One video, from the swipe action or the context menu. */
    const handleSwipeDelete = useCallback(
        (video: VideoWithTags) => {
            Alert.alert(
                t("home.swipeDelete.title"),
                t("home.swipeDelete.body", { name: video.title ?? video.filename }),
                [
                    { text: t("common.cancel"), style: "cancel" },
                    {
                        text: t("common.delete"),
                        style: "destructive",
                        onPress: async () => {
                            hapticWarning();
                            setDeletingVideoId(video.id);
                            try {
                                await deleteVideosWithCleanup([video.id]);
                                refreshAll();
                                refreshFav();
                            } catch {
                                hapticError();
                                Alert.alert(
                                    t("home.swipeDelete.deleteFailedTitle"),
                                    t("home.swipeDelete.deleteFailedBody")
                                );
                            } finally {
                                setDeletingVideoId(null);
                            }
                        },
                    },
                ]
            );
        },
        [t, refreshAll, refreshFav]
    );

    const handleToggleFavorite = useCallback(
        async (video: VideoWithTags) => {
            hapticLight();
            try {
                await toggleFavorite(video.id, video.isFavorite !== 1);
                refreshAll();
                refreshFav();
            } catch {
                hapticError();
                Alert.alert(t("home.bulkFavorite.failedTitle"), t("home.bulkFavorite.failedBody"));
            }
        },
        [t, refreshAll, refreshFav]
    );

    const [isPulling, setIsPulling] = useState(false);
    const handleRefresh = useCallback(async () => {
        hapticLight();
        setIsPulling(true);
        await Promise.all([refreshAll(), refreshFav()]);
        setIsPulling(false);
    }, [refreshAll, refreshFav]);

    const cardActions = useMemo<VideoCardActions>(
        () => ({
            isSelectionMode,
            selectedIds,
            isBusy: isBulkProcessing || deletingVideoId !== null,
            onOpen: (video) => router.push(`/video/${video.id}`),
            onToggleSelected: (video) => toggleSelection(video.id),
            onStartSelection: (video) => enterSelectionMode(video.id),
            onToggleFavorite: handleToggleFavorite,
            onDelete: handleSwipeDelete,
        }),
        [
            isSelectionMode,
            selectedIds,
            isBulkProcessing,
            deletingVideoId,
            router,
            toggleSelection,
            enterSelectionMode,
            handleToggleFavorite,
            handleSwipeDelete,
        ]
    );

    // --- Bar ---

    useLayoutEffect(() => {
        const menu: HeaderAction = {
            kind: "menu",
            key: "home-menu",
            label: t("home.menu.title"),
            icon: IconNames.more,
            fallback: "…",
            cancelLabel: t("common.cancel"),
            sections: [
                {
                    actions: [
                        {
                            label: t("home.menu.select"),
                            icon: IconNames.select,
                            onPress: () => enterSelectionMode(),
                        },
                    ],
                },
                {
                    title: t("home.viewMode.label"),
                    actions: VIEW_MODES.map((mode) => ({
                        label: t(`home.viewMode.${mode}`),
                        icon: IconNames[mode],
                        isOn: mode === viewMode,
                        onPress: () => {
                            hapticSelection();
                            setViewModeRaw(mode);
                        },
                    })),
                },
                {
                    title: t("home.sort.label"),
                    actions: SORT_ORDERS.map((order) => ({
                        label: t(`home.sort.${order}`),
                        isOn: order === sortOrder,
                        onPress: () => {
                            hapticSelection();
                            setSortOrderRaw(order);
                        },
                    })),
                },
            ],
        };
        const importButton: HeaderAction = {
            kind: "button",
            key: "home-import",
            label: t("home.importLabel"),
            icon: IconNames.plus,
            fallback: "＋",
            testID: "home-import-button",
            onPress: handleImportPress,
        };

        navigation.setOptions({
            headerTitle: () => (
                <SegmentedSwitch<LibraryTab>
                    value={activeTab}
                    onChange={setActiveTab}
                    disabled={isSelectionMode}
                    options={[
                        { value: "all", label: t("home.tabs.all") },
                        { value: "favorites", label: t("home.tabs.favorites") },
                    ]}
                />
            ),
            headerTitleAlign: "center",
            ...headerActionOptions(isSelectionMode ? [] : [importButton, menu]),
        });
    }, [
        navigation,
        t,
        activeTab,
        isSelectionMode,
        viewMode,
        sortOrder,
        setViewModeRaw,
        setSortOrderRaw,
        enterSelectionMode,
        handleImportPress,
    ]);

    // --- Scrolling ---

    const barBottom = BAR_OVERLAYS_CONTENT ? insets.top + NAV_BAR_HEIGHT : 0;
    const heroHeight = Math.round(Math.min(screenWidth * 1.18, screenHeight * 0.62));
    const { scrollY, onScroll } = useFootageStatusBar(hasHero ? heroHeight : 0);

    // --- Rows ---

    const sectionName = useCallback(
        (title: string) => (title === UNSET_RESORT_SENTINEL ? t("home.unsetResort") : title),
        [t]
    );

    const renderRow = useCallback(
        ({ item: row }: { item: LibraryRow }) => {
            switch (row.kind) {
                case "hero":
                    return (
                        <View style={styles.hero}>
                            <LibraryHero
                                video={row.video}
                                title={sectionName(row.title)}
                                count={row.count}
                                height={heroHeight}
                                topInset={barBottom}
                                scrollY={scrollY}
                                isRefreshing={isPulling}
                                actions={cardActions}
                            />
                        </View>
                    );
                case "header":
                    return (
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle} accessibilityRole="header">
                                {sectionName(row.title)}
                            </Text>
                            <Text style={styles.sectionCount}>
                                {t("home.sectionCount", { count: row.count })}
                            </Text>
                        </View>
                    );
                case "wide":
                    return (
                        <View style={styles.gridRow}>
                            <VideoTile video={row.video} actions={cardActions} isWide />
                        </View>
                    );
                case "pair":
                    return (
                        <View style={styles.gridRow}>
                            {row.videos.map((video) => (
                                <VideoTile key={video.id} video={video} actions={cardActions} />
                            ))}
                        </View>
                    );
                case "item": {
                    const item = row.video;
                    return (
                        <VideoCardCompact
                            video={item}
                            onPress={() => cardActions.onOpen(item)}
                            actions={cardActions}
                            onSwipeDelete={() => handleSwipeDelete(item)}
                            isSwipeDeleteDisabled={isBulkProcessing || deletingVideoId !== null}
                        />
                    );
                }
            }
        },
        [
            sectionName,
            heroHeight,
            barBottom,
            scrollY,
            isPulling,
            cardActions,
            handleSwipeDelete,
            isBulkProcessing,
            deletingVideoId,
            t,
        ]
    );

    return (
        <View style={styles.container}>
            <Animated.FlatList
                // A new list starts at the top instead of inheriting the other tab's offset
                key={`${activeTab}-${viewMode}`}
                data={rows}
                keyExtractor={keyExtractor}
                renderItem={renderRow}
                onScroll={onScroll}
                scrollEventThrottle={16}
                // The hero runs under the bar, so this screen places its own insets
                contentInsetAdjustmentBehavior="never"
                automaticallyAdjustsScrollIndicatorInsets={false}
                scrollIndicatorInsets={{ top: barBottom, bottom: insets.bottom + TAB_BAR_CLEARANCE }}
                refreshControl={
                    <RefreshControl
                        refreshing={isPulling}
                        onRefresh={handleRefresh}
                        // The hero covers the system spinner and draws its own
                        tintColor={hasHero ? Colors.transparent : undefined}
                        progressViewOffset={hasHero ? 0 : barBottom}
                    />
                }
                contentContainerStyle={[
                    styles.content,
                    {
                        paddingTop: hasHero ? 0 : barBottom,
                        paddingBottom: insets.bottom + TAB_BAR_CLEARANCE + (isSelectionMode ? 72 : 0),
                    },
                ]}
                ListEmptyComponent={
                    isLoading ? null : isFavorites ? (
                        <EmptyState
                            icon={IconNames.starOutline}
                            title={t("home.empty.favoritesTitle")}
                            body={t("home.empty.favoritesSubtitle")}
                        />
                    ) : (
                        <EmptyState
                            icon={IconNames.skiing}
                            title={t("home.empty.videosTitle")}
                            body={t("home.empty.videosSubtitle")}
                            action={{
                                label: t("home.importLabel"),
                                onPress: handleImportPress,
                                testID: "home-empty-import",
                            }}
                        />
                    )
                }
            />

            {isSelectionMode && (
                <BulkActionToolbar
                    selectedCount={selectedCount}
                    onToggleFavorite={handleBulkFavorite}
                    onDelete={handleBulkDelete}
                    onCancel={exitSelectionMode}
                    isProcessing={isBulkProcessing}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    content: {
        flexGrow: 1,
    },
    hero: {
        marginBottom: SCREEN_MARGIN,
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 12,
        paddingHorizontal: SCREEN_MARGIN + 4,
        paddingTop: 20,
        paddingBottom: 12,
    },
    sectionTitle: {
        ...Type.title,
        flex: 1,
        color: Colors.ink,
    },
    sectionCount: {
        ...Type.callout,
        color: Colors.inkSecondary,
    },
    gridRow: {
        flexDirection: "row",
        gap: 12,
        paddingHorizontal: SCREEN_MARGIN,
        marginBottom: 18,
    },
});
