/**
 * Web用動画詳細画面
 * expo-video はブラウザ非対応のため、動画プレイヤーを代表フレームに置き換える
 */
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { TagChip } from "@/components/TagChip";
import { Group } from "@/components/ui/Group";
import { Scrim } from "@/components/ui/Scrim";
import { Colors } from "@/constants/colors";
import { Radius, SCREEN_MARGIN, Type } from "@/constants/theme";
import { useVideoDetail } from "@/hooks/useVideoDetail";
import { useTranslation } from "@/i18n/useTranslation";
import { resolveThumbnailUri } from "@/services/thumbnailService";
import { formatDateTime, formatDuration } from "@/utils/dateUtils";

export default function VideoDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { t, locale } = useTranslation();
    const { video, isLoading, error } = useVideoDetail(id);

    if (isLoading) {
        return (
            <View style={styles.center}>
                <Text style={styles.loadingText}>{t("common.loading")}</Text>
            </View>
        );
    }

    if (error || !video) {
        return (
            <View style={styles.center}>
                <Text style={styles.loadingText}>{error ?? t("videoDetail.notFound")}</Text>
            </View>
        );
    }

    const poster = resolveThumbnailUri(video.thumbnailUri);

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
            {/* 動画プレイヤーの代わりに代表フレームと案内を出す */}
            <View style={styles.stage}>
                {poster !== "" && (
                    <Image source={{ uri: poster }} contentFit="cover" style={styles.poster} />
                )}
                <Scrim edge="bottom" />
                <Text style={styles.stageText}>{t("videoDetail.webPlaybackNotice")}</Text>
            </View>

            <View style={styles.sheet}>
                <View style={styles.titleBlock}>
                    <Text style={styles.title}>{video.title ?? video.filename}</Text>
                    <Text style={styles.meta}>{formatDuration(video.duration, locale)}</Text>
                </View>

                <Group title={t("videoDetail.capturedAt.title")}>
                    <Text style={styles.value}>{formatDateTime(video.capturedAt, locale)}</Text>
                </Group>
                <Group title={t("videoDetail.skiResortLabel")}>
                    <Text style={styles.value}>
                        {video.skiResortName ?? t("videoDetail.unset")}
                    </Text>
                </Group>
                <Group title={t("videoDetail.tagsLabel")}>
                    {video.tags.length > 0 ? (
                        <View style={styles.tagList}>
                            {video.tags.map((tag) => <TagChip key={tag.id} tag={tag} />)}
                        </View>
                    ) : (
                        <Text style={styles.value}>{t("videoDetail.noTags")}</Text>
                    )}
                </Group>
                <Group
                    title={t("videoDetail.memoLabel")}
                    footer={t("videoDetail.webEditNotice")}
                >
                    <Text style={styles.value}>{video.memo || t("videoDetail.noMemo")}</Text>
                </Group>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: Colors.canvas,
    },
    loadingText: {
        ...Type.callout,
        color: Colors.inkSecondary,
    },
    scroll: {
        paddingBottom: 40,
    },
    stage: {
        height: 280,
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: Radius.card + 14,
        backgroundColor: Colors.stage,
    },
    poster: {
        ...StyleSheet.absoluteFillObject,
    },
    stageText: {
        ...Type.callout,
        color: Colors.onMedia,
    },
    sheet: {
        marginTop: -Radius.card,
        paddingTop: 24,
        borderTopLeftRadius: Radius.card,
        borderTopRightRadius: Radius.card,
        backgroundColor: Colors.canvas,
    },
    titleBlock: {
        paddingHorizontal: SCREEN_MARGIN + 4,
        marginBottom: 20,
        gap: 4,
    },
    title: {
        fontSize: 24,
        fontWeight: "700",
        color: Colors.ink,
    },
    meta: {
        fontSize: 15,
        color: Colors.inkSecondary,
    },
    value: {
        ...Type.body,
        lineHeight: 24,
        color: Colors.ink,
    },
    tagList: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
});
