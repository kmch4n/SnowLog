import { Link } from "expo-router";
import {
    Platform,
    StyleSheet,
    View,
    type AccessibilityActionEvent,
    type StyleProp,
    type ViewStyle,
} from "react-native";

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

    const favoriteLabel = t(
        video.isFavorite === 1 ? "home.menu.unfavorite" : "home.menu.favorite"
    );
    const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
        switch (event.nativeEvent.actionName) {
            case "select":
                return actions.onStartSelection(video);
            case "favorite":
                return actions.isBusy ? undefined : actions.onToggleFavorite(video);
            case "delete":
                return actions.isBusy ? undefined : actions.onDelete(video);
        }
    };

    return (
        // Link.Menu wraps its trigger in a zero-size native view, which UIKit leaves out
        // of the accessibility tree together with the card (expo/expo#46875, fixed in
        // SDK 58), and it lays its menu items out beside the card, where a parent's `gap`
        // would count them. This view is the card for VoiceOver and for the layout.
        <View
            testID="video-card"
            accessible
            accessibilityRole="button"
            accessibilityLabel={describe(video)}
            onAccessibilityTap={() => actions.onOpen(video)}
            accessibilityActions={[
                { name: "favorite", label: favoriteLabel },
                { name: "select", label: t("home.menu.select") },
                { name: "delete", label: t("common.delete") },
            ]}
            onAccessibilityAction={handleAccessibilityAction}
            style={style}
        >
            <Link href={{ pathname: "/video/[id]", params: { id: video.id } }} asChild>
                <Link.Trigger>
                    <PressableScale
                        // Without a long-press handler, Pressable would also open the
                        // video when the finger lifts after the menu appeared.
                        onLongPress={swallow}
                        accessible={false}
                        style={styles.content}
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
                        {favoriteLabel}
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
        </View>
    );
}

const styles = StyleSheet.create({
    // Fills a card of fixed height (the hero) and otherwise takes the content's height
    content: {
        flexGrow: 1,
    },
});
