import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert } from "react-native";

import {
    getUnassignedVideoIdsForCapturedDays,
    updateSkiResortForUnassignedVideos,
} from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticError, hapticSuccess } from "@/services/hapticsService";
import { importVideo, type ImportableAsset } from "@/services/importService";
import { SYNTHETIC_ASSET_ID_PREFIX } from "@/utils/assetId";
import type { useVideoSelection } from "./useVideoSelection";

export interface SingleVideoFields {
    title: string;
    skiResortName: string | null;
    /** スキー場を GPS の候補から選んだか。そうなら同じ日の未設定の動画にも広げるか尋ねる */
    isSkiResortFromGpsSuggestion: boolean;
    memo: string;
    tagIds: number[];
    techniques: string[];
}

/**
 * 単体インポートの保存。
 *
 * 選んだ動画を importVideo で登録し、GPS 候補のスキー場なら同じ日の未設定の動画にも
 * 広げるか尋ね、選択の一時ファイルを消して前の画面へ戻る。
 */
export function useSingleVideoSave(
    selection: ReturnType<typeof useVideoSelection>,
    fields: SingleVideoFields
) {
    const router = useRouter();
    const { t } = useTranslation();
    const [isSaving, setIsSaving] = useState(false);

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

    /** 動画をインポートしてDBに保存する */
    const handleSave = useCallback(async () => {
        const selectedAsset = selection.asset;
        const resolvedAssetUri = selection.stagedUri;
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
                creationTime: selection.capturedAtMs ?? Date.now(),
                duration: (selectedAsset.duration ?? 0) / 1000,
                uri: resolvedAssetUri,
                localUri: resolvedAssetUri,
            };

            const { title, skiResortName, memo, tagIds, techniques, isSkiResortFromGpsSuggestion } = fields;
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

            await selection.clearScratchFiles();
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
    }, [selection, fields, promptApplySameDayResort, router, t]);

    return { isSaving, save: handleSave };
}
