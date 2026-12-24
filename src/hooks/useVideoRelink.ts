import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";

import {
    getVideoByAssetId,
    relinkVideoAsset,
    updateVideoThumbnailUri,
} from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
import { discardPickedFile } from "@/services/importStaging";
import {
    getAssetCaptureInfo,
    isSyntheticAssetId,
    lookupAssetWithDownload,
    requestPhotosAccess,
} from "@/services/mediaService";
import { generateAndSaveThumbnail, thumbnailFileExists } from "@/services/thumbnailService";
import type { Video } from "@/types";
import { isOutsideLimitedSelection } from "@/utils/playbackSource";
import { compareWithRecord } from "@/utils/relinkMatch";

const REFUSALS = {
    alreadyUsed: {
        title: "videoDetail.relink.alreadyUsed.title",
        body: "videoDetail.relink.alreadyUsed.body",
    },
    outsideSelection: {
        title: "videoDetail.relink.outsideSelection.title",
        body: "videoDetail.relink.outsideSelection.body",
    },
    failed: {
        title: "videoDetail.relink.failed.title",
        body: "videoDetail.relink.failed.body",
    },
} as const;

/**
 * Lets the user choose the original of a reference row again when it is missing (#85).
 * The rules are in docs/spec/library-and-playback.md, "Choosing the original again".
 */
export function useVideoRelink(video: Video | null | undefined, refresh: () => void) {
    const { t } = useTranslation();
    const [isRelinking, setIsRelinking] = useState(false);
    // State updates too late to stop a second tap in the same frame
    const isRunningRef = useRef(false);
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    const canRelink =
        video != null &&
        video.isFileAvailable !== 1 &&
        video.storageMode === "reference" &&
        !isSyntheticAssetId(video.assetId);

    const confirmDifferentMovie = useCallback(
        () =>
            new Promise<boolean>((resolve) => {
                Alert.alert(
                    t("videoDetail.relink.differs.title"),
                    t("videoDetail.relink.differs.body"),
                    [
                        { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
                        {
                            text: t("videoDetail.relink.differs.confirm"),
                            onPress: () => resolve(true),
                        },
                    ]
                );
            }),
        [t]
    );

    const relink = useCallback(async () => {
        if (!video || isRunningRef.current) return;
        isRunningRef.current = true;
        setIsRelinking(true);

        const refuse = (reason: keyof typeof REFUSALS) => {
            if (!isMountedRef.current) return;
            const { title, body } = REFUSALS[reason];
            Alert.alert(t(title), t(body));
        };

        let pickedUri: string | null = null;
        try {
            const access = await requestPhotosAccess();
            if (access === "none") {
                Alert.alert(
                    t("permissions.photoLibraryRequired.title"),
                    t("permissions.photoLibraryRequired.body")
                );
                return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["videos"],
                allowsEditing: false,
                quality: 1,
                shouldDownloadFromNetwork: true,
                videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
            });
            const picked = result.canceled ? null : result.assets[0];
            if (!picked) return;
            pickedUri = picked.uri;
            const assetId = picked.assetId;
            if (!assetId) return refuse("failed");

            const lookup = await lookupAssetWithDownload(assetId);
            if (isOutsideLimitedSelection({ assetId, access, lookup: lookup.status })) {
                return refuse("outsideSelection");
            }
            // A movie whose lookup fails, such as slow motion, can still be described (#102)
            const candidate =
                lookup.status === "found"
                    ? lookup.info
                    : {
                        duration: (picked.duration ?? 0) / 1000,
                        creationTime: (await getAssetCaptureInfo(assetId))?.creationTime,
                    };
            if (lookup.status === "notFound" || candidate.creationTime == null) {
                return refuse("failed");
            }

            const owner = await getVideoByAssetId(assetId);
            if (owner && owner.id !== video.id) return refuse("alreadyUsed");

            if (!isMountedRef.current) return;
            if (
                compareWithRecord(video, {
                    duration: candidate.duration,
                    creationTime: candidate.creationTime,
                }) === "differs" &&
                !(await confirmDifferentMovie())
            ) {
                return;
            }

            if (!(await relinkVideoAsset(video.id, video.assetId, assetId))) {
                return refuse("failed");
            }

            // The poster is a convenience: the row already points at the movie
            try {
                if (!(await thumbnailFileExists(video.thumbnailUri))) {
                    await updateVideoThumbnailUri(
                        video.id,
                        await generateAndSaveThumbnail(picked.uri, video.id)
                    );
                }
            } catch {
                // The startup check makes it again
            }
            if (isMountedRef.current) refresh();
        } catch {
            refuse("failed");
        } finally {
            await discardPickedFile(pickedUri);
            isRunningRef.current = false;
            if (isMountedRef.current) setIsRelinking(false);
        }
    }, [video, refresh, t, confirmDifferentMovie]);

    return { canRelink, isRelinking, relink };
}
