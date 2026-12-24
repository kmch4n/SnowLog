import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, max, notInArray, or, sql, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

import { db, videoTags, videos } from "../index";
import type { FilterOptions } from "../../types";
import type { TitleChange } from "../../utils/defaultTitle";
import type { VideoInsert } from "../schema";

/**
 * Escape SQL LIKE special characters, for use with `containsText` below.
 *
 * SQLite's LIKE has no default escape character, so the backslashes added here mean
 * nothing unless the query also names the backslash in an ESCAPE clause. drizzle's
 * `like()` does not.
 * Without it "IMG_0123" (every iPhone filename) matched nothing.
 */
function escapeLike(text: string): string {
    return text.replace(/[\\%_]/g, "\\$&");
}

/** `column LIKE '%<text>%'` with a backslash ESCAPE clause. Case-insensitive for ASCII, as SQLite's LIKE is */
function containsText(column: SQLiteColumn, text: string): SQL {
    return sql`${column} LIKE ${`%${escapeLike(text)}%`} ESCAPE '\\'`;
}

function getLocalDayBounds(unixTimestamp: number): { start: number; end: number } {
    const date = new Date(unixTimestamp * 1000);
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
    return {
        start: Math.floor(start.getTime() / 1000),
        end: Math.floor(end.getTime() / 1000),
    };
}

function getUniqueDayBounds(capturedAtValues: number[]): { start: number; end: number }[] {
    const map = new Map<string, { start: number; end: number }>();
    for (const capturedAt of capturedAtValues) {
        if (!Number.isFinite(capturedAt)) continue;
        const bounds = getLocalDayBounds(capturedAt);
        map.set(`${bounds.start}:${bounds.end}`, bounds);
    }
    return Array.from(map.values());
}

function buildUnassignedResortCondition() {
    return or(isNull(videos.skiResortName), eq(videos.skiResortName, ""))!;
}

/**
 * 動画に関するDB操作をまとめたリポジトリ
 */

/** 動画を1件挿入する */
export async function insertVideo(data: VideoInsert): Promise<void> {
    await db.insert(videos).values(data);
}

/** IDで動画を1件取得する */
export async function getVideoById(id: string) {
    const result = await db.select().from(videos).where(eq(videos.id, id)).limit(1);
    return result[0] ?? null;
}

/** assetIdで動画を1件取得する（重複インポート防止に使用） */
export async function getVideoByAssetId(assetId: string) {
    const result = await db.select().from(videos).where(eq(videos.assetId, assetId)).limit(1);
    return result[0] ?? null;
}

/** フィルター条件を指定して動画一覧を取得する */
export async function getVideosByFilter(options: FilterOptions = {}) {
    const conditions = [];

    if (options.skiResortName) {
        conditions.push(eq(videos.skiResortName, options.skiResortName));
    }
    if (options.dateFrom) {
        conditions.push(gte(videos.capturedAt, options.dateFrom));
    }
    if (options.dateTo) {
        conditions.push(lte(videos.capturedAt, options.dateTo));
    }
    if (options.searchText) {
        conditions.push(
            or(
                containsText(videos.filename, options.searchText),
                containsText(videos.title, options.searchText),
                containsText(videos.memo, options.searchText),
            )!
        );
    }
    if (options.favoritesOnly) {
        conditions.push(eq(videos.isFavorite, 1));
    }

    // タグフィルターがある場合は該当する動画IDを先に取得
    if (options.tagIds && options.tagIds.length > 0) {
        const taggedVideoIds = await db
            .select({ videoId: videoTags.videoId })
            .from(videoTags)
            .where(inArray(videoTags.tagId, options.tagIds));

        const ids = taggedVideoIds.map((r) => r.videoId);
        if (ids.length === 0) return [];
        conditions.push(inArray(videos.id, ids));
    }

    return db
        .select()
        .from(videos)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(videos.capturedAt));
}

/** メタデータ（メモ・スキー場名・タイトル・滑走種別）を更新する */
export async function updateVideoMeta(
    id: string,
    data: {
        memo?: string;
        skiResortName?: string | null;
        title?: string | null;
        techniques?: string | null; // JSON配列文字列をそのまま受け取る
    }
): Promise<void> {
    await db
        .update(videos)
        .set({ ...data, updatedAt: Math.floor(Date.now() / 1000) })
        .where(eq(videos.id, id));
}

