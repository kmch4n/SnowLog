import { useNavigation } from "@react-navigation/native";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { BulkImportPreparing } from "@/components/BulkImportPreparing";
import { BulkImportProgress } from "@/components/BulkImportProgress";
import { GpsConfirmationDialog } from "@/components/GpsConfirmationDialog";
import { SkiResortSearch } from "@/components/SkiResortSearch";
import { TagSelector } from "@/components/TagSelector";
import { TechniqueSelector } from "@/components/TechniqueSelector";
import { Colors } from "@/constants/colors";
import { BULK_SELECTION_LIMIT, useBulkVideoImport } from "@/hooks/useBulkVideoImport";
import { useSingleVideoSave } from "@/hooks/useSingleVideoSave";
import { useSkiResortSuggestions } from "@/hooks/useSkiResortSuggestions";
import { useVideoSelection } from "@/hooks/useVideoSelection";
import { useTranslation } from "@/i18n/useTranslation";
import { formatElapsedMmSs, formatRemainingTime } from "@/utils/bulkImportProgressUtils";
import { formatDate, formatDateTime, formatDuration } from "@/utils/dateUtils";

/**
 * 動画インポート画面（モーダル）
 *
 * 流れ:
 * 1. カメラロールから動画を選択（useVideoSelection）
 * 2. サムネイル・日時を自動取得
 * 3. スキー場名・タグ・メモを入力（この画面のフォーム）
 * 4. 保存（useSingleVideoSave）
 *
 * 一括インポートは useBulkVideoImport が持ち、この画面は phase に応じて表示を切り替える。
 */
