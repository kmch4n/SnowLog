import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Colors } from "@/constants/colors";
import { useTranslation } from "@/i18n/useTranslation";

interface BulkImportPreparingProps {
    /** false の間は空の背景だけ。すぐ終わる準備で画面がちらつかないようにする */
    isVisible: boolean;
    isStopRequested: boolean;
    onRequestStop: () => void;
}

/**
 * 一括インポートの準備中（ピッカーを閉じた直後、iCloud から取得している間）の表示
 */
export function BulkImportPreparing({
    isVisible,
    isStopRequested,
    onRequestStop,
}: BulkImportPreparingProps) {
    const { t } = useTranslation();

    if (!isVisible) {
        return <View style={styles.preparingContainer} />;
    }
    return (
        <View style={styles.preparingContainer}>
            <ActivityIndicator size="large" color={Colors.alpineBlue} />
            <Text style={styles.preparingTitle}>{t("import.preparingTitle")}</Text>
            <Text style={styles.preparingSubtitle}>{t("import.preparingSubtitle")}</Text>
            <Text style={styles.preparingHint}>{t("import.preparingHint")}</Text>
            <TouchableOpacity
                style={[
                    styles.preparingStopButton,
                    isStopRequested && styles.preparingStopButtonDisabled,
                ]}
                onPress={onRequestStop}
                disabled={isStopRequested}
                accessibilityRole="button"
            >
                <Text style={styles.preparingStopButtonText}>
                    {isStopRequested ? t("import.bulk.stopRequested") : t("import.bulk.stopButton")}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    preparingContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 32,
        gap: 16,
        backgroundColor: Colors.glacierWhite,
    },
    preparingTitle: {
        fontSize: 17,
        fontWeight: "700",
        color: Colors.textPrimary,
    },
    preparingSubtitle: {
        fontSize: 13,
        color: Colors.textSecondary,
        textAlign: "center",
        lineHeight: 20,
    },
    preparingHint: {
        fontSize: 12,
        color: Colors.textTertiary,
        textAlign: "center",
        lineHeight: 18,
    },
    preparingStopButton: {
        minWidth: 160,
        backgroundColor: Colors.freshSnow,
        borderWidth: 1,
        borderColor: Colors.error,
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
        alignItems: "center",
        marginTop: 8,
    },
    preparingStopButtonDisabled: {
        borderColor: Colors.textTertiary,
        opacity: 0.7,
    },
    preparingStopButtonText: {
        fontSize: 14,
        fontWeight: "700",
        color: Colors.error,
    },
});
