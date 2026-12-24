import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";

import {
    getExistingAssetIds,
    getUnassignedVideoIdsForCapturedDays,
    updateSkiResortForUnassignedVideos,
    updateSkiResortForVideos,
} from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
import { setPendingBulkImportSummary } from "@/services/bulkImportSummaryService";
import { hapticError, hapticSuccess, hapticWarning } from "@/services/hapticsService";
import { importVideo, type ImportableAsset } from "@/services/importService";
import {
    deleteStagedFile,
    discardPickedFile,
    pickImportSource,
    stageAssetFile,
} from "@/services/importStaging";
import {
    getAssetCaptureInfo,
    lookupAssetWithDownload,
    requestPhotosAccess,
    type AssetCaptureInfo,
} from "@/services/mediaService";
import type { BulkImportGpsGroup, BulkImportItem } from "@/types";
import { SYNTHETIC_ASSET_ID_PREFIX } from "@/utils/assetId";
import { buildBulkImportGpsGroups } from "@/utils/bulkImportGpsGroups";
import { estimateBulkImportRemainingMs } from "@/utils/bulkImportProgressUtils";
import { parseExifDateTime } from "@/utils/dateUtils";
import { findNearbySkiResorts } from "@/utils/geoUtils";
import { isOutsideLimitedSelection, type PhotosAccess } from "@/utils/playbackSource";
import { isPhotosLibraryError } from "@/utils/photosErrors";

export const BULK_SELECTION_LIMIT = 20;

export type BulkPhase = "idle" | "preparing" | "importing" | "gps-confirm";
export type BulkImportStep = "resolving" | "downloading" | "staging" | "saving";

/** 一括取り込みで、写真へのアクセス範囲外の動画を飛ばすための印（#91） */
class OutsideLimitedSelectionError extends Error {}

/**
 * 一括インポート（最大 20 本）の状態と手順。
 *
 * 画面は phase に応じて準備中・進捗・GPS 確認・通常のフォームを描き分けるだけで、
 * ピッカー・写真ライブラリ・ファイル・DB にはこのフックだけが触れる。
 * 手順と失敗時の扱いは docs/spec/import-and-resorts.md の「Batch sequence」。
 */
