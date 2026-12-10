import * as FileSystem from "expo-file-system/legacy";

import { t } from "@/i18n";

/**
 * 取り込みの前に、選んだ動画をアプリのキャッシュへ写す（ステージング）。
 *
 * 写真ピッカーが返す URI は、ピッカーを閉じたあとも読めるとは限らない。保存までの間
 * （単体ではフォームの入力中、一括では順番待ちの間）読めるように、自分のキャッシュに
 * コピーしてから使う。コピーの削除は呼び出し側が持つ（単体は pickScratchFiles、
 * 一括は 1 本ごとに即時）。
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

/** 動画をキャッシュへコピーし、コピー先の URI を返す。非対応の URI は投げる */
export async function stageAssetFile(sourceUri: string, filename?: string | null): Promise<string> {
    if (!isSupportedImportUri(sourceUri) || !IMPORT_CACHE_DIR) {
        throw new Error(t("import.bulk.unsupported"));
    }
    await ensureImportCacheDir();
    const dest = `${IMPORT_CACHE_DIR}${Date.now()}-${Math.random().toString(36).slice(2)}.${inferExtension(
        filename,
        sourceUri
    )}`;
    await FileSystem.copyAsync({ from: sourceUri, to: dest });
    return dest;
}

/** ステージしたコピーを消す。既に無くても失敗にしない */
export async function deleteStagedFile(uri: string): Promise<void> {
    await FileSystem.deleteAsync(uri, { idempotent: true });
}
