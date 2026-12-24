import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Colors } from "@/constants/colors";

interface ScrimProps {
    /** Edge where the shade is strongest */
    edge: "top" | "bottom";
    strength?: "soft" | "strong";
    style?: StyleProp<ViewStyle>;
}

/** Gradient shade that keeps text over footage readable. Never takes touches. */
export function Scrim({ edge, strength = "strong", style }: ScrimProps) {
    const color = strength === "strong" ? Colors.scrimStrong : Colors.scrimSoft;
    const gradient = `linear-gradient(to ${edge}, transparent, ${color})`;
    return (
        <View
            pointerEvents="none"
            style={[
                StyleSheet.absoluteFill,
                Platform.OS === "web"
                    ? ({ backgroundImage: gradient } as ViewStyle)
                    : { experimental_backgroundImage: gradient },
                style,
            ]}
        />
    );
}