export function useBulkVideoImport() {
    const router = useRouter();
    const { t } = useTranslation();
    // 完了して Home へ戻る遷移だけは、取り込み中の「戻る」禁止に引っかけない
    const completionExitRef = useRef(false);

    const [bulkPhase, setBulkPhase] = useState<BulkPhase>("idle");
    const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });
    const [bulkCurrentFilename, setBulkCurrentFilename] = useState<string | undefined>();
    const [bulkStep, setBulkStep] = useState<BulkImportStep | null>(null);
    const [bulkEtaMs, setBulkEtaMs] = useState<number | null>(null);
    const [bulkSkippedCount, setBulkSkippedCount] = useState(0);
    const [bulkErrorCount, setBulkErrorCount] = useState(0);
    const [bulkGpsGroups, setBulkGpsGroups] = useState<BulkImportGpsGroup[]>([]);
    const [bulkNoGpsCount, setBulkNoGpsCount] = useState(0);
    const [isApplyingGps, setIsApplyingGps] = useState(false);
    const [isBulkStopRequested, setIsBulkStopRequested] = useState(false);
    const bulkStopRequestedRef = useRef(false);
    const bulkStartedAtRef = useRef<number | null>(null);
    const bulkCurrentItemStartedAtRef = useRef<number | null>(null);
    const bulkCompletedElapsedMsRef = useRef(0);
    const bulkNotAccessibleCountRef = useRef(0);
    // 表示用。ETA 用の bulkStartedAtRef とは別に、画面が「インポート中」へ
    // 切り替わった瞬間を起点にする。
    const importingStartedAtRef = useRef<number | null>(null);
    const [importingElapsedMs, setImportingElapsedMs] = useState(0);
    const [showPreparingUI, setShowPreparingUI] = useState(false);

    const resetBulkImportState = useCallback(() => {
        setBulkPhase("idle");
        setBulkProgress({ current: 0, total: 0 });
        setBulkCurrentFilename(undefined);
        setBulkStep(null);
        setBulkEtaMs(null);
        setBulkSkippedCount(0);
        setBulkErrorCount(0);
        setBulkGpsGroups([]);
        setBulkNoGpsCount(0);
        setIsBulkStopRequested(false);
        bulkStopRequestedRef.current = false;
        bulkStartedAtRef.current = null;
        bulkCurrentItemStartedAtRef.current = null;
        bulkCompletedElapsedMsRef.current = 0;
        bulkNotAccessibleCountRef.current = 0;
        importingStartedAtRef.current = null;
        setImportingElapsedMs(0);
        setShowPreparingUI(false);
    }, []);

    useEffect(() => {
        if (bulkPhase !== "importing") return undefined;
        const timer = setInterval(() => {
            if (bulkStartedAtRef.current == null) {
                setBulkEtaMs(null);
                return;
            }

            setBulkEtaMs(
                estimateBulkImportRemainingMs({
                    completedCount: bulkProgress.current,
                    totalCount: bulkProgress.total,
                    elapsedMs: bulkCompletedElapsedMsRef.current,
                    nowMs: Date.now(),
                    currentItemStartedAtMs: bulkCurrentItemStartedAtRef.current,
                })
            );
        }, 1000);
        return () => clearInterval(timer);
    }, [bulkPhase, bulkProgress]);

    useEffect(() => {
        if (bulkPhase !== "importing") {
            setImportingElapsedMs(0);
            return undefined;
        }
        const tick = () => {
            const startedAt = importingStartedAtRef.current;
            if (startedAt == null) return;
            setImportingElapsedMs(Date.now() - startedAt);
        };
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [bulkPhase]);

    useEffect(() => {
        if (bulkPhase !== "preparing") {
            setShowPreparingUI(false);
            return undefined;
        }
        const showTimer = setTimeout(() => setShowPreparingUI(true), 500);
        return () => clearTimeout(showTimer);
    }, [bulkPhase]);

    const handleRequestBulkStop = useCallback(() => {
        bulkStopRequestedRef.current = true;
        setIsBulkStopRequested(true);
        hapticWarning();
    }, []);

    /** GPS グループを構築する */
    const buildGpsGroups = useCallback(
        (items: BulkImportItem[]) =>
            buildBulkImportGpsGroups(items, getUnassignedVideoIdsForCapturedDays),
        []
    );

    /** Hands the result to Home, which shows it the next time it has focus. */
    const storeSummary = useCallback(
        (successCount: number, skippedCount: number, errorCount: number) => {
            setPendingBulkImportSummary({
                successCount,
                skippedCount,
                errorCount,
                notAccessibleCount: bulkNotAccessibleCountRef.current,
            });
        },
        []
    );

    /** Store the summary, then return to Home where the alert is shown. */
    const showBulkSummary = useCallback(
        (successCount: number, skippedCount: number, errorCount: number) => {
            const notAccessibleCount = bulkNotAccessibleCountRef.current;
            if (errorCount > 0 || notAccessibleCount > 0) {
                hapticWarning();
            } else {
                hapticSuccess();
            }

            storeSummary(successCount, skippedCount, errorCount);
            completionExitRef.current = true;
            resetBulkImportState();
            router.back();
        },
        [resetBulkImportState, router, storeSummary]
    );

    /** 一括インポートのコアロジック */
    const processBulkImport = useCallback(
        async (assets: ImagePicker.ImagePickerAsset[], photosAccess: PhotosAccess) => {
            // 重複チェック
            const assetIds = assets
                .map((a) => a.assetId)
                .filter((id): id is string => id != null);
            const existingIds = await getExistingAssetIds(assetIds);

            // Map each item's resolved assetId back to its index in the assets array
            const assetIndexMap = new Map<string, number>();
            const items: BulkImportItem[] = assets.map((a, index) => {
                const id = a.assetId ?? `${SYNTHETIC_ASSET_ID_PREFIX}${randomUUID()}`;
                assetIndexMap.set(id, index);
                return {
                    assetId: id,
                    filename: a.fileName ?? "video.mp4",
                    status: (a.assetId && existingIds.has(a.assetId)) ? "skipped" as const : "pending" as const,
                };
            });

            const skipped = items.filter((i) => i.status === "skipped").length;
            setBulkSkippedCount(skipped);

            const pendingItems = items.filter((i) => i.status === "pending");
            setBulkProgress({ current: 0, total: pendingItems.length });
            setBulkEtaMs(null);

            let errorCount = 0;
            bulkNotAccessibleCountRef.current = 0;
            bulkStartedAtRef.current = Date.now();
            bulkCompletedElapsedMsRef.current = 0;

            for (let idx = 0; idx < pendingItems.length; idx++) {
                if (bulkStopRequestedRef.current) break;

                const item = pendingItems[idx];
                const asset = assets[assetIndexMap.get(item.assetId)!];
                item.status = "importing";
                setBulkCurrentFilename(item.filename);
                setBulkStep("resolving");
                bulkCurrentItemStartedAtRef.current = Date.now();

                try {
                    // メタデータ取得（GPS + localUri）
                    let captured: Partial<AssetCaptureInfo> | null = null;
                    let libraryUri: string | null | undefined = null;
                    if (asset.assetId) {
                        setBulkStep("downloading");
                        const lookup = await lookupAssetWithDownload(asset.assetId);
                        if (
                            isOutsideLimitedSelection({
                                assetId: asset.assetId,
                                access: photosAccess,
                                lookup: lookup.status,
                            })
                        ) {
                            throw new OutsideLimitedSelectionError();
                        }
                        if (lookup.status === "found") {
                            captured = lookup.info;
                            libraryUri = lookup.info.localUri;
                        } else if (lookup.status === "failed") {
                            captured = await getAssetCaptureInfo(asset.assetId);
                        }
                    }

                    // ファイルをステージング
                    setBulkStep("staging");
                    const sourceUri = pickImportSource([asset.uri, libraryUri]);
                    if (!sourceUri) {
                        throw new Error(t("import.bulk.unsupported"));
                    }
                    const stagedUri = await stageAssetFile(sourceUri, asset.fileName);

                    try {
                        setBulkStep("saving");
                        // 撮影日時を解決
                        const creationTime =
                            (asset.exif?.DateTimeOriginal
                                ? parseExifDateTime(asset.exif.DateTimeOriginal)
                                : null) ??
                            captured?.creationTime ??
                            Date.now();

                        const mediaAsset: ImportableAsset = {
                            id: item.assetId,
                            filename: asset.fileName ?? "video.mp4",
                            creationTime,
                            duration: (asset.duration ?? 0) / 1000,
                            uri: stagedUri,
                            localUri: stagedUri,
                        };

                        const videoId = await importVideo(
                            mediaAsset,
                            {
                                title: null,
                                skiResortName: null,
                                memo: "",
                                tagIds: [],
                                techniques: [],
                            },
                            { sourceUri: stagedUri }
                        );

                        item.status = "success";
                        item.videoId = videoId;
                        item.capturedAt = Math.floor(creationTime / 1000);

                        // GPS スキー場検出
                        if (captured?.location) {
                            const nearby = findNearbySkiResorts(
                                captured.location.latitude,
                                captured.location.longitude
                            );
                            if (nearby.length > 0) {
                                item.detectedResort = nearby[0].name;
                                item.detectedResortDistance = nearby[0].distanceKm;
                            }
                        }
                    } finally {
                        // ステージファイル即時削除（ディスク節約）
                        try {
                            await deleteStagedFile(stagedUri);
                        } catch {
                            // noop
                        }
                    }
                } catch (e) {
                    if (e instanceof OutsideLimitedSelectionError) {
                        // 行もファイルも作っていない。エラーではなく、まとめて案内する
                        item.status = "notAccessible";
                        bulkNotAccessibleCountRef.current++;
                    } else {
                        item.status = "error";
                        item.error = e instanceof Error ? e.message : t("common.unknownError");
                        errorCount++;
                    }
                }

                if (bulkStartedAtRef.current != null) {
                    bulkCompletedElapsedMsRef.current = Date.now() - bulkStartedAtRef.current;
                }
                bulkCurrentItemStartedAtRef.current = null;
                setBulkProgress({ current: idx + 1, total: pendingItems.length });
                setBulkEtaMs(
                    estimateBulkImportRemainingMs({
                        completedCount: idx + 1,
                        totalCount: pendingItems.length,
                        elapsedMs: bulkCompletedElapsedMsRef.current,
                        nowMs: Date.now(),
                        currentItemStartedAtMs: null,
                    })
                );
                setBulkErrorCount(errorCount);

                if (bulkStopRequestedRef.current) break;
            }

            // GPS グループ構築
            const gpsGroups = await buildGpsGroups(items);
            const successCount = items.filter((i) => i.status === "success").length;
            const noGpsCount = items.filter(
                (i) => i.status === "success" && !i.detectedResort
            ).length;

            if (!bulkStopRequestedRef.current && gpsGroups.length > 0) {
                setBulkGpsGroups(gpsGroups);
                setBulkNoGpsCount(noGpsCount);
                // This screen can be swiped away; applying or skipping stores it again (#107).
                storeSummary(successCount, skipped, errorCount);
                setBulkPhase("gps-confirm");
            } else {
                // GPS 検出なし → サマリーを表示して戻る
                showBulkSummary(successCount, skipped, errorCount);
            }
        },
        [buildGpsGroups, showBulkSummary, storeSummary, t]
    );

    /** 複数動画を選択して一括インポートを開始する */
    const handlePickBulk = useCallback(async () => {
        const permResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permResult.granted) {
            Alert.alert(t("permissions.photoLibraryRequired.title"), t("permissions.photoLibraryRequired.body"));
            return;
        }
        const photosAccess = await requestPhotosAccess();

        // Enter "preparing" BEFORE launching the picker. On iOS, PHPicker
        // dismisses immediately on tap-to-confirm, but expo-image-picker then
        // pulls iCloud-backed assets in the background before the await
        // resolves. Without this guard, the idle import UI is exposed and
        // interactable during that download window.
        //
        // The flip side: this phase must not show an elapsed-time counter. The
        // await below spans both the user browsing the picker and the download
        // that follows the dismissal, and the dismissal is not observable from
        // JS -- expo-image-picker bridges no dismiss event (its delegate calls
        // dismiss and resolves the promise only after MediaHandler finishes),
        // and an in-process PHPicker leaves AppState on "active". Any clock
        // started here therefore counts the user's browsing time. Elapsed time
        // is shown in the "importing" phase instead, where the anchor is real.
        completionExitRef.current = false;
        bulkStopRequestedRef.current = false;
        setIsBulkStopRequested(false);
        setBulkPhase("preparing");

        let pickerResult: ImagePicker.ImagePickerResult;
        try {
            // shouldDownloadFromNetwork must stay true. With Passthrough,
            // expo-image-picker takes a fast path that streams the asset
            // resource itself (MediaHandler.swift), and it honours this flag by
            // setting PHAssetResourceRequestOptions.isNetworkAccessAllowed from
            // it. Honouring it does not mean the picker returns an
            // un-downloaded reference: on false, writeData throws
            // PHPhotosErrorDomain for any video that lives only in iCloud. The
            // "gracefully fall back" comment next to it does not cover that —
            // the call is not wrapped, so the throw escapes and the whole pick
            // fails. Deferring the download to the per-asset loop is therefore
            // not possible here.
            pickerResult = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["videos"],
                allowsMultipleSelection: true,
                selectionLimit: BULK_SELECTION_LIMIT,
                orderedSelection: true,
                exif: true,
                shouldDownloadFromNetwork: true,
                videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
            });
        } catch (error) {
            setBulkPhase("idle");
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

        if (pickerResult.canceled || pickerResult.assets.length === 0) {
            setBulkPhase("idle");
            return;
        }

        const discardPickedFiles = () =>
            Promise.all(pickerResult.assets?.map((asset) => discardPickedFile(asset.uri)) ?? []);

        if (bulkStopRequestedRef.current) {
            await discardPickedFiles();
            resetBulkImportState();
            return;
        }

        // 一括モード開始
        importingStartedAtRef.current = Date.now();
        setBulkPhase("importing");
        setBulkProgress({ current: 0, total: 0 });
        setBulkSkippedCount(0);
        setBulkErrorCount(0);
        setBulkCurrentFilename(undefined);
        setBulkStep(null);
        setBulkEtaMs(null);

        try {
            await processBulkImport(pickerResult.assets, photosAccess);
        } catch (error) {
            resetBulkImportState();
            hapticError();
            const message =
                error instanceof Error ? error.message : t("common.unknownError");
            Alert.alert(t("import.importFailed"), message);
        } finally {
            // Staging moved the files it used; skipped, refused and stopped items remain (#104)
            await discardPickedFiles();
        }
    }, [processBulkImport, resetBulkImportState, t]);

    /** GPS グループのチェック状態をトグルする */
    const handleToggleGpsGroup = useCallback((resortName: string) => {
        setBulkGpsGroups((prev) =>
            prev.map((g) =>
                g.resortName === resortName ? { ...g, confirmed: !g.confirmed } : g
            )
        );
    }, []);

    /** GPS スキー場を適用して完了する */
    const handleGpsConfirm = useCallback(async () => {
        setIsApplyingGps(true);
        try {
            const confirmedGroups = bulkGpsGroups.filter((g) => g.confirmed);
            for (const group of confirmedGroups) {
                await updateSkiResortForVideos(group.videoIds, group.resortName);
                await updateSkiResortForUnassignedVideos(
                    group.sameDayUnassignedVideoIds,
                    group.resortName
                );
            }
        } catch (e) {
            Alert.alert(
                t("import.bulk.applyResortFailed"),
                e instanceof Error ? e.message : t("common.unknownError")
            );
        } finally {
            setIsApplyingGps(false);
        }

        const totalSuccess = bulkGpsGroups.reduce((sum, g) => sum + g.videoIds.length, 0) + bulkNoGpsCount;
        showBulkSummary(totalSuccess, bulkSkippedCount, bulkErrorCount);
    }, [bulkGpsGroups, bulkNoGpsCount, bulkSkippedCount, bulkErrorCount, showBulkSummary, t]);

    /** GPS 設定をスキップして完了する */
    const handleGpsSkip = useCallback(() => {
        const totalSuccess = bulkGpsGroups.reduce((sum, g) => sum + g.videoIds.length, 0) + bulkNoGpsCount;
        showBulkSummary(totalSuccess, bulkSkippedCount, bulkErrorCount);
    }, [bulkGpsGroups, bulkNoGpsCount, bulkSkippedCount, bulkErrorCount, showBulkSummary]);

    return {
        phase: bulkPhase,
        progress: bulkProgress,
        currentFilename: bulkCurrentFilename,
        step: bulkStep,
        etaMs: bulkEtaMs,
        skippedCount: bulkSkippedCount,
        errorCount: bulkErrorCount,
        gpsGroups: bulkGpsGroups,
        noGpsCount: bulkNoGpsCount,
        isApplyingGps,
        isStopRequested: isBulkStopRequested,
        importingElapsedMs,
        showPreparingUI,
        completionExitRef,
        pickBulk: handlePickBulk,
        requestStop: handleRequestBulkStop,
        toggleGpsGroup: handleToggleGpsGroup,
        confirmGps: handleGpsConfirm,
        skipGps: handleGpsSkip,
    };
}
