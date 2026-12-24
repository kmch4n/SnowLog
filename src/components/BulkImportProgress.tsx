import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Colors } from "@/constants/colors";
import { NUMERAL_FONT, Radius, Type } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";

interface BulkImportProgressProps {
    current: number;
    total: number;
    skippedCount: number;
    errorCount: number;
    currentFilename?: string;
    stepLabel?: string;
    remainingLabel?: string;
    elapsedLabel?: string;
    isStopRequested: boolean;
    onRequestStop: () => void;
}

/**
 * 一括インポートのプログレス表示
 */
export function BulkImportProgress({
    current,
    total,
    skippedCount,
    errorCount,
    currentFilename,
    stepLabel,
    remainingLabel,
    elapsedLabel,
    isStopRequested,
    onRequestStop,
}: BulkImportProgressProps) {
    const { t } = useTranslation();
    const progress = total > 0 ? current / total : 0;

    return (
        <View style={styles.container}>
            <Text
                style={styles.count}
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                adjustsFontSizeToFit
            >
                {t("import.bulk.progressLabel", { current, total })}
            </Text>
            <Text style={styles.title}>{t("import.bulk.progressTitle")}</Text>

            {/* プログレスバー */}
            <View style={styles.barBackground}>
                <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>

            {currentFilename && (
                <Text style={styles.filename} numberOfLines={1}>
                    {t("import.bulk.currentFile", { filename: currentFilename })}
                </Text>
            )}

            {stepLabel && <Text style={styles.stepText}>{stepLabel}</Text>}
            {remainingLabel && <Text style={styles.remainingText}>{remainingLabel}</Text>}
            {elapsedLabel && <Text style={styles.elapsedText}>{elapsedLabel}</Text>}

            {/* スキップ・エラーカウント */}
            <View style={styles.statsRow}>
                {skippedCount > 0 && (
                    <Text style={styles.statText}>
                        {t("import.bulk.skippedAlreadyImported", { count: skippedCount })}
                    </Text>
                )}
                {errorCount > 0 && (
                    <Text style={[styles.statText, styles.errorText]}>
                        {t("import.bulk.summaryError", { count: errorCount })}
                    </Text>
                )}
            </View>

            <Button
                variant="dangerSoft"
                label={isStopRequested ? t("import.bulk.stopRequested") : t("import.bulk.stopButton")}
                onPress={onRequestStop}
                disabled={isStopRequested}
                style={styles.stopButton}
            />
            <Text style={styles.stopHint}>{t("import.bulk.stopHint")}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 32,
    },
    count: {
        fontFamily: NUMERAL_FONT,
        fontSize: 72,
        lineHeight: 78,
        color: Colors.ink,
    },
    title: {
        ...Type.headline,
        color: Colors.ink,
        marginBottom: 24,
    },
    barBackground: {
        width: "100%",
        height: 10,
        backgroundColor: Colors.fill,
        borderRadius: Radius.capsule,
        overflow: "hidden",
    },
    barFill: {
        height: "100%",
        backgroundColor: Colors.accent,
        borderRadius: Radius.capsule,
    },
    filename: {
        fontSize: 14,
        color: Colors.inkSecondary,
        marginTop: 16,
        maxWidth: "100%",
    },
    stepText: {
        fontSize: 15,
        lineHeight: 21,
        color: Colors.ink,
        textAlign: "center",
        marginTop: 8,
    },
    remainingText: {
        fontSize: 14,
        color: Colors.inkSecondary,
        marginTop: 8,
    },
    elapsedText: {
        fontSize: 14,
        color: Colors.inkSecondary,
        marginTop: 4,
        fontVariant: ["tabular-nums"],
    },
    statsRow: {
        marginTop: 16,
        alignItems: "center",
        gap: 4,
    },
    statText: {
        fontSize: 14,
        color: Colors.inkSecondary,
    },
    errorText: {
        color: Colors.danger,
    },
    stopButton: {
        marginTop: 28,
    },
    stopHint: {
        ...Type.footnote,
        lineHeight: 18,
        color: Colors.inkSecondary,
        textAlign: "center",
        marginTop: 10,
    },
});
