import { useCallback, useEffect, useRef, useState } from "react";

import { updateFileAvailability } from "@/database/repositories/videoRepository";
import { resolveManagedPath } from "@/services/managedVideoFileService";
import { lookupAssetOnDevice, requestPhotosAccess } from "@/services/mediaService";
import type { Video } from "@/types";
import {
    decidePlaybackSource,
    type PhotosAccess,
    type PlaybackResolution,
} from "@/utils/playbackSource";

/** 写真ライブラリから読めた動画の寸法と長さ。プレイヤーの高さとメタ行に使う */
export interface PlaybackAssetMeta {
    width: number;
    height: number;
    duration: number;
}

export type PlaybackStatus =
    | "resolving"
    | "ready"
    /** iCloud だけにある。`load` でダウンロードを始める（#86） */
    | "needsDownload"
    /** 検索かプレイヤーが失敗した。`load` で再試行する（#103） */
    | "failed"
    | "missing"
    /** 写真へのアクセスが足りず解決できなかった（#87）。ファイル欠損とは別の表示にする */
    | "notAccessible";

export interface PlaybackSourceState {
    status: PlaybackStatus;
    /** 再生する URI。`status` が `ready` のときだけ入る */
    videoUri: string | null;
    assetInfoMeta: PlaybackAssetMeta | null;
    /** ユーザーの操作で再生を始める。端末に無い動画はここで初めてダウンロードされる */
    load: () => void;
    /** プレイヤーが再生できなかった */
    reportPlayerError: () => void;
}

type PlaybackFields = Pick<
    Video,
    "id" | "isFileAvailable" | "storageMode" | "managedVideoPath" | "assetId"
>;

/**
 * 動画詳細のプレイヤーに渡す再生元を解決する
 *
 * 解決の結果で `isFileAvailable` を書き換えたら `refresh` を呼んで行を読み直させる。
 * 何を表示し何を書くかの判断は `decidePlaybackSource`（純粋関数・テスト済み）に任せる。
 */
export function usePlaybackSource(
    video: PlaybackFields | null | undefined,
    refresh: () => void
): PlaybackSourceState {
    const [status, setStatus] = useState<PlaybackStatus>("resolving");
    const [videoUri, setVideoUri] = useState<string | null>(null);
    const [assetInfoMeta, setAssetInfoMeta] = useState<PlaybackAssetMeta | null>(null);
    const [attempt, setAttempt] = useState(0);

    // Stable ref so the media-resolution effect can refresh without depending on it
    const refreshRef = useRef(refresh);
    refreshRef.current = refresh;

    // Every save refetches the row and hands back a new `video` object. Only the
    // fields below decide what the player plays, so the source is resolved again
    // only when one of them changes — not on every autosave, which would unmount
    // the player and re-request an iCloud asset each time.
    const playbackVideoId = video?.id;
    const playbackIsFileAvailable = video?.isFileAvailable;
    const playbackStorageMode = video?.storageMode;
    const playbackManagedVideoPath = video?.managedVideoPath;
    const playbackAssetId = video?.assetId;

    // 解決結果の判定に使う「いま DB にある値」。effect の依存にすると、解決に成功して
    // 0 → 1 に戻した瞬間に effect が走り直し、プレイヤーを一度消して解決をやり直すため ref で読む
    const wasAvailableRef = useRef(playbackIsFileAvailable === 1);
    wasAvailableRef.current = playbackIsFileAvailable === 1;

    useEffect(() => {
        if (playbackVideoId === undefined || playbackAssetId === undefined) return;
        // 解決が長引く間に再生元が変わったら、古い結果を新しい再生元の上に書かない
        let cancelled = false;
        setStatus("resolving");
        setVideoUri(null);
        setAssetInfoMeta(null);

        // 「ファイル無し」（isFileAvailable = 0）の行でも解決を試みる。以前は 1 の行しか
        // 試さなかったので、写真へのアクセスが限定されていた間に 0 になった動画は、
        // フルアクセスに戻しても二度と再生できなかった（#87）。
        (async () => {
            try {
                let resolution: PlaybackResolution = "notFound";
                let uri: string | null = null;
                // アプリが持つコピーは写真ライブラリを一切見ない。権限が
                // 拒否されていても、元の写真が消えていても再生できる。
                let access: PhotosAccess = "all";

                if (playbackStorageMode === "copy") {
                    // コピーが見つからなくても写真ライブラリへ黙って
                    // フォールバックしない——別物を掴むことになる。
                    uri = playbackManagedVideoPath
                        ? await resolveManagedPath(playbackManagedVideoPath)
                        : null;
                    if (uri) resolution = "ready";
                } else {
                    access = await requestPhotosAccess();
                    if (cancelled) return;
                    if (access !== "none") {
                        const lookup = await lookupAssetOnDevice(playbackAssetId);
                        if (cancelled) return;
                        if (lookup.status === "found") {
                            const { info } = lookup;
                            // expo-video は写真ライブラリの動画を必ず通信ありで開く。
                            // 端末に無い動画は、確認するまでプレイヤーに渡さない
                            resolution = info.localUri ? "ready" : "needsDownload";
                            uri = info.uri ?? info.localUri ?? null;
                            setAssetInfoMeta({
                                width: info.width,
                                height: info.height,
                                duration: info.duration,
                            });
                        } else {
                            resolution = lookup.status;
                        }
                    }
                }
                if (cancelled) return;

                const decision = decidePlaybackSource({
                    resolution,
                    access,
                    wasAvailable: wasAvailableRef.current,
                });
                // 高さ変更は LAYOUT_SPRING の layout transition が滑らかに遷移させる
                if (decision.kind === "play") setVideoUri(uri);
                setStatus(decision.kind === "play" ? "ready" : decision.kind);

                if ("markAvailable" in decision && decision.markAvailable) {
                    await updateFileAvailability(playbackVideoId, true);
                    refreshRef.current();
                } else if (decision.kind === "missing" && decision.markMissing) {
                    await updateFileAvailability(playbackVideoId, false);
                    refreshRef.current();
                }
            } catch {
                // コピーの確認か DB の書き込みの失敗。再生できる状態になっていればそのまま続ける
                if (!cancelled) setStatus((current) => (current === "resolving" ? "failed" : current));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [playbackVideoId, playbackStorageMode, playbackManagedVideoPath, playbackAssetId, attempt]);

    const load = useCallback(() => {
        if (playbackStorageMode === "copy" || playbackAssetId === undefined) {
            setAttempt((current) => current + 1);
            return;
        }
        // 検索が失敗する動画（スローモーションなど）もプレイヤーは開けることがある
        setVideoUri(`ph://${playbackAssetId}`);
        setStatus("ready");
    }, [playbackStorageMode, playbackAssetId]);

    const reportPlayerError = useCallback(() => {
        setVideoUri(null);
        setStatus("failed");
    }, []);

    return { status, videoUri, assetInfoMeta, load, reportPlayerError };
}
