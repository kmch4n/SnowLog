import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Colors } from "@/constants/colors";

interface PlaybackNoticeProps {
    testID?: string;
    title: string;
    body: string;
    actionLabel: string;
    onAction: () => void;
}

/** プレイヤーの位置に出す案内。再生できない理由と、次にできる操作を 1 つ示す */
export function PlaybackNotice({ testID, title, body, actionLabel, onAction }: PlaybackNoticeProps) {
    return (
        <View testID={testID} style={styles.panel}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.body}>{body}</Text>
            <TouchableOpacity onPress={onAction} accessibilityRole="button" style={styles.button}>
                <Text style={styles.buttonText}>{actionLabel}</Text>
            </TouchableOpacity>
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
