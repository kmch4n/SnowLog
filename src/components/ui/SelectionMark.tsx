import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius } from "@/constants/theme";
import { Icon } from "./Icon";

/** Round check shown on selectable cards. The card itself announces its state. */
export function SelectionMark({
    isSelected,
    style,
}: {
    isSelected: boolean;
    style?: StyleProp<ViewStyle>;
}) {
    return (
        <View style={[styles.mark, isSelected && styles.markSelected, style]}>
            {isSelected && (
                <Icon
                    name={IconNames.checkmark}
                    size={13}
                    weight="bold"
                    color={Colors.onAccent}
                    fallback="✓"
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    mark: {
        width: 26,
        height: 26,
        borderRadius: Radius.capsule,
        borderWidth: 2,
        borderColor: Colors.onMedia,
        backgroundColor: Colors.scrimSoft,
        alignItems: "center",
        justifyContent: "center",
    },
    markSelected: {
        backgroundColor: Colors.accent,
    },
});
