import { useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
    Linking,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { Colors } from "@/constants/colors";
import { BulkImportPreparing } from "@/components/BulkImportPreparing";
import { BulkImportProgress } from "@/components/BulkImportProgress";
import { GpsConfirmationDialog } from "@/components/GpsConfirmationDialog";
import { SkiResortSearch } from "@/components/SkiResortSearch";
import { TagSelector } from "@/components/TagSelector";
import { TechniqueSelector } from "@/components/TechniqueSelector";
import {
    getUnassignedVideoIdsForCapturedDays,
    getVideoByAssetId,
    updateSkiResortForUnassignedVideos,
} from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
import {
    hapticError,
    hapticSuccess,
} from "@/services/hapticsService";
import { createPreviewThumbnail } from "@/services/thumbnailService";
import { importVideo, type ImportableAsset } from "@/services/importService";
import {
    getAssetInfoWithDownload,
    lookupAssetWithDownload,
    requestPhotosAccess,
} from "@/services/mediaService";
import { SYNTHETIC_ASSET_ID_PREFIX } from "@/utils/assetId";
import { isOutsideLimitedSelection } from "@/utils/playbackSource";
import { isPhotosLibraryError } from "@/utils/photosErrors";
import { createPickScratchFiles } from "@/utils/pickScratchFiles";
import { BULK_SELECTION_LIMIT, useBulkVideoImport } from "@/hooks/useBulkVideoImport";
import { useSkiResortSuggestions } from "@/hooks/useSkiResortSuggestions";
import { randomUUID } from "expo-crypto";
import {
    formatElapsedMmSs,
    formatRemainingTime,
} from "@/utils/bulkImportProgressUtils";
import { formatDate, formatDateTime, formatDuration, parseExifDateTime } from "@/utils/dateUtils";
import { findNearbySkiResorts } from "@/utils/geoUtils";
import * as FileSystem from "expo-file-system/legacy";
import { isSupportedImportUri, stageAssetFile } from "@/services/importStaging";

/**
 * 動画インポート画面（モーダル）
 *
 * 流れ:
 * 1. カメラロールから動画を選択
 * 2. サムネイル・日時を自動取得
 * 3. スキー場名・タグ・メモを入力
 * 4. 保存
 */
export default function VideoImportScreen() {
    const router = useRouter();
    const navigation = useNavigation();
    const { t, locale } = useTranslation();
    const bulk = useBulkVideoImport();

    const [selectedAsset, setSelectedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [title, setTitle] = useState("");
    const [skiResortName, setSkiResortName] = useState<string | null>(null);
    const [isSkiResortFromGpsSuggestion, setIsSkiResortFromGpsSuggestion] = useState(false);
    const [techniques, setTechniques] = useState<string[]>([]);
    const [tagIds, setTagIds] = useState<number[]>([]);
    const [memo, setMemo] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [gpsSuggestions, setGpsSuggestions] = useState<
        { name: string; distanceKm: number }[]
    >([]);
    const [assetCreationTime, setAssetCreationTime] = useState<number | null>(null);
    const [resolvedAssetUri, setResolvedAssetUri] = useState<string | null>(null);
    // 選んだ動画の先頭フレーム（プレビュー用の一時ファイル）
    const [previewThumbnailUri, setPreviewThumbnailUri] = useState<string | null>(null);
    const [isLoadingMeta, setIsLoadingMeta] = useState(false);
    // Temporary files of the current single pick (staged copy, preview JPEG), deleted together
    const [pickFiles] = useState(() =>
        createPickScratchFiles((uri) => FileSystem.deleteAsync(uri, { idempotent: true }))
    );
    // 単体インポートの選択ごとに増やす番号。読み込み中でも「変更」で選び直せるので、
    // 古い選択の取得結果が新しい選択の状態を上書きしないよう、await のたびに照合する
    const pickGenerationRef = useRef(0);

    const cleanupPickFiles = useCallback(() => pickFiles.clear(), [pickFiles]);

    useEffect(() => {
        return () => {
            // 走っている選択の結果は、画面を閉じたあとに届いても捨てる
            pickGenerationRef.current += 1;
            cleanupPickFiles();
        };
    }, [cleanupPickFiles]);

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

    const stageForImport = useCallback(
        async (sourceUri: string | null, filename?: string | null): Promise<string | null> => {
            if (!sourceUri) return null;
            if (!isSupportedImportUri(sourceUri)) return null;
            // pickFiles への登録は呼び出し側が行う。古い選択のファイルを
            // 新しい選択のものとして登録しないため
            return stageAssetFile(sourceUri, filename);
        },
        []
    );

    // 撮影日時を取得（EXIF → MediaLibrary creationTime の順でフォールバック）
    const creationMs = (selectedAsset?.exif?.DateTimeOriginal
        ? parseExifDateTime(selectedAsset.exif.DateTimeOriginal)
        : null) ?? assetCreationTime;
    const capturedAt = creationMs != null ? Math.floor(creationMs / 1000) : null;

    const resortSuggestionGroups = useSkiResortSuggestions({
        capturedAt,
        currentValue: skiResortName,
    });

    const promptApplySameDayResort = useCallback(
        async (
            resortName: string,
            sourceCapturedAt: number,
            sourceVideoId: string
        ): Promise<void> => {
            const targetVideoIds = await getUnassignedVideoIdsForCapturedDays(
                [sourceCapturedAt],
                [sourceVideoId]
            );
            if (targetVideoIds.length === 0) return;

            await new Promise<void>((resolve) => {
                Alert.alert(
                    t("import.sameDayResortPrompt.title"),
                    t("import.sameDayResortPrompt.body", {
                        count: targetVideoIds.length,
                        resortName,
                    }),
                    [
                        {
                            text: t("import.sameDayResortPrompt.keepCurrent"),
                            style: "cancel",
                            onPress: () => resolve(),
                        },
                        {
                            text: t("import.sameDayResortPrompt.apply"),
                            onPress: async () => {
                                try {
                                    await updateSkiResortForUnassignedVideos(targetVideoIds, resortName);
                                    hapticSuccess();
                                } catch (error) {
                                    hapticError();
                                    Alert.alert(
                                        t("import.bulk.applyResortFailed"),
                                        error instanceof Error ? error.message : t("common.unknownError")
                                    );
                                } finally {
                                    resolve();
                                }
                            },
                        },
                    ]
                );
            });
        },
        [t]
    );

    /** カメラロールから動画を選択する */
    const handlePickVideo = useCallback(async () => {
        const permResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permResult.granted) {
            Alert.alert(
                t("permissions.photoLibraryRequired.title"),
                t("permissions.photoLibraryRequired.body")
            );
            return;
        }
        const photosAccess = await requestPhotosAccess();

        let pickerResult: ImagePicker.ImagePickerResult;
        try {
            pickerResult = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["videos"],
                allowsEditing: false,
                quality: 1,
                exif: true, // GPS フィールドを含む EXIF を取得
                shouldDownloadFromNetwork: true,
                videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
            });
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : typeof error === "string"
                        ? error
                        : t("common.unknownError");
            if (isPhotosLibraryError(error)) {
                Alert.alert(
                    t("import.iCloudFailed.title"),
                    t("import.iCloudFailed.body", { detail: message })
                );
            } else {
                Alert.alert(t("import.pickFailed"), message);
            }
            return;
        }

        if (pickerResult.canceled || pickerResult.assets.length === 0) return;

        const asset = pickerResult.assets[0];
        if (!asset) return;
        // Already imported? Then the current pick (even one still loading) stays as it
        // is, so this pick becomes the new one only after the check.
        if (asset.assetId) {
            const generationBeforeLookup = pickGenerationRef.current;
            const existing = await getVideoByAssetId(asset.assetId);
            // The screen closed (or another pick started) during the lookup
            if (generationBeforeLookup !== pickGenerationRef.current) return;
            if (existing) {
                Alert.alert(
                    t("import.alreadyImported.title"),
                    t("import.alreadyImported.body"),
                    [
                        { text: t("common.cancel"), style: "cancel" },
                        {
                            text: t("import.alreadyImported.openEdit"),
                            onPress: () => router.replace({ pathname: "/video/[id]", params: { id: existing.id } }),
                        },
                    ]
                );
                return;
            }
        }

        const generation = ++pickGenerationRef.current;
        const isStale = () => generation !== pickGenerationRef.current;
        // The replaced pick may have been loading; its finally skips the reset once it
        // is stale, which left Save disabled for a pick without a metadata lookup.
        setIsLoadingMeta(false);

        await cleanupPickFiles();
        if (isStale()) return;
        setSelectedAsset(asset);
        setSkiResortName(null);
        setIsSkiResortFromGpsSuggestion(false);
        setGpsSuggestions([]);
        setAssetCreationTime(null);
        setResolvedAssetUri(null);
        setPreviewThumbnailUri(null);

        // MediaLibrary のメタデータから GPS 座標・撮影日時を取得
        // iCloud 専用アセットの場合は自動ダウンロードでリトライする
        let assetInfo: Awaited<ReturnType<typeof getAssetInfoWithDownload>> | null = null;
        let isOutsideSelection = false;
        if (asset.assetId) {
            setIsLoadingMeta(true);
            try {
                const lookup = await lookupAssetWithDownload(asset.assetId);
                if (isStale()) return;
                isOutsideSelection = isOutsideLimitedSelection({
                    assetId: asset.assetId,
                    access: photosAccess,
                    lookup: lookup.status,
                });
                assetInfo = lookup.status === "found" ? lookup.info : null;
                if (assetInfo?.creationTime && Number.isFinite(assetInfo.creationTime)) {
                    setAssetCreationTime(assetInfo.creationTime);
                }
                if (assetInfo?.location) {
                    setGpsSuggestions(
                        findNearbySkiResorts(assetInfo.location.latitude, assetInfo.location.longitude)
                    );
                }
            } catch {
                assetInfo = null;
            } finally {
                // 新しい選択の読み込み中表示を、古い選択が消さない
                if (!isStale()) setIsLoadingMeta(false);
            }
        }

        // 範囲外の動画は、参照だけの再生できない行になるので取り込まない（#91）
        if (isOutsideSelection) {
            Alert.alert(
                t("import.outsideSelection.title"),
                t("import.outsideSelection.body"),
                [
                    { text: t("common.cancel"), style: "cancel" },
                    {
                        text: t("common.openSettings"),
                        onPress: () => {
                            void Linking.openSettings();
                        },
                    },
                ]
            );
            setSelectedAsset(null);
            setResolvedAssetUri(null);
            return;
        }

        let stagedUri: string | null = null;
        try {
            stagedUri = await stageForImport(assetInfo?.localUri ?? asset.uri ?? null, asset.fileName);
        } catch {
            stagedUri = null;
        }
        // A copy that arrives after the user picked another movie is deleted by keep()
        if (stagedUri && !(await pickFiles.keep(stagedUri, !isStale()))) return;
        if (isStale()) return;

        if (!stagedUri) {
            Alert.alert(
                t("import.loadFailed.title"),
                t("import.loadFailed.body")
            );
            setSelectedAsset(null);
            setResolvedAssetUri(null);
            return;
        }

        setResolvedAssetUri(stagedUri);
        const preview = await createPreviewThumbnail(stagedUri);
        if (preview && (await pickFiles.keep(preview, !isStale())) && !isStale()) {
            setPreviewThumbnailUri(preview);
        }
    }, [cleanupPickFiles, pickFiles, router, stageForImport, t]);

    /** 動画をインポートしてDBに保存する */
    const handleSave = useCallback(async () => {
        if (!selectedAsset) {
            Alert.alert(t("import.notSelected"));
            return;
        }
        if (!resolvedAssetUri) {
            Alert.alert(
                t("import.notReady.title"),
                t("import.notReady.body")
            );
            return;
        }

        setIsSaving(true);
        try {
            // Generate a synthetic assetId when the picker did not return one
            const effectiveAssetId =
                selectedAsset.assetId ?? `${SYNTHETIC_ASSET_ID_PREFIX}${randomUUID()}`;

            const mediaAsset: ImportableAsset = {
                id: effectiveAssetId,
                filename: selectedAsset.fileName ?? "video.mp4",
                creationTime: (selectedAsset.exif?.DateTimeOriginal
                    ? parseExifDateTime(selectedAsset.exif.DateTimeOriginal)
                    : null) ?? assetCreationTime ?? Date.now(),
                duration: (selectedAsset.duration ?? 0) / 1000,
                uri: resolvedAssetUri,
                localUri: resolvedAssetUri,
            };

            const importedVideoId = await importVideo(
                mediaAsset,
                { title: title.trim() || null, skiResortName, memo, tagIds, techniques },
                { sourceUri: resolvedAssetUri }
            );

            const sourceCapturedAt = Math.floor(mediaAsset.creationTime / 1000);
            if (
                isSkiResortFromGpsSuggestion &&
                skiResortName &&
                Number.isFinite(sourceCapturedAt)
            ) {
                await promptApplySameDayResort(
                    skiResortName,
                    sourceCapturedAt,
                    importedVideoId
                );
            }

            await cleanupPickFiles();
            hapticSuccess();
            router.back();
        } catch (e) {
            hapticError();
            Alert.alert(
                t("import.importFailed"),
                e instanceof Error ? e.message : t("common.unknownError")
            );
        } finally {
            setIsSaving(false);
        }
    }, [
        selectedAsset,
        assetCreationTime,
        resolvedAssetUri,
        title,
        skiResortName,
        memo,
        tagIds,
        techniques,
        isSkiResortFromGpsSuggestion,
        promptApplySameDayResort,
        router,
        cleanupPickFiles,
        t,
    ]);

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
                    onPress={handlePickVideo}
                    accessibilityRole="button"
                    testID="import-pick-video"
                >
                    {selectedAsset ? (
                        <View style={styles.previewContainer}>
                            {previewThumbnailUri ? (
                                <Image
                                    testID="import-preview-frame"
                                    source={{ uri: previewThumbnailUri }}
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
                                onPress={handlePickVideo}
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
                {isLoadingMeta && (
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
                    {gpsSuggestions.length > 0 && !skiResortName && (
                        <View style={styles.gpsBanner}>
                            <Text style={styles.gpsBannerLabel}>{t("import.gpsSuggestionLabel")}</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.gpsBannerChips}
                                keyboardShouldPersistTaps="always"
                            >
                                {gpsSuggestions.map((s) => (
                                    <TouchableOpacity
                                        key={s.name}
                                        style={styles.gpsBannerChip}
                                        onPress={() => {
                                            setSkiResortName(s.name);
                                            setIsSkiResortFromGpsSuggestion(true);
                                            setGpsSuggestions([]);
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
                        (!selectedAsset || !resolvedAssetUri || isLoadingMeta) && styles.saveButtonDisabled,
                    ]}
                    onPress={handleSave}
                    testID="import-save"
                    disabled={!selectedAsset || isSaving || !resolvedAssetUri || isLoadingMeta}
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
