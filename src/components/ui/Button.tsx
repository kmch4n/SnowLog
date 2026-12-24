import {
    ActivityIndicator,
    StyleSheet,
    Text,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { Colors } from "@/constants/colors";
import { Radius, Type } from "@/constants/theme";
import { PressableScale } from "./PressableScale";

type ButtonVariant = "primary" | "soft" | "danger" | "dangerSoft";

interface ButtonProps {
    label: string;
    onPress: () => void;
    variant?: ButtonVariant;
    disabled?: boolean;
    /** Replaces the label with a spinner and blocks presses */
    isBusy?: boolean;
    accessibilityLabel?: string;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}

const BACKGROUND: Record<ButtonVariant, string> = {
    primary: Colors.accent,
    soft: Colors.accentSoft,
    danger: Colors.danger,
    dangerSoft: Colors.dangerSoft,
};

const FOREGROUND: Record<ButtonVariant, string> = {
    primary: Colors.onAccent,
    soft: Colors.accent,
    danger: Colors.onAccent,
    dangerSoft: Colors.danger,
};

/** Capsule button for a screen's main actions. */
export function Button({
    label,
    onPress,
    variant = "primary",
    disabled = false,
    isBusy = false,
    accessibilityLabel,
    testID,
    style,
}: ButtonProps) {
    const isInactive = disabled || isBusy;
    return (
        <PressableScale
            testID={testID}
            onPress={onPress}
            disabled={isInactive}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ disabled: isInactive, busy: isBusy }}
            style={[
                styles.button,
                { backgroundColor: BACKGROUND[variant] },
                disabled && styles.disabled,
                style,
            ]}
        >
            {isBusy ? (
                <ActivityIndicator size="small" color={FOREGROUND[variant]} />
            ) : (
                <Text style={[styles.label, { color: FOREGROUND[variant] }]}>{label}</Text>
            )}
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    button: {
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 22,
        paddingVertical: 10,
        borderRadius: Radius.capsule,
    },
    disabled: {
        opacity: 0.4,
    },
    label: {
        ...Type.headline,
        textAlign: "center",
    },
});
