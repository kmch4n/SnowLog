import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Colors } from "@/constants/colors";
import { useTranslation } from "@/i18n/useTranslation";

interface PlaybackNoticeProps {
    testID?: string;
    title: string;
    body?: string;
    /** 省くとボタンを出さない */
    actionLabel?: string;
    onAction?: () => void;
    isBusy?: boolean;
}

/** プレイヤーの位置に出す案内。再生できない理由と、できる操作があれば 1 つ示す */
export function PlaybackNotice({
    testID,
    title,
    body,
    actionLabel,
    onAction,
    isBusy = false,
}: PlaybackNoticeProps) {
    const { t } = useTranslation();
    return (
        <View testID={testID} style={styles.panel}>
            <Text style={styles.title}>{title}</Text>
            {body && <Text style={styles.body}>{body}</Text>}
            {actionLabel && (
                <TouchableOpacity
                    onPress={onAction}
                    disabled={isBusy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: isBusy, busy: isBusy }}
                    style={styles.button}
                >
                    <Text style={styles.buttonText}>{isBusy ? t("common.loading") : actionLabel}</Text>
                </TouchableOpacity>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    panel: {
        paddingVertical: 20,
        paddingHorizontal: 24,
        gap: 8,
        backgroundColor: Colors.alpineBlueDark,
        alignItems: "center",
    },
    title: {
        color: Colors.headerText,
        fontSize: 14,
        textAlign: "center",
    },
    body: {
        color: Colors.headerText,
        fontSize: 13,
        opacity: 0.8,
        textAlign: "center",
    },
    button: {
        marginTop: 4,
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: 18,
        borderRadius: 22,
        backgroundColor: Colors.alpineBlue,
    },
    buttonText: {
        color: Colors.headerText,
        fontSize: 13,
        fontWeight: "600",
    },
});
