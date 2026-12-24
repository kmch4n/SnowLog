import { useCallback } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import ReanimatedSwipeable, {
    type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import type { SharedValue } from "react-native-reanimated";

import { VideoCardFrame, type VideoCardActions } from "@/components/library/VideoCardFrame";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN } from "@/constants/theme";
import { useVideoLabel } from "@/hooks/useVideoLabel";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticLight } from "@/services/hapticsService";
import type { VideoWithTags } from "@/types";
import { formatDuration } from "@/utils/dateUtils";
import { buildVideoCaption } from "@/utils/videoCaption";
import { Icon } from "./ui/Icon";
import { PressableScale } from "./ui/PressableScale";
import { Scrim } from "./ui/Scrim";
import { SelectionMark } from "./ui/SelectionMark";
import { Thumbnail } from "./ui/Thumbnail";

const THUMB_WIDTH = 104;
const ROW_GAP = 14;

/** Leading inset for hairlines between rows, so they start under the text. */
export const VIDEO_ROW_DIVIDER_INSET = SCREEN_MARGIN + THUMB_WIDTH + ROW_GAP;

interface VideoCardCompactProps {
    video: VideoWithTags;
    onPress: () => void;
    showResort?: boolean;
    /** Home's selection and context menu. Without it the row only opens the video. */
    actions?: VideoCardActions;
    /** Marks the row when a screen other than Home toggles it on press */
    isSelected?: boolean;
    onSwipeDelete?: () => void;
    isSwipeDeleteDisabled?: boolean;
}

/**
 * コンパクトな動画カード（横並びレイアウト）
 * ホームのリスト表示・検索・カレンダー・統計で使用する
 */
export function VideoCardCompact({
    video,
    onPress,
    showResort = false,
    actions,
    isSelected: isSelectedByScreen,
    onSwipeDelete,
    isSwipeDeleteDisabled = false,
}: VideoCardCompactProps) {
    const { t, locale } = useTranslation();
    const describe = useVideoLabel();
    const caption = buildVideoCaption(video, locale);
    const isSelectionMode = actions?.isSelectionMode ?? false;
    const isSelectable = isSelectionMode || isSelectedByScreen !== undefined;
    const isSelected = actions?.selectedIds.has(video.id) ?? isSelectedByScreen ?? false;

    const renderRightActions = useCallback(
        (
            _progress: SharedValue<number>,
            _translation: SharedValue<number>,
            swipeableMethods: SwipeableMethods
        ) => {
            if (!onSwipeDelete) {
                return null;
            }

            return (
                <TouchableOpacity
                    style={styles.deleteAction}
                    onPress={() => {
                        swipeableMethods.close();
                        onSwipeDelete();
                    }}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={t("common.delete")}
                >
                    <Icon
                        name={IconNames.trash}
                        size={20}
                        weight="semibold"
                        color={Colors.onMedia}
                        fallback="🗑"
                        accessibilityLabel={t("a11y.iconDelete")}
                    />
                    <Text style={styles.deleteActionText} maxFontSizeMultiplier={1.4}>
                        {t("common.delete")}
                    </Text>
                </TouchableOpacity>
            );
        },
        [onSwipeDelete, t]
    );

    const row = (
        <View style={[styles.row, isSelected && styles.rowSelected]}>
            <Thumbnail uri={video.thumbnailUri} recyclingKey={video.id} style={styles.thumbnail}>
                <Scrim edge="bottom" strength="soft" style={styles.scrim} />
                {video.isFavorite === 1 && (
                    <Icon
                        name={IconNames.starFill}
                        size={12}
                        color={Colors.onMediaGold}
                        fallback="★"
                        style={styles.star}
                    />
                )}
                {isSelectable && <SelectionMark isSelected={isSelected} style={styles.mark} />}
                <Text style={styles.duration} maxFontSizeMultiplier={1.3}>
                    {video.isFileAvailable === 0
                        ? t("components.videoCard.compactUnavailable")
                        : formatDuration(Math.round(video.duration), locale)}
                </Text>
            </Thumbnail>

            <View style={styles.meta}>
                <Text style={styles.title} numberOfLines={1}>
                    {caption.primary}
                </Text>
                {showResort && video.skiResortName && (
                    <Text style={styles.resort} numberOfLines={1}>
                        {video.skiResortName}
                    </Text>
                )}
                <Text style={styles.details} numberOfLines={2}>
                    {caption.details.join(t("a11y.listSeparator"))}
                </Text>
            </View>
        </View>
    );

    const cardContent = actions ? (
        <VideoCardFrame video={video} actions={actions}>
            {row}
        </VideoCardFrame>
    ) : (
        <PressableScale
            testID="video-card"
            onPress={onPress}
            accessibilityRole={isSelectable ? "checkbox" : "button"}
            accessibilityState={isSelectable ? { checked: isSelected } : undefined}
            accessibilityLabel={describe(video)}
        >
            {row}
        </PressableScale>
    );

    if (!onSwipeDelete) {
        return cardContent;
    }

    return (
        <ReanimatedSwipeable
            enabled={Boolean(onSwipeDelete) && !isSelectionMode && !isSwipeDeleteDisabled}
            friction={2}
            rightThreshold={44}
            dragOffsetFromRightEdge={12}
            overshootRight={false}
            onSwipeableWillOpen={() => hapticLight()}
            renderRightActions={renderRightActions}
            containerStyle={styles.swipeContainer}
            childrenContainerStyle={styles.swipeChildren}
        >
            {cardContent}
        </ReanimatedSwipeable>
    );
}

const styles = StyleSheet.create({
    swipeContainer: {
        backgroundColor: Colors.swipeDelete,
    },
    swipeChildren: {
        backgroundColor: Colors.canvas,
    },
    deleteAction: {
        width: 88,
        backgroundColor: Colors.swipeDelete,
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
    },
    deleteActionText: {
        color: Colors.onMedia,
        fontSize: 13,
        fontWeight: "600",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: ROW_GAP,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 10,
    },
    rowSelected: {
        backgroundColor: Colors.accentSoft,
    },
    thumbnail: {
        width: THUMB_WIDTH,
        height: 78,
        borderRadius: 14,
    },
    scrim: {
        top: "55%",
    },
    star: {
        position: "absolute",
        top: 7,
        left: 7,
    },
    mark: {
        position: "absolute",
        top: 6,
        right: 6,
    },
    duration: {
        position: "absolute",
        right: 8,
        bottom: 6,
        fontSize: 12,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
        color: Colors.onMedia,
    },
    meta: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 16,
        fontWeight: "600",
        color: Colors.ink,
    },
    resort: {
        fontSize: 14,
        fontWeight: "500",
        color: Colors.ink,
    },
    details: {
        fontSize: 13,
        lineHeight: 18,
        color: Colors.inkSecondary,
    },
});
