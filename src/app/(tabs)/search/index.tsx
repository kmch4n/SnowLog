import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text } from "react-native";

import { FilterBar } from "@/components/FilterBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { GroupDivider } from "@/components/ui/Group";
import { VIDEO_ROW_DIVIDER_INSET, VideoCardCompact } from "@/components/VideoCardCompact";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN, Type } from "@/constants/theme";
import { useVideos } from "@/hooks/useVideos";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticLight } from "@/services/hapticsService";
import type { FilterOptions } from "@/types";
import { parseSearchRouteParams } from "@/utils/searchRouteParams";

/**
 * 検索・フィルタ画面
 * スキー場名・タグでの絞り込みと検索結果一覧を表示する
 */
export default function SearchScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const searchParams = useLocalSearchParams();
    const [filter, setFilter] = useState<FilterOptions>({});
    const { videos, isLoading, refresh } = useVideos(filter);
    const routeDateFrom = searchParams.dateFrom;
    const routeDateTo = searchParams.dateTo;
    const routeFavoritesOnly = searchParams.favoritesOnly;
    const routeRequestKey = searchParams.requestKey;
    const routeSearchText = searchParams.searchText;
    const routeSkiResortName = searchParams.skiResortName;
    const routeTagIds = searchParams.tagIds;

    const routeFilter = useMemo(
        () => parseSearchRouteParams({
            dateFrom: routeDateFrom,
            dateTo: routeDateTo,
            favoritesOnly: routeFavoritesOnly,
            requestKey: routeRequestKey,
            searchText: routeSearchText,
            skiResortName: routeSkiResortName,
            tagIds: routeTagIds,
        }),
        [
            routeDateFrom,
            routeDateTo,
            routeFavoritesOnly,
            routeRequestKey,
            routeSearchText,
            routeSkiResortName,
            routeTagIds,
        ]
    );

    useEffect(() => {
        if (routeFilter != null) {
            setFilter(routeFilter);
            router.setParams({
                dateFrom: undefined,
                dateTo: undefined,
                favoritesOnly: undefined,
                requestKey: undefined,
                searchText: undefined,
                skiResortName: undefined,
                tagIds: undefined,
            });
        }
    }, [routeFilter, router]);

    const handleVideoPress = useCallback(
        (id: string) => {
            router.push(`/video/${id}`);
        },
        [router]
    );

    const handleRefresh = useCallback(() => {
        hapticLight();
        refresh();
    }, [refresh]);

    return (
        // The list is the root view, so the large title collapses as it scrolls
        <FlatList
            style={styles.container}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            data={videos}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={
                <>
                    <FilterBar filter={filter} onChange={setFilter} />
                    <Text style={styles.resultCount}>
                        {isLoading ? " " : t("search.resultCount", { count: videos.length })}
                    </Text>
                </>
            }
            renderItem={({ item }) => (
                <VideoCardCompact video={item} onPress={() => handleVideoPress(item.id)} showResort />
            )}
            ItemSeparatorComponent={() => <GroupDivider inset={VIDEO_ROW_DIVIDER_INSET} />}
            onRefresh={handleRefresh}
            refreshing={isLoading && videos.length > 0}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
                isLoading ? null : (
                    <EmptyState
                        icon={IconNames.search}
                        title={t("search.empty")}
                        placement="top"
                    />
                )
            }
        />
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    resultCount: {
        ...Type.callout,
        color: Colors.inkSecondary,
        paddingHorizontal: SCREEN_MARGIN + 4,
        paddingTop: 14,
        paddingBottom: 6,
    },
    listContent: {
        flexGrow: 1,
        paddingBottom: 32,
    },
});
