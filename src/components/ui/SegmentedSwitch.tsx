import { Pressable, StyleSheet, Text, View } from "react-native";

import { Colors } from "@/constants/colors";
import { Radius } from "@/constants/theme";
import { hapticSelection } from "@/services/hapticsService";
import { GlassSurface } from "./GlassSurface";

interface SegmentedSwitchProps<T extends string> {
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    disabled?: boolean;
}

/** Glass capsule with one choice selected. Floats over content, e.g. in a navigation bar. */
export function SegmentedSwitch<T extends string>({
    options,
    value,
    onChange,
    disabled = false,
}: SegmentedSwitchProps<T>) {
    return (
        <GlassSurface variant="toolbar" style={styles.capsule}>
            <View style={[styles.row, disabled && styles.disabled]}>
                {options.map((option) => {
                    const isSelected = option.value === value;
                    return (
                        <Pressable
                            key={option.value}
                            onPress={() => {
                                if (isSelected) return;
                                hapticSelection();
                                onChange(option.value);
                            }}
                            disabled={disabled}
                            hitSlop={{ top: 6, bottom: 6 }}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected, disabled }}
                            style={[styles.segment, isSelected && styles.segmentSelected]}
                        >
                            <Text
                                style={[styles.label, isSelected && styles.labelSelected]}
                                maxFontSizeMultiplier={1.2}
                                numberOfLines={1}
                            >
                                {option.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </GlassSurface>
    );
}

const styles = StyleSheet.create({
    capsule: {
        borderRadius: Radius.capsule,
        overflow: "hidden",
    },
    row: {
        flexDirection: "row",
        padding: 3,
    },
    disabled: {
        opacity: 0.5,
    },
    segment: {
        minHeight: 34,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: Radius.capsule,
    },
    segmentSelected: {
        backgroundColor: Colors.surface,
    },
    label: {
        fontSize: 14,
        fontWeight: "500",
        color: Colors.ink,
    },
    labelSelected: {
        fontWeight: "700",
    },
});
