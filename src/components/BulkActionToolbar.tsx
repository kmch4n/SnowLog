import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { MIN_TOUCH, Radius, SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import { GlassSurface } from "./ui/GlassSurface";
import { Icon, type IconName } from "./ui/Icon";
import { PressableScale } from "./ui/PressableScale";

interface BulkActionToolbarProps {
    selectedCount: number;
    onToggleFavorite: () => void;
    onDelete: () => void;
    onCancel: () => void;
    isProcessing: boolean;
}

/** Height of the native tab bar, which `useSafeAreaInsets` does not include. */
const TAB_BAR_HEIGHT = 50;

/** Floating capsule shown during bulk selection: favourite, delete and cancel. */
export function BulkActionToolbar({
    selectedCount,
    onToggleFavorite,
    onDelete,
    onCancel,
    isProcessing,
}: BulkActionToolbarProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const isEmpty = selectedCount === 0;

    return (
        <View
            style={[styles.position, { bottom: insets.bottom + TAB_BAR_HEIGHT + 12 }]}
            pointerEvents="box-none"
        >
            <GlassSurface variant="toolbar" style={styles.capsule}>
                {isProcessing ? (
                    <View style={styles.processing}>
                        <ActivityIndicator size="small" color={Colors.ink} />
                        <Text style={styles.processingText}>{t("common.processing")}</Text>
                    </View>
                ) : (
                    <View style={styles.row}>
                        <ToolbarButton
                            icon={IconNames.xmark}
                            color={Colors.ink}
                            fallback="×"
                            label={t("common.cancel")}
                            onPress={onCancel}
                        />
                        <Text style={styles.count} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                            {t("bulkToolbar.selectedCount", { count: selectedCount })}
                        </Text>
                        <ToolbarButton
                            icon={IconNames.starFill}
                            color={Colors.gold}
                            fallback="★"
                            label={t("bulkToolbar.favorite")}
                            onPress={onToggleFavorite}
                            disabled={isEmpty}
                        />
                        <ToolbarButton
                            icon={IconNames.trash}
                            color={Colors.danger}
                            fallback="🗑"
                            label={t("common.delete")}
                            onPress={onDelete}
                            disabled={isEmpty}
                        />
                    </View>
                )}
            </GlassSurface>
        </View>
    );
}

interface ToolbarButtonProps {
    icon: IconName;
    color: string;
    fallback: string;
    label: string;
    onPress: () => void;
    disabled?: boolean;
}

function ToolbarButton({
    icon,
    color,
    fallback,
    label,
    onPress,
    disabled = false,
}: ToolbarButtonProps) {
    return (
        <PressableScale
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            style={[styles.button, disabled && styles.buttonDisabled]}
        >
            <Icon name={icon} size={20} weight="semibold" color={color} fallback={fallback} />
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    position: {
        position: "absolute",
        left: SCREEN_MARGIN,
        right: SCREEN_MARGIN,
    },
    capsule: {
        borderRadius: Radius.capsule,
        overflow: "hidden",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        padding: 6,
    },
    processing: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 56,
    },
    count: {
        flex: 1,
        textAlign: "center",
        fontSize: 15,
        fontWeight: "600",
        color: Colors.ink,
    },
    processingText: {
        fontSize: 15,
        color: Colors.ink,
    },
    button: {
        width: MIN_TOUCH + 4,
        height: MIN_TOUCH,
        alignItems: "center",
        justifyContent: "center",
    },
    buttonDisabled: {
        opacity: 0.35,
    },
});
