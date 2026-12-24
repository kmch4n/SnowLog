import { useCallback, useEffect, useState } from "react";

import { getTagsForVideo, setTagsForVideo } from "../database/repositories/tagRepository";
import {
    getVideoById,
    setUserCapturedAt,
    toggleFavorite as toggleFavoriteInDb,
    updateVideoMeta,
} from "../database/repositories/videoRepository";
import { hapticLight } from "../services/hapticsService";
import { managedPathExists } from "../services/managedVideoFileService";
import { checkAssetExists } from "../services/mediaService";
import { deleteVideoWithCleanup } from "../services/videoDeletionService";
import { t } from "../i18n";
import type { VideoWithTags } from "../types";
import { followCaptureDate, type TitleChange } from "../utils/defaultTitle";
import { parseTechniques } from "../utils/parseTechniques";
import { normalizeVideoStorageMode } from "../utils/videoStorageMode";

/**
 * 動画1件の詳細情報を取得・更新するカスタムフック
 */
export function useVideoDetail(videoId: string) {
    const [video, setVideo] = useState<VideoWithTags | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    /**
     * `isCancelled` は他の 3 フックと形を揃えるための防御であって、現状の導線で
     * 発火する経路は無い。`/video/[id]` へは全て `router.push` / `replace` で入り、
     * 毎回新しい画面インスタンスが `videoId` を固定して載るため、マウント済みの
     * インスタンスで `videoId` が変わることがない（`_layout.tsx` に `getId` も無い）。
     * 動画間をスワイプで移動する UI を将来入れるとインスタンスが再利用されるので、
     * そのときに効く。
     *
     * 読み込み表示（`isLoading`）を出すのは最初の取得だけ。保存後の再取得で出すと、
     * 詳細画面は読み込み中の表示に切り替わる作りなので、その一瞬にプレイヤーと入力欄が
     * アンマウントされうる（入力中のフォーカスが外れ、再生が頭に戻る）。`useVideos` の
     * `showLoading` と同じ考え方。
     */
    const fetchVideo = useCallback(
        async (
            options: { isCancelled?: () => boolean; showLoading?: boolean } = {}
        ) => {
            const isCancelled = options.isCancelled ?? (() => false);
            if (options.showLoading) {
                setIsLoading(true);
            }
            setError(null);
            try {
                const raw = await getVideoById(videoId);
                if (isCancelled()) return;
                if (!raw) {
                    setError(t("videoDetail.notFound"));
                    return;
                }
                const tags = await getTagsForVideo(videoId);
                if (isCancelled()) return;
                const techniques = parseTechniques(raw.techniques as string | null);
                setVideo({
                    ...raw,
                    tags,
                    techniques,
                    storageMode: normalizeVideoStorageMode(raw.storageMode),
                });
            } catch (e) {
                if (!isCancelled()) {
                    setError(e instanceof Error ? e.message : t("videoDetail.loadFailed"));
                }
            } finally {
                setIsLoading(false);
            }
        },
        [videoId]
    );

    useEffect(() => {
        let cancelled = false;
        fetchVideo({ isCancelled: () => cancelled, showLoading: true });
        return () => {
            cancelled = true;
        };
    }, [fetchVideo]);

    /** タイトルを更新する（debounceはUI側で実装） */
    const updateTitle = useCallback(
        async (title: string | null) => {
            await updateVideoMeta(videoId, { title });
            await fetchVideo();
        },
        [videoId, fetchVideo]
    );

    /** 滑走種別を更新する（即時保存） */
    const updateTechniques = useCallback(
        async (techniques: string[]) => {
            const json = techniques.length > 0 ? JSON.stringify(techniques) : null;
            await updateVideoMeta(videoId, { techniques: json });
            await fetchVideo();
        },
        [videoId, fetchVideo]
    );

    /** メモを更新する */
    const updateMemo = useCallback(
        async (memo: string) => {
            await updateVideoMeta(videoId, { memo });
            await fetchVideo();
        },
        [videoId, fetchVideo]
    );

    /** スキー場名を更新する */
    const updateSkiResort = useCallback(
        async (skiResortName: string | null) => {
            await updateVideoMeta(videoId, { skiResortName });
            await fetchVideo();
        },
        [videoId, fetchVideo]
    );

    /**
     * Sets the capture date and time the user chose (Unix seconds) and marks it as
     * user-set. A title that is still the default one moves to the new date; the
     * change is returned so the screen can update its title input.
     */
    const updateCapturedAt = useCallback(
        async (capturedAt: number): Promise<TitleChange | null> => {
            const row = await getVideoById(videoId);
            const titleChange = row
                ? followCaptureDate(row.title, row.capturedAt, capturedAt)
                : null;
            await setUserCapturedAt(videoId, capturedAt, titleChange);
            await fetchVideo();
            return titleChange;
        },
        [videoId, fetchVideo]
    );

    /** タグを入れ替える */
    const updateTags = useCallback(
        async (tagIds: number[]) => {
            await setTagsForVideo(videoId, tagIds);
            await fetchVideo();
        },
        [videoId, fetchVideo]
    );

    /** お気に入り状態をトグルする */
    const toggleFavorite = useCallback(async () => {
        if (!video) return;
        hapticLight();
        await toggleFavoriteInDb(videoId, video.isFavorite !== 1);
        await fetchVideo();
    }, [video, videoId, fetchVideo]);

    /** 元ファイルの存在を確認する */
    const checkFileExists = useCallback(async (): Promise<boolean> => {
        if (!video) return false;
        if (video.storageMode === "copy") {
            // パスの無い copy 行は所有ファイルを特定できない。Photos へ問い合わせ
            // ても別物なので、素直に「無い」と答える。
            if (!video.managedVideoPath) return false;
            return managedPathExists(video.managedVideoPath);
        }
        return checkAssetExists(video.assetId);
    }, [video]);

    /**
     * 動画レコードと所有ファイルを削除する。
     *
     * 順序（行が先、ファイルが後）を自前で持たず共有サービスへ委ねる。以前は
     * ここと一括削除がそれぞれ手順を書いていて、どちらもファイルを先に消して
     * いた——失敗すると再生できない行が残る。
     */
    const removeVideo = useCallback(async () => {
        await deleteVideoWithCleanup(videoId);
    }, [videoId]);

    return {
        video,
        isLoading,
        error,
        refresh: () => fetchVideo(),
        updateTitle,
        updateTechniques,
        updateMemo,
        updateSkiResort,
        updateCapturedAt,
        updateTags,
        toggleFavorite,
        checkFileExists,
        removeVideo,
    };
}
