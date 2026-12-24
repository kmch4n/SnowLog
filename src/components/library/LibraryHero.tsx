import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, {
    Extrapolation,
    interpolate,
    useAnimatedStyle,
    type SharedValue,
} from "react-native-reanimated";

import { Icon } from "@/components/ui/Icon";
import { Scrim } from "@/components/ui/Scrim";
import { SelectionMark } from "@/components/ui/SelectionMark";
import { Thumbnail } from "@/components/ui/Thumbnail";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { NUMERAL_FONT, SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import type { VideoWithTags } from "@/types";
import { formatMonthDayDigits, hasOwnTitle } from "@/utils/videoCaption";
import { VideoCardFrame, type VideoCardActions } from "./VideoCardFrame";

interface LibraryHeroProps {
    video: VideoWithTags;
    /** Resort that the following cards belong to */
    title: string;
    count: number;
    height: number;
    /** Distance from the screen top to the first clear point below the bar */
    topInset: number;
    scrollY: SharedValue<number>;
    isRefreshing: boolean;
    actions: VideoCardActions;
}

/** The library's leading video, edge to edge under the bar. Introduces its resort's section. */
export function LibraryHero({
    video,
    title,
    count,
    height,
    topInset,
    scrollY,
    isRefreshing,
    actions,
}: LibraryHeroProps) {
    const { t } = useTranslation();

    // Pulling down enlarges the footage instead of tearing it off the screen edge.
    const stretchStyle = useAnimatedStyle(() => {
        const pull = Math.max(-scrollY.value, 0);
        return {
            transform: [
                { translateY: -pull / 2 },
                {
                    scale: interpolate(
                        pull,
                        [0, height],
                        [1, 2],
                        Extrapolation.CLAMP
                    ),
                },
            ],
        };
    });

    return (
        <VideoCardFrame video={video} actions={actions} style={{ height }}>
            <Animated.View style={[styles.fill, stretchStyle]}>
                <Thumbnail
                    uri={video.thumbnailUri}
                    recyclingKey={video.id}
                    iconSize={44}
                    style={styles.fill}
                />
                <Scrim edge="top" strength="soft" style={{ bottom: height - topInset * 1.6 }} />
                <Scrim edge="bottom" style={styles.bottomScrim} />
            </Animated.View>

            {isRefreshing && (
                <ActivityIndicator
                    color={Colors.onMedia}
                    style={[styles.spinner, { top: topInset + 8 }]}
                />
            )}
            {actions.isSelectionMode && (
                <SelectionMark
                    isSelected={actions.selectedIds.has(video.id)}
                    style={[styles.mark, { top: topInset + 12 }]}
                />
            )}

            <View style={styles.text}>
                <Text
                    style={styles.resort}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    maxFontSizeMultiplier={1.5}
                >
                    {title}
                </Text>
                <View style={styles.meta}>
                    <View style={styles.captionRow}>
                        {video.isFavorite === 1 && (
                            <Icon
                                name={IconNames.starFill}
                                size={14}
                                color={Colors.onMediaGold}
                                fallback="★"
                            />
                        )}
                        <Text style={styles.caption} numberOfLines={2} maxFontSizeMultiplier={1.5}>
                            {/* The figure on the right already gives the date */}
                            {hasOwnTitle(video)
                                ? video.title?.trim()
                                : t("home.sectionCount", { count })}
                        </Text>
                    </View>
                    <Text style={styles.date} maxFontSizeMultiplier={1.2}>
                        {formatMonthDayDigits(video.capturedAt)}
                    </Text>
                </View>
            </View>
        </VideoCardFrame>
    );
}

const styles = StyleSheet.create({
    fill: {
        ...StyleSheet.absoluteFillObject,
    },
    bottomScrim: {
        top: "45%",
    },
    spinner: {
        position: "absolute",
        alignSelf: "center",
    },
    mark: {
        position: "absolute",
        right: SCREEN_MARGIN,
    },
    text: {
        position: "absolute",
        left: SCREEN_MARGIN + 4,
        right: SCREEN_MARGIN + 4,
        bottom: 20,
    },
    meta: {
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 12,
    },
    resort: {
        fontSize: 30,
        lineHeight: 36,
        fontWeight: "800",
        color: Colors.onMedia,
    },
    captionRow: {
        flexDirection: "row",
        flex: 1,
        alignItems: "center",
        gap: 5,
        paddingBottom: 6,
    },
    caption: {
        flexShrink: 1,
        fontSize: 15,
        fontWeight: "500",
        color: Colors.onMedia,
    },
    date: {
        fontFamily: NUMERAL_FONT,
        fontSize: 40,
        lineHeight: 44,
        color: Colors.onMedia,
    },
});
