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
    View,
} from "react-native";

import { BulkImportPreparing } from "@/components/BulkImportPreparing";
import { BulkImportProgress } from "@/components/BulkImportProgress";
import { GpsConfirmationDialog } from "@/components/GpsConfirmationDialog";
import { SkiResortSearch } from "@/components/SkiResortSearch";
import { TagSelector } from "@/components/TagSelector";
import { TechniqueSelector } from "@/components/TechniqueSelector";
import { Button } from "@/components/ui/Button";
import { Group } from "@/components/ui/Group";
import { headerCloseOptions, headerWithoutLeading } from "@/components/ui/headerActions";
import { Icon } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { Scrim } from "@/components/ui/Scrim";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius, SCREEN_MARGIN, Type } from "@/constants/theme";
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
                ...headerWithoutLeading(),
                gestureEnabled: false,
            });
        } else {
            navigation.setOptions({
                title: t("import.title"),
                ...headerCloseOptions(t("a11y.iconClose"), () => navigation.goBack()),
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
                contentInsetAdjustmentBehavior="automatic"
                contentContainerStyle={styles.scroll}
                keyboardShouldPersistTaps="always"
                nestedScrollEnabled
            >
                {/* 動画選択エリア。選んだあとはその動画の先頭フレームで埋まる */}
                <PressableScale
                    style={styles.picker}
                    onPress={selection.pick}
                    accessibilityRole="button"
                    testID="import-pick-video"
                >
                    {selectedAsset ? (
                        <>
                            {selection.previewUri && (
                                <Image
                                    testID="import-preview-frame"
                                    source={{ uri: selection.previewUri }}
                                    style={styles.previewImage}
                                    resizeMode="cover"
                                />
                            )}
                            <Scrim edge="bottom" style={styles.previewScrim} />
                            <View style={styles.previewMeta}>
                                <View style={styles.previewText}>
                                    <Text style={styles.previewFilename} numberOfLines={1}>
                                        {selectedAsset.fileName ?? t("import.fallbackFilename")}
                                    </Text>
                                    <Text style={styles.previewDetails}>
                                        {[
                                            capturedAt ? formatDate(capturedAt, locale) : null,
                                            selectedAsset.duration != null
                                                ? formatDuration(
                                                    Math.round(selectedAsset.duration / 1000),
                                                    locale
                                                )
                                                : null,
                                        ]
                                            .filter(Boolean)
                                            .join(t("a11y.listSeparator"))}
                                    </Text>
                                </View>
                                <Text style={styles.previewChange} maxFontSizeMultiplier={1.4}>
                                    {t("import.changeButton")}
                                </Text>
                            </View>
                        </>
                    ) : (
                        <View style={styles.pickPlaceholder}>
                            <Icon
                                name={IconNames.videoAdd}
                                size={40}
                                color={Colors.accent}
                                fallback=""
                            />
                            <Text style={styles.pickText}>{t("import.pickPlaceholder")}</Text>
                        </View>
                    )}
                </PressableScale>

                {/* 一括インポートボタン（動画未選択時のみ表示） */}
                {!selectedAsset && (
                    <Button
                        testID="import-pick-bulk"
                        variant="soft"
                        label={t("import.bulkPickButtonWithLimit", { limit: BULK_SELECTION_LIMIT })}
                        onPress={bulk.pickBulk}
                        style={styles.bulkButton}
                    />
                )}

                {/* Metadata loading indicator */}
                {(selection.isLoadingMeta || selection.isAwaitingPick) && (
                    <View style={styles.metaLoading}>
                        <ActivityIndicator size="small" color={Colors.accent} />
                        <Text style={styles.metaLoadingText}>{t("import.metaLoading")}</Text>
                    </View>
                )}

                <Group title={t("import.titleField")} flush>
                    <TextInput
                        style={styles.titleInput}
                        value={title}
                        onChangeText={setTitle}
                        placeholder={capturedAt != null ? formatDateTime(capturedAt, locale) : t("import.titlePlaceholder")}
                        placeholderTextColor={Colors.inkTertiary}
                        returnKeyType="done"
                        numberOfLines={1}
                    />
                </Group>

                <Group title={t("import.resortField")}>
                    {/* GPS撮影地からのサジェスト（スキー場未設定かつ GPS検出成功時のみ表示） */}
                    {selection.gpsSuggestions.length > 0 && !skiResortName && (
                        <View style={styles.gps}>
                            <Text style={styles.gpsLabel}>{t("import.gpsSuggestionLabel")}</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.gpsChips}
                                keyboardShouldPersistTaps="always"
                            >
                                {selection.gpsSuggestions.map((s) => (
                                    <PressableScale
                                        key={s.name}
                                        style={styles.gpsChip}
                                        onPress={() => {
                                            setSkiResortName(s.name);
                                            setIsSkiResortFromGpsSuggestion(true);
                                            selection.dismissGpsSuggestions();
                                        }}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.gpsChipName}>{s.name}</Text>
                                        <Text style={styles.gpsChipDistance}>
                                            {s.distanceKm.toFixed(1)} km
                                        </Text>
                                    </PressableScale>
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
                </Group>

                <Group title={t("import.techniquesField")}>
                    <TechniqueSelector selected={techniques} onChange={setTechniques} />
                </Group>

                <Group title={t("import.tagsField")}>
                    <TagSelector selectedTagIds={tagIds} onChange={setTagIds} />
                </Group>

                <Group title={t("import.memoField")} flush>
                    <TextInput
                        style={styles.memoInput}
                        value={memo}
                        onChangeText={setMemo}
                        placeholder={t("import.memoPlaceholder")}
                        placeholderTextColor={Colors.inkTertiary}
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                    />
                </Group>

                <Button
                    testID="import-save"
                    label={t("import.save")}
                    onPress={save}
                    disabled={!selectedAsset || !selection.stagedUri || selection.isLoadingMeta}
                    isBusy={isSaving}
                    style={styles.saveButton}
                />
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    scroll: {
        paddingTop: 8,
        paddingBottom: 40,
    },
    picker: {
        height: 220,
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 12,
        borderRadius: Radius.card,
        overflow: "hidden",
        backgroundColor: Colors.accentSoft,
    },
    pickPlaceholder: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
    },
    pickText: {
        ...Type.headline,
        color: Colors.accent,
    },
    previewImage: {
        ...StyleSheet.absoluteFillObject,
    },
    previewScrim: {
        top: "40%",
    },
    previewMeta: {
        position: "absolute",
        left: SCREEN_MARGIN,
        right: SCREEN_MARGIN,
        bottom: 14,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 12,
    },
    previewText: {
        flex: 1,
    },
    previewFilename: {
        ...Type.headline,
        color: Colors.onMedia,
    },
    previewDetails: {
        fontSize: 14,
        color: Colors.onMediaSecondary,
        marginTop: 2,
    },
    previewChange: {
        overflow: "hidden",
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 16,
        fontSize: 14,
        fontWeight: "600",
        color: Colors.onMedia,
        backgroundColor: Colors.scrimStrong,
    },
    bulkButton: {
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 28,
    },
    metaLoading: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingVertical: 8,
        marginBottom: 12,
    },
    metaLoadingText: {
        fontSize: 14,
        color: Colors.inkSecondary,
    },
    titleInput: {
        minHeight: 52,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 12,
        fontSize: 16,
        color: Colors.ink,
    },
    memoInput: {
        minHeight: 120,
        padding: SCREEN_MARGIN,
        fontSize: 16,
        lineHeight: 24,
        color: Colors.ink,
    },
    gps: {
        gap: 8,
        marginBottom: 14,
    },
    gpsLabel: {
        ...Type.footnote,
        color: Colors.inkSecondary,
    },
    gpsChips: {
        gap: 8,
    },
    gpsChip: {
        minHeight: 52,
        justifyContent: "center",
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: Radius.control,
        backgroundColor: Colors.accentSoft,
    },
    gpsChipName: {
        fontSize: 15,
        fontWeight: "600",
        color: Colors.accent,
    },
    gpsChipDistance: {
        fontSize: 13,
        color: Colors.inkSecondary,
        marginTop: 1,
    },
    saveButton: {
        marginHorizontal: SCREEN_MARGIN,
        minHeight: 54,
    },
});
