import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Colors } from "@/constants/colors";
import { Type } from "@/constants/theme";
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
            <ActivityIndicator size="large" color={Colors.accent} />
            <Text style={styles.preparingTitle}>{t("import.preparingTitle")}</Text>
            <Text style={styles.preparingSubtitle}>{t("import.preparingSubtitle")}</Text>
            <Text style={styles.preparingHint}>{t("import.preparingHint")}</Text>
            <Button
                variant="dangerSoft"
                label={isStopRequested ? t("import.bulk.stopRequested") : t("import.bulk.stopButton")}
                onPress={onRequestStop}
                disabled={isStopRequested}
                style={styles.preparingStopButton}
            />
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
        backgroundColor: Colors.canvas,
    },
    preparingTitle: {
        ...Type.title,
        fontSize: 20,
        textAlign: "center",
        color: Colors.ink,
    },
    preparingSubtitle: {
        fontSize: 15,
        color: Colors.inkSecondary,
        textAlign: "center",
        lineHeight: 22,
    },
    preparingHint: {
        ...Type.footnote,
        color: Colors.inkSecondary,
        textAlign: "center",
        lineHeight: 18,
    },
    preparingStopButton: {
        marginTop: 8,
    },
});
