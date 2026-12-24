import * as FileSystem from "expo-file-system/legacy";

import { t } from "@/i18n";
import { isInsideDirectory } from "@/utils/cachePath";

/**
 * 取り込みの前に、選んだ動画をアプリのキャッシュへ写す（ステージング）。
 *
 * 写真ピッカーが返す URI は、ピッカーを閉じたあとも読めるとは限らない。保存までの間
 * （単体ではフォームの入力中、一括では順番待ちの間）読めるように、自分のキャッシュに
 * 置いてから使う。置いたファイルの削除は呼び出し側が持つ（単体は pickScratchFiles、
 * 一括は 1 本ごとに即時）。
 *
 * expo-image-picker は選んだ動画の実体をキャッシュに書き出し、自分では消さない（#104）。
 * ステージングはそれを移動し、使わなかったものは discardPickedFile で消す。
 */

export const IMPORT_CACHE_DIR = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}video-import/`;

/** ピッカーが返し得るもののうち、コピーできる URI だけを受け付ける */
export function isSupportedImportUri(sourceUri: string): boolean {
    return sourceUri.startsWith("file://") || sourceUri.startsWith("content://");
}

async function ensureImportCacheDir(): Promise<void> {
    if (!IMPORT_CACHE_DIR) return;
    const info = await FileSystem.getInfoAsync(IMPORT_CACHE_DIR);
    if (!info.exists) {
        await FileSystem.makeDirectoryAsync(IMPORT_CACHE_DIR, { intermediates: true });
    }
}

function inferExtension(filename?: string | null, uri?: string | null): string {
    const target = filename ?? uri ?? "";
    const match = target.match(/\.([a-zA-Z0-9]+)(?:$|\?)/);
    return match ? match[1].toLowerCase() : "mov";
}

/** 候補のうち、最初に使える URI を返す。スローモーションの localUri にはスキームが無い（#102） */
export function pickImportSource(candidates: (string | null | undefined)[]): string | null {
    return candidates.find((uri): uri is string => !!uri && isSupportedImportUri(uri)) ?? null;
}

/**
 * 動画を取り込み用のキャッシュに置き、その URI を返す。非対応の URI は投げる。
 * アプリのキャッシュにあるファイル（ピッカーが書き出したもの）は移動し、ほかは複製する
 */
export async function stageAssetFile(sourceUri: string, filename?: string | null): Promise<string> {
    if (!isSupportedImportUri(sourceUri) || !IMPORT_CACHE_DIR) {
        throw new Error(t("import.bulk.unsupported"));
    }
    await ensureImportCacheDir();
    const dest = `${IMPORT_CACHE_DIR}${Date.now()}-${Math.random().toString(36).slice(2)}.${inferExtension(
        filename,
        sourceUri
    )}`;
    if (isInsideDirectory(sourceUri, FileSystem.cacheDirectory)) {
        await FileSystem.moveAsync({ from: sourceUri, to: dest });
    } else {
        await FileSystem.copyAsync({ from: sourceUri, to: dest });
    }
    return dest;
}

/** ステージしたコピーを消す。既に無くても失敗にしない */
export async function deleteStagedFile(uri: string): Promise<void> {
    await FileSystem.deleteAsync(uri, { idempotent: true });
}

/**
 * ピッカーが書き出したファイルを消す。ステージングで移動済みなら何もしない。
 * アプリのキャッシュの外（写真ライブラリの実体など）には触れない
 */
export async function discardPickedFile(uri: string | null | undefined): Promise<void> {
    if (!uri || !isInsideDirectory(uri, FileSystem.cacheDirectory)) return;
    try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch {
        // The next launch clears it
    }
}

/**
 * Folders in the cache that only an import in progress uses: ours, expo-image-picker's,
 * and expo-media-library's slow-motion exports.
 */
const IMPORT_CACHE_FOLDERS = ["video-import/", "ImagePicker/", "MediaLibrary/"];

/** Removes what an interrupted import left behind. Call only while no import can run. */
export async function clearImportCache(): Promise<void> {
    const cacheDirectory = FileSystem.cacheDirectory;
    if (!cacheDirectory) return;
    await Promise.all(
        IMPORT_CACHE_FOLDERS.map((folder) =>
            FileSystem.deleteAsync(`${cacheDirectory}${folder}`, { idempotent: true }).catch(() => {})
        )
    );
}
