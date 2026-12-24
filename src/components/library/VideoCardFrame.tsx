import { Link } from "expo-router";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { useVideoLabel } from "@/hooks/useVideoLabel";
import { useTranslation } from "@/i18n/useTranslation";
import type { VideoWithTags } from "@/types";

/** What a card on Home can do. Handlers take the video, so one object serves every card. */
export interface VideoCardActions {
    isSelectionMode: boolean;
    selectedIds: ReadonlySet<string>;
    /** No deletion or favourite change may start while another one runs */
    isBusy: boolean;
    onOpen: (video: VideoWithTags) => void;
    onToggleSelected: (video: VideoWithTags) => void;
    onStartSelection: (video: VideoWithTags) => void;
    onToggleFavorite: (video: VideoWithTags) => void;
    onDelete: (video: VideoWithTags) => void;
}

interface VideoCardFrameProps {
    video: VideoWithTags;
    actions: VideoCardActions;
    style?: StyleProp<ViewStyle>;
    children: React.ReactNode;
}

const swallow = () => {};

/**
 * Touch behaviour shared by the hero, the grid cards and the list rows: open or
 * toggle on tap, and a native context menu on long press (selection elsewhere).
 */
export function VideoCardFrame({ video, actions, style, children }: VideoCardFrameProps) {
    const { t } = useTranslation();
    const describe = useVideoLabel();
    const isSelected = actions.selectedIds.has(video.id);

    if (actions.isSelectionMode) {
        return (
            <PressableScale
                testID="video-card"
                onPress={() => actions.onToggleSelected(video)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={describe(video)}
                style={style}
            >
                {children}
            </PressableScale>
        );
    }

    if (Platform.OS !== "ios") {
        return (
            <PressableScale
                testID="video-card"
                onPress={() => actions.onOpen(video)}
                onLongPress={() => actions.onStartSelection(video)}
                accessibilityRole="button"
                accessibilityLabel={describe(video)}
                style={style}
            >
                {children}
            </PressableScale>
        );
    }

    return (
        <Link href={{ pathname: "/video/[id]", params: { id: video.id } }} asChild>
            <Link.Trigger>
                <PressableScale
                    testID="video-card"
                    // Without a long-press handler, Pressable would also open the
                    // video when the finger lifts after the menu appeared.
                    onLongPress={swallow}
                    accessibilityRole="button"
                    accessibilityLabel={describe(video)}
                    style={style}
                >
                    <View style={styles.content}>{children}</View>
                </PressableScale>
            </Link.Trigger>
            <Link.Menu>
                <Link.MenuAction
                    icon={video.isFavorite === 1 ? "star.slash" : "star"}
                    disabled={actions.isBusy}
                    onPress={() => actions.onToggleFavorite(video)}
                >
                    {t(video.isFavorite === 1 ? "home.menu.unfavorite" : "home.menu.favorite")}
                </Link.MenuAction>
                <Link.MenuAction
                    icon="checkmark.circle"
                    onPress={() => actions.onStartSelection(video)}
                >
                    {t("home.menu.select")}
                </Link.MenuAction>
                <Link.MenuAction
                    icon="trash"
                    destructive
                    disabled={actions.isBusy}
                    onPress={() => actions.onDelete(video)}
                >
                    {t("common.delete")}
                </Link.MenuAction>
            </Link.Menu>
        </Link>
    );
}

const styles = StyleSheet.create({
    content: {
        flex: 1,
    },
});
