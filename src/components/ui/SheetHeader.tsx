import { StyleSheet, Text, View } from "react-native";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { MIN_TOUCH, Radius, SCREEN_MARGIN, Type } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import { Icon } from "./Icon";
import { PressableScale } from "./PressableScale";

interface SheetHeaderProps {
    title: string;
    onClose: () => void;
    closeTestID?: string;
    /** What the close button announces; "Close" when omitted */
    closeLabel?: string;
    confirm?: { label: string; onPress: () => void; testID?: string };
    disabled?: boolean;
}

/** Title row of a page sheet: close on the left, the confirming action on the right. */
export function SheetHeader({
    title,
    onClose,
    closeTestID,
    closeLabel,
    confirm,
    disabled = false,
}: SheetHeaderProps) {
    const { t } = useTranslation();
    return (
        <View style={styles.row}>
            <View style={styles.side}>
                <PressableScale
                    testID={closeTestID}
                    onPress={onClose}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={closeLabel ?? t("a11y.iconClose")}
                    accessibilityState={{ disabled }}
                    style={styles.close}
                >
                    <Icon
                        name={IconNames.xmark}
                        size={16}
                        weight="semibold"
                        color={Colors.ink}
                        fallback="×"
                    />
                </PressableScale>
            </View>
            <Text
                style={styles.title}
                numberOfLines={1}
                accessibilityRole="header"
                maxFontSizeMultiplier={1.5}
            >
                {title}
            </Text>
            <View style={[styles.side, styles.trailing]}>
                {confirm && (
                    <PressableScale
                        testID={confirm.testID}
                        onPress={confirm.onPress}
                        disabled={disabled}
                        accessibilityRole="button"
                        accessibilityState={{ disabled }}
                        style={[styles.confirm, disabled && styles.disabled]}
                    >
                        <Text style={styles.confirmText} maxFontSizeMultiplier={1.3}>
                            {confirm.label}
                        </Text>
                    </PressableScale>
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 12,
    },
    side: {
        minWidth: 72,
        alignItems: "flex-start",
    },
    trailing: {
        alignItems: "flex-end",
    },
    close: {
        width: MIN_TOUCH,
        height: MIN_TOUCH,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: Radius.capsule,
        backgroundColor: Colors.fill,
    },
    title: {
        ...Type.headline,
        flex: 1,
        textAlign: "center",
        color: Colors.ink,
    },
    confirm: {
        minHeight: MIN_TOUCH,
        justifyContent: "center",
        paddingHorizontal: 18,
        borderRadius: Radius.capsule,
        backgroundColor: Colors.accent,
    },
    disabled: {
        opacity: 0.4,
    },
    confirmText: {
        ...Type.headline,
        fontSize: 16,
        color: Colors.onAccent,
    },
});
