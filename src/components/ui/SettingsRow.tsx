import { StyleSheet, Text, View } from "react-native";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius, SCREEN_MARGIN } from "@/constants/theme";
import { Icon, type IconName } from "./Icon";
import { PressableScale } from "./PressableScale";

const TILE = 32;

/** Leading inset for dividers, so they start under the label. */
export const SETTINGS_DIVIDER_INSET = SCREEN_MARGIN + TILE + 14;

interface SettingsRowProps {
    icon: IconName;
    tileColor: string;
    label: string;
    description: string;
    onPress: () => void;
    disabled?: boolean;
    /** Rows that open a screen show a chevron; actions do not */
    showsChevron?: boolean;
}

/** Settings row: symbol on a coloured tile, label, one line of help. */
export function SettingsRow({
    icon,
    tileColor,
    label,
    description,
    onPress,
    disabled = false,
    showsChevron = true,
}: SettingsRowProps) {
    return (
        <PressableScale
            style={[styles.row, disabled && styles.disabled]}
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${description}`}
            accessibilityState={{ disabled }}
        >
            <View style={[styles.tile, { backgroundColor: tileColor }]}>
                <Icon name={icon} size={17} weight="medium" color={Colors.onMedia} fallback="" />
            </View>
            <View style={styles.text}>
                <Text style={styles.label}>{label}</Text>
                <Text style={styles.description}>{description}</Text>
            </View>
            {showsChevron && (
                <Icon
                    name={IconNames.chevronRight}
                    size={14}
                    weight="semibold"
                    color={Colors.inkTertiary}
                    fallback="›"
                />
            )}
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 64,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 12,
    },
    disabled: {
        opacity: 0.5,
    },
    tile: {
        width: TILE,
        height: TILE,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: Radius.tile,
    },
    text: {
        flex: 1,
    },
    label: {
        fontSize: 17,
        color: Colors.ink,
    },
    description: {
        fontSize: 13,
        lineHeight: 18,
        color: Colors.inkSecondary,
        marginTop: 1,
    },
});