/** お気に入り状態をトグルする */
export async function toggleFavorite(id: string, isFavorite: boolean): Promise<void> {
    await db
        .update(videos)
        .set({ isFavorite: isFavorite ? 1 : 0, updatedAt: Math.floor(Date.now() / 1000) })
        .where(eq(videos.id, id));
}

/** 元ファイルの存在状態を更新する */
export async function updateFileAvailability(id: string, isAvailable: boolean): Promise<void> {
    await db
        .update(videos)
        .set({ isFileAvailable: isAvailable ? 1 : 0, updatedAt: Math.floor(Date.now() / 1000) })
        .where(eq(videos.id, id));
}

/**
 * Points a reference row at the movie the user chose again (#85).
 * Matches only while the row still references `fromAssetId`, so a result that
 * arrives late cannot replace a newer one. Returns false when nothing matched.
 * Throws when another row already owns `toAssetId` (unique index).
 */
export async function relinkVideoAsset(
    id: string,
    fromAssetId: string,
    toAssetId: string
): Promise<boolean> {
    const updated = await db
        .update(videos)
        .set({
            assetId: toAssetId,
            isFileAvailable: 1,
            updatedAt: Math.floor(Date.now() / 1000),
        })
        .where(and(
            eq(videos.id, id),
            eq(videos.assetId, fromAssetId),
            eq(videos.storageMode, "reference")
        ))
        .returning({ id: videos.id });
    return updated.length > 0;
}

/** 動画を削除する（関連する video_tags も cascade で削除される） */
export async function deleteVideo(id: string): Promise<void> {
    await db.delete(videos).where(eq(videos.id, id));
}

/** 全動画を撮影日時の降順で取得する */
export async function getAllVideos() {
    return db.select().from(videos).orderBy(desc(videos.capturedAt));
}

/**
 * capturedAt が明らかに不正な動画のみ取得する（高速修復パス用）。
 * A date the user set is never a repair target, however old it is.
 */
export async function getVideosWithSuspiciousCapturedAt(minValidTimestamp: number) {
    return db
        .select()
        .from(videos)
        .where(and(
            lte(videos.capturedAt, minValidTimestamp),
            eq(videos.capturedAtManual, 0)
        ));
}

/**
 * Startup repair's write. It matches only rows whose date the user has not set,
 * so a caller that forgets to skip them still cannot overwrite one (#93).
 */
export async function updateVideoCapturedAt(id: string, capturedAt: number): Promise<void> {
    await db
        .update(videos)
        .set({ capturedAt, updatedAt: Math.floor(Date.now() / 1000) })
        .where(and(eq(videos.id, id), eq(videos.capturedAtManual, 0)));
}

/**
 * The detail screen's capture-date edit: sets the date and marks it as user-set (#93).
 * `titleChange` replaces the title in the same statement, and only while the row
 * still has the title the change was computed from.
 */
export async function setUserCapturedAt(
    id: string,
    capturedAt: number,
    titleChange: TitleChange | null = null
): Promise<void> {
    await db
        .update(videos)
        .set({
            capturedAt,
            capturedAtManual: 1,
            updatedAt: Math.floor(Date.now() / 1000),
            ...(titleChange && {
                title: sql`CASE WHEN ${videos.title} = ${titleChange.from} THEN ${titleChange.to} ELSE ${videos.title} END`,
            }),
        })
        .where(eq(videos.id, id));
}

/** サムネイルURIを更新する（パス移行・再生成用） */
export async function updateVideoThumbnailUri(id: string, thumbnailUri: string): Promise<void> {
    await db
        .update(videos)
        .set({ thumbnailUri, updatedAt: Math.floor(Date.now() / 1000) })
        .where(eq(videos.id, id));
}

