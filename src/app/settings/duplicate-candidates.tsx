import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    InteractionManager,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { VideoCardCompact } from "@/components/VideoCardCompact";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group, GroupDivider } from "@/components/ui/Group";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN, Type } from "@/constants/theme";
import { useVideos } from "@/hooks/useVideos";
import { useTranslation } from "@/i18n/useTranslation";
import {
    detectDuplicateCandidates,
    type DuplicateCandidateGroup,
} from "@/services/duplicateDetectionService";
import { deleteVideosWithCleanup } from "@/services/videoDeletionService";
import {
    chooseMarkedVideoIds,
    getMarkedVideoIds,
    type DuplicateChoices,
} from "@/utils/duplicateSelection";

function DuplicateGroupCard({
    group,
    selectedIds,
    onChangeSelected,
    isDeleting,
    onDeleteSelected,
    onOpenVideo,
}: {
    group: DuplicateCandidateGroup;
    selectedIds: Set<string>;
    onChangeSelected: (group: DuplicateCandidateGroup, selectedIds: Set<string>) => void;
    isDeleting: boolean;
    onDeleteSelected: (groupId: string, videoIds: string[]) => Promise<void>;
    onOpenVideo: (id: string) => void;
}) {
    const { t } = useTranslation();

    const toggleSelection = (videoId: string) => {
        const next = new Set(selectedIds);
        if (!next.delete(videoId)) next.add(videoId);
        onChangeSelected(group, next);
    };

    const keepOnly = (videoId: string) => {
        onChangeSelected(
            group,
            new Set(group.videos.filter((video) => video.id !== videoId).map((video) => video.id))
        );
    };

    const handleDeletePress = useCallback(() => {
        const deleteIds = Array.from(selectedIds);
        if (deleteIds.length === 0 || isDeleting) {
            return;
        }

        Alert.alert(
            t("settings.duplicateCandidates.removeConfirm.title"),
            t("settings.duplicateCandidates.removeConfirm.bodyWithCount", { count: deleteIds.length }),
            [
                { text: t("common.cancel"), style: "cancel" },
                {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: () => {
                        void onDeleteSelected(group.id, deleteIds);
                    },
                },
            ]
        );
    }, [group.id, isDeleting, onDeleteSelected, selectedIds, t]);

    const isHighMatch = group.confidence === "high";

    return (
        <Group
            title={t("settings.duplicateCandidates.groupTitle")}
            accessory={
                <Text style={[styles.confidence, isHighMatch && styles.confidenceHigh]}>
                    {isHighMatch
                        ? t("settings.duplicateCandidates.confidence.high")
                        : t("settings.duplicateCandidates.confidence.medium")}
                </Text>
            }
            footer={t("settings.duplicateCandidates.groupHint")}
            flush
        >
            <View style={styles.groupHeader}>
                <Text style={styles.groupMeta}>
                    {t("settings.duplicateCandidates.groupMeta", {
                        videoCount: group.videos.length,
                        deleteCount: selectedIds.size,
                    })}
                </Text>
                {group.reasons.length > 0 && (
                    <View style={styles.reasons}>
                        {group.reasons.map((reason) => (
                            <Text key={reason} style={styles.reason}>
                                {t(`settings.duplicateCandidates.reasons.${reason}`)}
                            </Text>
                        ))}
                    </View>
                )}
            </View>

            {group.videos.map((video) => {
                const isMarked = selectedIds.has(video.id);
                return (
                    <View key={video.id} style={isMarked && styles.markedVideo}>
                        <GroupDivider />
                        <VideoCardCompact
                            video={video}
                            onPress={() => toggleSelection(video.id)}
                            isSelected={isMarked}
                            showResort
                        />
                        <View style={styles.videoActions}>
                            <Text style={[styles.verdict, isMarked && styles.verdictDelete]}>
                                {isMarked
                                    ? t("settings.duplicateCandidates.markedForDelete")
                                    : t("settings.duplicateCandidates.keepLabel")}
                            </Text>
                            <Chip
                                label={t("settings.duplicateCandidates.keepThis")}
                                onPress={() => keepOnly(video.id)}
                                disabled={isDeleting}
                            />
                            <Chip
                                label={t("common.detail")}
                                onPress={() => onOpenVideo(video.id)}
                                disabled={isDeleting}
                            />
                        </View>
                    </View>
                );
            })}

            <Button
                variant="danger"
                label={t("settings.duplicateCandidates.deleteSelected")}
                onPress={handleDeletePress}
                disabled={selectedIds.size === 0}
                isBusy={isDeleting}
                style={styles.deleteButton}
            />
        </Group>
    );
}