export default function VideoImportScreen() {
    const navigation = useNavigation();
    const { t, locale } = useTranslation();
    const bulk = useBulkVideoImport();

    const [title, setTitle] = useState("");
    const [skiResortName, setSkiResortName] = useState<string | null>(null);
    const [isSkiResortFromGpsSuggestion, setIsSkiResortFromGpsSuggestion] = useState(false);
    const [techniques, setTechniques] = useState<string[]>([]);
    const [tagIds, setTagIds] = useState<number[]>([]);
    const [memo, setMemo] = useState("");
    const selection = useVideoSelection({
        onNewPick: () => {
            setSkiResortName(null);
            setIsSkiResortFromGpsSuggestion(false);
        },
    });
    const { isSaving, save } = useSingleVideoSave(selection, {
        title,
        skiResortName,
        isSkiResortFromGpsSuggestion,
        memo,
        tagIds,
        techniques,
    });
    const { asset: selectedAsset, capturedAt } = selection;

    // Block navigation while importing
    const isImportBlocked =
        bulk.phase === "preparing" || bulk.phase === "importing" || isSaving;

    useEffect(() => {
        if (!isImportBlocked) return;
        const unsubscribe = navigation.addListener("beforeRemove", (e: { preventDefault: () => void }) => {
            if (bulk.completionExitRef.current) return;
            e.preventDefault();
            Alert.alert(
                t("import.importingBlocked.title"),
                t("import.importingBlocked.body")
            );
        });
        return unsubscribe;
    }, [bulk.completionExitRef, isImportBlocked, navigation, t]);

    useEffect(() => {
        if (isImportBlocked) {
            navigation.setOptions({
                title: t("import.titleImporting"),
                headerLeft: () => null,
                gestureEnabled: false,
            });
        } else {
            navigation.setOptions({
                title: t("import.title"),
                headerLeft: undefined,
                gestureEnabled: true,
            });
        }
    }, [isImportBlocked, navigation, t]);

    const resortSuggestionGroups = useSkiResortSuggestions({
        capturedAt,
        currentValue: skiResortName,
    });

    // 準備中 → ピッカー完了直後のiCloudダウンロード待ち画面
    if (bulk.phase === "preparing") {
        return (
            <BulkImportPreparing
                isVisible={bulk.showPreparingUI}
                isStopRequested={bulk.isStopRequested}
                onRequestStop={bulk.requestStop}
            />
        );
    }

    // 一括インポート中 → プログレス表示
    if (bulk.phase === "importing") {
        return (
            <View style={styles.container}>
                <BulkImportProgress
                    current={bulk.progress.current}
                    total={bulk.progress.total}
                    skippedCount={bulk.skippedCount}
                    errorCount={bulk.errorCount}
                    currentFilename={bulk.currentFilename}
                    stepLabel={bulk.step ? t(`import.bulk.steps.${bulk.step}`) : undefined}
                    remainingLabel={
                        bulk.etaMs != null
                            ? t("import.bulk.remainingTime", {
                                time: formatRemainingTime(bulk.etaMs, t),
                            })
                            : t("import.bulk.remainingUnknown")
                    }
                    elapsedLabel={t("import.bulk.elapsedTime", {
                        time: formatElapsedMmSs(bulk.importingElapsedMs),
                    })}
                    isStopRequested={bulk.isStopRequested}
                    onRequestStop={bulk.requestStop}
                />
            </View>
        );
    }

    // 一括インポート後 → GPS 確認
    if (bulk.phase === "gps-confirm") {
        return (
            <View style={styles.container}>
                <GpsConfirmationDialog
                    groups={bulk.gpsGroups}
                    noGpsCount={bulk.noGpsCount}
                    onToggleGroup={bulk.toggleGpsGroup}
                    onConfirm={bulk.confirmGps}
                    onSkip={bulk.skipGps}
                    isApplying={bulk.isApplyingGps}
                />
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <ScrollView
                contentContainerStyle={styles.scroll}
                keyboardShouldPersistTaps="always"
                nestedScrollEnabled
            >
                {/* 動画選択エリア */}
                <TouchableOpacity
                    style={styles.pickButton}
                    onPress={selection.pick}
                    accessibilityRole="button"
                    testID="import-pick-video"
                >
                    {selectedAsset ? (
                        <View style={styles.previewContainer}>
                            {selection.previewUri ? (
                                <Image
                                    testID="import-preview-frame"
                                    source={{ uri: selection.previewUri }}
                                    style={styles.previewImage}
                                    resizeMode="cover"
                                />
                            ) : (
                                <View style={styles.previewImage} />
                            )}
                            <View style={styles.previewMeta}>
                                <Text style={styles.previewFilename} numberOfLines={1}>
                                    {selectedAsset.fileName ?? t("import.fallbackFilename")}
                                </Text>
                                {capturedAt && (
                                    <Text style={styles.previewDate}>
                                        {formatDate(capturedAt, locale)}
                                    </Text>
                                )}
                                {selectedAsset.duration != null && (
                                    <Text style={styles.previewDuration}>
                                        {formatDuration(Math.round(selectedAsset.duration / 1000))}
                                    </Text>
                                )}
                            </View>
                            <TouchableOpacity
                                style={styles.changeButton}
                                onPress={selection.pick}
                                accessibilityRole="button"
                            >
                                <Text style={styles.changeButtonText}>{t("import.changeButton")}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.pickPlaceholder}>
                            <Text style={styles.pickIcon}>🎬</Text>
                            <Text style={styles.pickText}>{t("import.pickPlaceholder")}</Text>
                        </View>
                    )}
                </TouchableOpacity>

                {/* 一括インポートボタン（動画未選択時のみ表示） */}
                {!selectedAsset && (
                    <TouchableOpacity
                        style={styles.bulkButton}
                        onPress={bulk.pickBulk}
                        accessibilityRole="button"
                        testID="import-pick-bulk"
                    >
                        <Text style={styles.bulkButtonText}>
                            {t("import.bulkPickButtonWithLimit", { limit: BULK_SELECTION_LIMIT })}
                        </Text>
                    </TouchableOpacity>
                )}

                {/* Metadata loading indicator */}
                {(selection.isLoadingMeta || selection.isAwaitingPick) && (
                    <View style={styles.metaLoading}>
                        <ActivityIndicator size="small" color={Colors.alpineBlue} />
                        <Text style={styles.metaLoadingText}>{t("import.metaLoading")}</Text>
                    </View>
                )}

                {/* タイトル */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t("import.titleField")}</Text>
                    <TextInput
                        style={styles.titleInput}
                        value={title}
                        onChangeText={setTitle}
                        placeholder={capturedAt != null ? formatDateTime(capturedAt, locale) : t("import.titlePlaceholder")}
                        placeholderTextColor={Colors.textTertiary}
                        returnKeyType="done"
                        numberOfLines={1}
                    />
                </View>

                {/* スキー場名 */}
                <View style={[styles.section, styles.resortSection]}>
                    <Text style={styles.sectionTitle}>{t("import.resortField")}</Text>
                    {/* GPS撮影地からのサジェスト（スキー場未設定かつ GPS検出成功時のみ表示） */}
                    {selection.gpsSuggestions.length > 0 && !skiResortName && (
                        <View style={styles.gpsBanner}>
                            <Text style={styles.gpsBannerLabel}>{t("import.gpsSuggestionLabel")}</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.gpsBannerChips}
                                keyboardShouldPersistTaps="always"
                            >
                                {selection.gpsSuggestions.map((s) => (
                                    <TouchableOpacity
                                        key={s.name}
                                        style={styles.gpsBannerChip}
                                        onPress={() => {
                                            setSkiResortName(s.name);
                                            setIsSkiResortFromGpsSuggestion(true);
                                            selection.dismissGpsSuggestions();
                                        }}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.gpsBannerChipName}>{s.name}</Text>
                                        <Text style={styles.gpsBannerChipDist}>{s.distanceKm.toFixed(1)} km</Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}
                    <SkiResortSearch
                        value={skiResortName}
                        onSelect={(name) => {
                            setSkiResortName(name);
                            setIsSkiResortFromGpsSuggestion(false);
                        }}
                        suggestionGroups={resortSuggestionGroups}
                    />
                </View>

                {/* 滑走種別 */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t("import.techniquesField")}</Text>
                    <TechniqueSelector selected={techniques} onChange={setTechniques} />
                </View>

                {/* タグ */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t("import.tagsField")}</Text>
                    <View style={styles.tagSelectorContainer}>
                        <TagSelector selectedTagIds={tagIds} onChange={setTagIds} />
                    </View>
                </View>

                {/* メモ */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t("import.memoField")}</Text>
                    <TextInput
                        style={styles.memoInput}
                        value={memo}
                        onChangeText={setMemo}
                        placeholder={t("import.memoPlaceholder")}
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                    />
                </View>

                {/* 保存ボタン */}
                <TouchableOpacity
                    style={[
                        styles.saveButton,
                        (!selectedAsset || !selection.stagedUri || selection.isLoadingMeta) && styles.saveButtonDisabled,
                    ]}
                    onPress={save}
                    testID="import-save"
                    disabled={!selectedAsset || isSaving || !selection.stagedUri || selection.isLoadingMeta}
                    accessibilityRole="button"
                    accessibilityLabel={t("import.save")}
                    accessibilityState={{ busy: isSaving }}
                >
                    {isSaving ? (
                        <ActivityIndicator color={Colors.headerText} />
                    ) : (
                        <Text style={styles.saveButtonText}>{t("import.save")}</Text>
                    )}
                </TouchableOpacity>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.glacierWhite,
    },
    scroll: {
        padding: 16,
        paddingBottom: 40,
    },
    pickButton: {
        backgroundColor: Colors.freshSnow,
        borderRadius: 12,
        marginBottom: 16,
        overflow: "hidden",
        borderWidth: 2,
        borderColor: Colors.border,
        borderStyle: "dashed",
    },
    pickPlaceholder: {
        height: 160,
        justifyContent: "center",
        alignItems: "center",
        gap: 8,
    },
    pickIcon: {
        fontSize: 36,
    },
    pickText: {
        fontSize: 15,
        color: Colors.textSecondary,
    },
    previewContainer: {
        flexDirection: "row",
        padding: 12,
        alignItems: "center",
        gap: 12,
    },
    previewImage: {
        width: 80,
        height: 60,
        borderRadius: 6,
        backgroundColor: Colors.border,
    },
    previewMeta: {
        flex: 1,
    },
    previewFilename: {
        fontSize: 14,
        fontWeight: "600",
        color: Colors.textPrimary,
    },
    previewDate: {
        fontSize: 12,
        color: Colors.textSecondary,
        marginTop: 2,
    },
    previewDuration: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    changeButton: {
        backgroundColor: Colors.frostGray,
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    changeButtonText: {
        fontSize: 13,
        color: Colors.textPrimary,
    },
    section: {
        marginBottom: 16,
    },
    resortSection: {
        zIndex: 300,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: "700",
        color: Colors.textPrimary,
        marginBottom: 8,
    },
    tagSelectorContainer: {
        minHeight: 120,
    },
    titleInput: {
        backgroundColor: Colors.freshSnow,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        color: Colors.textPrimary,
    },
    memoInput: {
        backgroundColor: Colors.freshSnow,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 8,
        padding: 12,
        fontSize: 15,
        minHeight: 100,
        lineHeight: 22,
    },
    gpsBanner: {
        backgroundColor: Colors.alpineBlueLight,
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        marginBottom: 8,
    },
    gpsBannerLabel: {
        fontSize: 12,
        color: Colors.alpineBlue,
        fontWeight: "600",
        marginBottom: 6,
    },
    gpsBannerChips: {
        gap: 6,
    },
    gpsBannerChip: {
        backgroundColor: Colors.freshSnow,
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: Colors.alpineBlue,
        alignItems: "center",
    },
    gpsBannerChipName: {
        fontSize: 13,
        color: Colors.alpineBlue,
        fontWeight: "600",
    },
    gpsBannerChipDist: {
        fontSize: 11,
        color: Colors.textSecondary,
        marginTop: 1,
    },
    saveButton: {
        backgroundColor: Colors.alpineBlue,
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: "center",
        marginTop: 8,
    },
    metaLoading: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingVertical: 8,
        marginBottom: 8,
    },
    metaLoadingText: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    saveButtonDisabled: {
        backgroundColor: Colors.textTertiary,
    },
    saveButtonText: {
        color: Colors.headerText,
        fontSize: 16,
        fontWeight: "700",
    },
    bulkButton: {
        backgroundColor: Colors.alpineBlueLight,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: "center",
        marginBottom: 16,
    },
    bulkButtonText: {
        fontSize: 15,
        fontWeight: "600",
        color: Colors.alpineBlue,
    },
});
