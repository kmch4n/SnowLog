import { StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";

import { Colors } from "@/constants/colors";
import { Radius } from "@/constants/theme";
import { PressableScale } from "./PressableScale";

interface ChipProps {
    label: string;
    isSelected?: boolean;
    onPress: () => void;
    disabled?: boolean;
    accessibilityLabel?: string;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}

/** Capsule that toggles or picks a value. */
export function Chip({
    label,
    isSelected = false,
    onPress,
    disabled = false,
    accessibilityLabel,
    testID,
    style,
}: ChipProps) {
    return (
        <PressableScale
            testID={testID}
            onPress={onPress}
            disabled={disabled}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled }}
            accessibilityLabel={accessibilityLabel}
            style={[styles.chip, isSelected && styles.chipSelected, style]}
        >
            <Text style={[styles.label, isSelected && styles.labelSelected]} numberOfLines={1}>
                {label}
            </Text>
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    chip: {
        minHeight: 36,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: Radius.capsule,
        backgroundColor: Colors.fill,
    },
    chipSelected: {
        backgroundColor: Colors.accent,
    },
    label: {
        fontSize: 14,
        fontWeight: "600",
        color: Colors.inkSecondary,
    },
    labelSelected: {
        color: Colors.onAccent,
    },
});