/** 複数動画のスキー場名を一括更新する（一括インポート用） */
export async function updateSkiResortForVideos(
    videoIds: string[],
    skiResortName: string
): Promise<void> {
    if (videoIds.length === 0) return;
    await db
        .update(videos)
        .set({ skiResortName, updatedAt: Math.floor(Date.now() / 1000) })
        .where(inArray(videos.id, videoIds));
}

/** 複数動画のうち、スキー場未設定の動画だけを一括更新する */
export async function updateSkiResortForUnassignedVideos(
    videoIds: string[],
    skiResortName: string
): Promise<void> {
    if (videoIds.length === 0) return;
    await db
        .update(videos)
        .set({ skiResortName, updatedAt: Math.floor(Date.now() / 1000) })
        .where(and(inArray(videos.id, videoIds), buildUnassignedResortCondition()));
}

/** 指定した撮影日と同じ日で、スキー場未設定の動画IDを取得する */
export async function getUnassignedVideoIdsForCapturedDays(
    capturedAtValues: number[],
    excludeVideoIds: string[] = []
): Promise<string[]> {
    const bounds = getUniqueDayBounds(capturedAtValues);
    if (bounds.length === 0) return [];

    const dayConditions = bounds.map((b) =>
        and(gte(videos.capturedAt, b.start), lte(videos.capturedAt, b.end))!
    );
    const conditions = [
        or(...dayConditions)!,
        buildUnassignedResortCondition(),
    ];
    if (excludeVideoIds.length > 0) {
        conditions.push(notInArray(videos.id, excludeVideoIds));
    }

    const rows = await db
        .select({ id: videos.id })
        .from(videos)
        .where(and(...conditions));

    return rows.map((row) => row.id);
}

/** 指定した撮影日と同じ日に登録済みのスキー場名を取得する */
export async function getSkiResortNamesForCapturedDay(
    capturedAt: number,
    excludeVideoId?: string
): Promise<string[]> {
    const bounds = getLocalDayBounds(capturedAt);
    const rows = await db
        .select({ skiResortName: videos.skiResortName, capturedAt: videos.capturedAt })
        .from(videos)
        .where(
            and(
                gte(videos.capturedAt, bounds.start),
                lte(videos.capturedAt, bounds.end),
                excludeVideoId ? notInArray(videos.id, [excludeVideoId]) : undefined
            )
        )
        .orderBy(desc(videos.capturedAt));

    return [...new Set(rows
        .map((row) => row.skiResortName)
        .filter((name): name is string => name != null && name.trim().length > 0))];
}

/** 最近使われたスキー場名を新しい順で取得する */
export async function getRecentSkiResortNames(limit = 3): Promise<string[]> {
    // One row per name. Reading the latest N videos instead returned a single name
    // after a day with more than N videos at one resort (#108)
    const rows = await db
        .select({ skiResortName: videos.skiResortName })
        .from(videos)
        .where(isNotNull(videos.skiResortName))
        .groupBy(videos.skiResortName)
        .orderBy(desc(max(videos.capturedAt)));

    const names = rows.map((row) => row.skiResortName?.trim() ?? "").filter((name) => name !== "");
    return [...new Set(names)].slice(0, limit);
}

/** 複数動画のお気に入り状態を一括設定する */
export async function bulkSetFavorite(
    videoIds: string[],
    isFavorite: boolean
): Promise<void> {
    if (videoIds.length === 0) return;
    await db
        .update(videos)
        .set({ isFavorite: isFavorite ? 1 : 0, updatedAt: Math.floor(Date.now() / 1000) })
        .where(inArray(videos.id, videoIds));
}

/** 複数動画を一括削除する（関連する video_tags も cascade で削除される） */
export async function deleteVideos(videoIds: string[]): Promise<void> {
    if (videoIds.length === 0) return;
    await db.delete(videos).where(inArray(videos.id, videoIds));
}

/** 既にインポート済みの assetId を一括チェックする（重複検出用） */
export async function getExistingAssetIds(
    assetIds: string[]
): Promise<Set<string>> {
    if (assetIds.length === 0) return new Set();
    const rows = await db
        .select({ assetId: videos.assetId })
        .from(videos)
        .where(inArray(videos.assetId, assetIds));
    return new Set(rows.map((r) => r.assetId));
}
