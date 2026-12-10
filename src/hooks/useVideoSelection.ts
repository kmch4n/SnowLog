import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking } from "react-native";

import { getVideoByAssetId } from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
import { deleteStagedFile, isSupportedImportUri, stageAssetFile } from "@/services/importStaging";
import {
    getAssetInfoWithDownload,
    lookupAssetWithDownload,
    requestPhotosAccess,
} from "@/services/mediaService";
import { createPreviewThumbnail } from "@/services/thumbnailService";
import { parseExifDateTime } from "@/utils/dateUtils";
import { findNearbySkiResorts } from "@/utils/geoUtils";
import { isPhotosLibraryError } from "@/utils/photosErrors";
import { createPickScratchFiles } from "@/utils/pickScratchFiles";
import { isOutsideLimitedSelection } from "@/utils/playbackSource";

interface UseVideoSelectionOptions {
    /** 新しい動画を選んだとき。前の動画に合わせて入れた値（スキー場など）を消すのに使う */
    onNewPick?: () => void;
}

/**
 * 単体インポートで動画を 1 本選ぶ。
 *
 * 権限・ピッカー・取り込み済みの確認・写真ライブラリのメタデータ（撮影日時・GPS）・
 * 範囲外の拒否・キャッシュへのステージング・プレビュー画像までを受け持つ。
 * ステージしたコピーとプレビューは選び直し・画面を閉じたときに消える。
 * 手順は docs/spec/import-and-resorts.md の「Single-video sequence」。
 */
export function useVideoSelection({ onNewPick }: UseVideoSelectionOptions = {}) {
    const router = useRouter();
    const { t } = useTranslation();
    const onNewPickRef = useRef(onNewPick);
    onNewPickRef.current = onNewPick;

    const [selectedAsset, setSelectedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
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
        createPickScratchFiles((uri) => deleteStagedFile(uri))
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
        onNewPickRef.current?.();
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

    const dismissGpsSuggestions = useCallback(() => setGpsSuggestions([]), []);

    return {
        asset: selectedAsset,
        /** ステージ済みのコピー。null の間は保存できない */
        stagedUri: resolvedAssetUri,
        previewUri: previewThumbnailUri,
        isLoadingMeta,
        gpsSuggestions,
        dismissGpsSuggestions,
        /** 撮影日時（ミリ秒）。EXIF → 写真ライブラリの順 */
        capturedAtMs: creationMs,
        /** 撮影日時（秒） */
        capturedAt,
        pick: handlePickVideo,
        /** 選択の一時ファイルを消す（保存のあと） */
        clearScratchFiles: cleanupPickFiles,
    };
}
