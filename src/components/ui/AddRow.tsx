import { StyleSheet, TextInput, View } from "react-native";

import { Colors } from "@/constants/colors";
import { Radius, SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import { Button } from "./Button";

interface AddRowProps {
    value: string;
    onChangeText: (text: string) => void;
    onAdd: () => void;
    placeholder: string;
    inputTestID?: string;
    buttonTestID?: string;
    /** Docks at the bottom of a screen, above the home indicator */
    bottomInset?: number;
}

/** Text field and Add button docked under a list. */
export function AddRow({
    value,
    onChangeText,
    onAdd,
    placeholder,
    inputTestID,
    buttonTestID,
    bottomInset = 0,
}: AddRowProps) {
    const { t } = useTranslation();
    return (
        <View style={[styles.row, { paddingBottom: 12 + bottomInset }]}>
            <TextInput
                testID={inputTestID}
                style={styles.input}
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                placeholderTextColor={Colors.inkTertiary}
                returnKeyType="done"
                onSubmitEditing={onAdd}
            />
            <Button
                testID={buttonTestID}
                label={t("common.add")}
                onPress={onAdd}
                disabled={!value.trim()}
                style={styles.button}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: SCREEN_MARGIN,
        paddingTop: 12,
        backgroundColor: Colors.surface,
    },
    input: {
        flex: 1,
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 16,
        color: Colors.ink,
        borderRadius: Radius.control,
        backgroundColor: Colors.fill,
    },
    button: {
        minHeight: 48,
    },
});
