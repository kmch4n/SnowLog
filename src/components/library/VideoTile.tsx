import { StyleSheet, Text } from "react-native";

import { Icon } from "@/components/ui/Icon";
import { Scrim } from "@/components/ui/Scrim";
import { SelectionMark } from "@/components/ui/SelectionMark";
import { Thumbnail } from "@/components/ui/Thumbnail";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import type { VideoWithTags } from "@/types";
import { formatDuration } from "@/utils/dateUtils";
import { buildVideoCaption } from "@/utils/videoCaption";
import { VideoCardFrame, type VideoCardActions } from "./VideoCardFrame";

interface VideoTileProps {
    video: VideoWithTags;
    actions: VideoCardActions;
    /** Spans both columns */
    isWide?: boolean;
}

/** Grid card: footage first, caption underneath. */
export function VideoTile({ video, actions, isWide = false }: VideoTileProps) {
    const { t, locale } = useTranslation();
    const caption = buildVideoCaption(video, locale);

    return (
        <VideoCardFrame video={video} actions={actions} style={styles.tile}>
            <Thumbnail
                uri={video.thumbnailUri}
                recyclingKey={video.id}
                style={[styles.media, isWide ? styles.mediaWide : styles.mediaHalf]}
            >
                <Scrim edge="bottom" strength="soft" style={styles.scrim} />
                {video.isFavorite === 1 && (
                    <Icon
                        name={IconNames.starFill}
                        size={15}
                        color={Colors.onMediaGold}
                        fallback="★"
                        style={styles.star}
                    />
                )}
                {actions.isSelectionMode && (
                    <SelectionMark
                        isSelected={actions.selectedIds.has(video.id)}
                        style={styles.mark}
                    />
                )}
                <Text style={styles.duration} maxFontSizeMultiplier={1.4}>
                    {video.isFileAvailable === 0
                        ? t("components.videoCard.compactUnavailable")
                        : formatDuration(Math.round(video.duration), locale)}
                </Text>
            </Thumbnail>
            <Text style={styles.title} numberOfLines={1}>
                {caption.primary}
            </Text>
            <Text style={styles.details} numberOfLines={1}>
                {caption.details.join(t("a11y.listSeparator"))}
            </Text>
        </VideoCardFrame>
    );
}

const styles = StyleSheet.create({
    tile: {
        flex: 1,
    },
    media: {
        width: "100%",
        borderRadius: Radius.media,
    },
    mediaHalf: {
        aspectRatio: 1,
    },
    mediaWide: {
        aspectRatio: 16 / 10,
    },
    scrim: {
        top: "65%",
    },
    star: {
        position: "absolute",
        top: 10,
        left: 10,
    },
    mark: {
        position: "absolute",
        top: 8,
        right: 8,
    },
    duration: {
        position: "absolute",
        right: 12,
        bottom: 9,
        fontSize: 13,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
        color: Colors.onMedia,
    },
    title: {
        marginTop: 8,
        marginHorizontal: 4,
        fontSize: 15,
        fontWeight: "600",
        color: Colors.ink,
    },
    details: {
        marginTop: 1,
        marginHorizontal: 4,
        fontSize: 13,
        color: Colors.inkSecondary,
    },
});
