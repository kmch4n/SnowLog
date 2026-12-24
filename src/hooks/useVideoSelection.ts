import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking } from "react-native";

import { getVideoByAssetId } from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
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
} from "@/services/mediaService";
import { createPreviewThumbnail } from "@/services/thumbnailService";
import { parseExifDateTime } from "@/utils/dateUtils";
import { findNearbySkiResorts } from "@/utils/geoUtils";
import { isPhotosLibraryError } from "@/utils/photosErrors";
import { createPickScratchFiles } from "@/utils/pickScratchFiles";
import { isOutsideLimitedSelection, type PhotosAccess } from "@/utils/playbackSource";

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
    // ピッカーを開くたびに増やす番号と、採用した選択の番号。ピッカーはすぐ閉じるが、iCloud の
    // 動画の結果はダウンロードの後に届く。先に開いた選択の結果が、後から開いて採用済みの選択を
    // 上書きしないよう、await のたびに照合する（#105）
    const launchCountRef = useRef(0);
    const acceptedLaunchRef = useRef(0);
    const isMountedRef = useRef(true);
    // 結果を待っているピッカーの数。閉じた後のダウンロード中も読み込み中と示すため
    const [pendingLaunches, setPendingLaunches] = useState(0);

    const cleanupPickFiles = useCallback(() => pickFiles.clear(), [pickFiles]);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            // 走っている選択の結果は、画面を閉じたあとに届いても捨てる
            isMountedRef.current = false;
            cleanupPickFiles();
        };
    }, [cleanupPickFiles]);

    // 撮影日時を取得（EXIF → MediaLibrary creationTime の順でフォールバック）
    const creationMs = (selectedAsset?.exif?.DateTimeOriginal
        ? parseExifDateTime(selectedAsset.exif.DateTimeOriginal)
        : null) ?? assetCreationTime;
    const capturedAt = creationMs != null ? Math.floor(creationMs / 1000) : null;

    /** ピッカーが返した動画を、いまの選択として受け入れる */
    const acceptPick = useCallback(
        async (
            asset: ImagePicker.ImagePickerAsset,
            launch: number,
            photosAccess: PhotosAccess
        ): Promise<void> => {
            const isObsolete = () => !isMountedRef.current || launch < acceptedLaunchRef.current;
            if (isObsolete()) return;

            // Already imported? Then the current pick (even one still loading) stays as it
            // is, so this pick becomes the current one only after the check.
            if (asset.assetId) {
                const existing = await getVideoByAssetId(asset.assetId);
                if (isObsolete()) return;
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

            acceptedLaunchRef.current = launch;
            // The replaced pick may have been loading; its finally skips the reset once it
            // is obsolete, which left Save disabled for a pick without a metadata lookup.
            setIsLoadingMeta(false);

            await cleanupPickFiles();
            if (isObsolete()) return;
            setSelectedAsset(asset);
            onNewPickRef.current?.();
            setGpsSuggestions([]);
            setAssetCreationTime(null);
            setResolvedAssetUri(null);
            setPreviewThumbnailUri(null);

            // 写真ライブラリから GPS 座標・撮影日時を取得
            let libraryUri: string | null | undefined = null;
            let isOutsideSelection = false;
            if (asset.assetId) {
                setIsLoadingMeta(true);
                try {
                    const lookup = await lookupAssetWithDownload(asset.assetId);
                    if (isObsolete()) return;
                    isOutsideSelection = isOutsideLimitedSelection({
                        assetId: asset.assetId,
                        access: photosAccess,
                        lookup: lookup.status,
                    });
                    libraryUri = lookup.status === "found" ? lookup.info.localUri : null;
                    const captured =
                        lookup.status === "found"
                            ? lookup.info
                            : lookup.status === "failed"
                                ? await getAssetCaptureInfo(asset.assetId)
                                : null;
                    if (isObsolete()) return;
                    if (captured?.creationTime && Number.isFinite(captured.creationTime)) {
                        setAssetCreationTime(captured.creationTime);
                    }
                    if (captured?.location) {
                        setGpsSuggestions(
                            findNearbySkiResorts(captured.location.latitude, captured.location.longitude)
                        );
                    }
                } finally {
                    // 新しい選択の読み込み中表示を、古い選択が消さない
                    if (!isObsolete()) setIsLoadingMeta(false);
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
                const sourceUri = pickImportSource([asset.uri, libraryUri]);
                stagedUri = sourceUri ? await stageAssetFile(sourceUri, asset.fileName) : null;
            } catch {
                stagedUri = null;
            }
            // A file that arrives after the user picked another movie is deleted by keep()
            if (stagedUri && !(await pickFiles.keep(stagedUri, !isObsolete()))) return;
            if (isObsolete()) return;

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
            if (preview && (await pickFiles.keep(preview, !isObsolete())) && !isObsolete()) {
                setPreviewThumbnailUri(preview);
            }
        },
        [cleanupPickFiles, pickFiles, router, t]
    );

    /** カメラロールから動画を選択する */
    const handlePickVideo = useCallback(async () => {
        const launch = ++launchCountRef.current;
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
        setPendingLaunches((count) => count + 1);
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
            // The user has moved on to another pick or left the screen
            if (!isMountedRef.current || launch < acceptedLaunchRef.current) return;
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
        } finally {
            setPendingLaunches((count) => count - 1);
        }

        const asset = pickerResult.canceled ? null : pickerResult.assets[0];
        if (!asset) return;
        try {
            await acceptPick(asset, launch, photosAccess);
        } finally {
            // Staging moved the file; every other outcome leaves it behind (#104)
            await discardPickedFile(asset.uri);
        }
    }, [acceptPick, t]);

    const dismissGpsSuggestions = useCallback(() => setGpsSuggestions([]), []);

    return {
        asset: selectedAsset,
        /** ステージ済みのコピー。null の間は保存できない */
        stagedUri: resolvedAssetUri,
        previewUri: previewThumbnailUri,
        isLoadingMeta,
        /** 閉じたピッカーの結果（iCloud のダウンロード）を待っている */
        isAwaitingPick: pendingLaunches > 0,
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