export default function DuplicateCandidatesScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { videos, isLoading, refresh } = useVideos();
    const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);
    const [groups, setGroups] = useState<DuplicateCandidateGroup[]>([]);
    const [isComputing, setIsComputing] = useState(false);
    // Kept here, because the cards unmount while the list reloads
    const [choices, setChoices] = useState<DuplicateChoices>(() => new Map());

    const handleChangeSelected = useCallback(
        (group: DuplicateCandidateGroup, selectedIds: Set<string>) => {
            const groupIds = group.videos.map((video) => video.id);
            setChoices((current) => chooseMarkedVideoIds(groupIds, selectedIds, current));
        },
        []
    );

    useEffect(() => {
        if (isLoading) {
            return;
        }

        let isCancelled = false;
        setIsComputing(true);

        const task = InteractionManager.runAfterInteractions(() => {
            const nextGroups = detectDuplicateCandidates(videos);
            if (isCancelled) {
                return;
            }

            setGroups(nextGroups);
            setIsComputing(false);
        });

        return () => {
            isCancelled = true;
            task.cancel();
        };
    }, [videos, isLoading]);

    const handleDeleteSelected = useCallback(
        async (groupId: string, videoIds: string[]) => {
            setDeletingGroupId(groupId);
            try {
                await deleteVideosWithCleanup(videoIds);
                await refresh();
            } catch (error) {
                Alert.alert(
                    t("settings.duplicateCandidates.deleteFailed"),
                    error instanceof Error
                        ? error.message
                        : t("settings.duplicateCandidates.deleteFailedBody")
                );
            } finally {
                setDeletingGroupId((current) => (current === groupId ? null : current));
            }
        },
        [refresh, t]
    );

    return (
        <ScrollView
            style={styles.container}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.content}
            refreshControl={(
                <RefreshControl refreshing={isLoading} onRefresh={refresh} />
            )}
        >
            <View style={styles.summary}>
                <Text style={styles.summaryText}>
                    {t("settings.duplicateCandidates.summary")}
                </Text>
                {!isLoading && (
                    <Text style={styles.summaryCount}>
                        {isComputing
                            ? t("settings.duplicateCandidates.scanningCount", { count: videos.length })
                            : t("settings.duplicateCandidates.summaryCount", {
                                videoCount: videos.length,
                                groupCount: groups.length,
                            })}
                    </Text>
                )}
            </View>

            {isLoading || isComputing ? (
                <View style={styles.centerState}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                    <Text style={styles.computingTitle}>
                        {isLoading
                            ? t("settings.duplicateCandidates.loadingVideos")
                            : t("settings.duplicateCandidates.computing")}
                    </Text>
                    <Text style={styles.computingText}>
                        {isLoading
                            ? t("settings.duplicateCandidates.loadingVideosBody")
                            : t("settings.duplicateCandidates.computingBody")}
                    </Text>
                </View>
            ) : groups.length === 0 ? (
                <EmptyState
                    icon={IconNames.select}
                    title={t("settings.duplicateCandidates.empty")}
                    body={t("settings.duplicateCandidates.emptyBody")}
                    action={{
                        label: t("settings.duplicateCandidates.rescan"),
                        onPress: refresh,
                    }}
                />
            ) : (
                groups.map((group) => (
                    <DuplicateGroupCard
                        key={group.id}
                        group={group}
                        selectedIds={getMarkedVideoIds(group.videos.map((video) => video.id), choices)}
                        onChangeSelected={handleChangeSelected}
                        isDeleting={deletingGroupId === group.id}
                        onDeleteSelected={handleDeleteSelected}
                        onOpenVideo={(id) => router.push(`/video/${id}`)}
                    />
                ))
            )}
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
    summary: {
        paddingHorizontal: SCREEN_MARGIN + 4,
        marginBottom: 24,
        gap: 6,
    },
    summaryText: {
        fontSize: 15,
        lineHeight: 22,
        color: Colors.inkSecondary,
    },
    summaryCount: {
        ...Type.callout,
        color: Colors.ink,
    },
    centerState: {
        paddingVertical: 48,
        paddingHorizontal: 32,
        alignItems: "center",
        gap: 10,
    },
    computingTitle: {
        ...Type.headline,
        color: Colors.ink,
    },
    computingText: {
        fontSize: 15,
        lineHeight: 22,
        textAlign: "center",
        color: Colors.inkSecondary,
    },
    confidence: {
        ...Type.footnote,
        fontWeight: "600",
        color: Colors.inkSecondary,
    },
    confidenceHigh: {
        color: Colors.accent,
    },
    groupHeader: {
        padding: SCREEN_MARGIN,
        gap: 8,
    },
    groupMeta: {
        ...Type.callout,
        color: Colors.ink,
    },
    reasons: {
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 12,
        rowGap: 2,
    },
    reason: {
        ...Type.footnote,
        color: Colors.inkSecondary,
    },
    markedVideo: {
        backgroundColor: Colors.accentSoft,
    },
    videoActions: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: SCREEN_MARGIN,
        paddingTop: 2,
        paddingBottom: 14,
    },
    verdict: {
        ...Type.callout,
        fontWeight: "600",
        flexGrow: 1,
        color: Colors.accent,
    },
    verdictDelete: {
        color: Colors.danger,
    },
    deleteButton: {
        margin: SCREEN_MARGIN,
    },
});
