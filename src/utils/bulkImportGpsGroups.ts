import type { BulkImportGpsGroup, BulkImportItem } from "../types";
import { toDateKey } from "./dateUtils";

/**
 * 一括取り込みの結果を、GPS で見つかったスキー場ごとにまとめる。
 *
 * - グループに入るのは取り込みに成功し、スキー場が見つかった動画だけ
 * - 表示する距離はグループで最も近いもの（最初に処理した 1 本の値ではない）
 * - 同じ日の未設定の動画にもスキー場を広げてよいのは、その日に見つかったスキー場が
 *   1 つだけの日に限る。2 か所見つかった日に片方を自動で埋めると誤りになり得るため
 *
 * 同じ日の未設定の動画の検索は DB を引くので、呼び出し側が渡す（テストでは偽物）。
 * 引数は撮影日時（秒）の一覧と、今回スキー場が見つかった動画の ID（除外用）。
 */
export async function buildBulkImportGpsGroups(
    items: BulkImportItem[],
    findSameDayUnassignedVideoIds: (
        capturedAtValues: number[],
        excludeVideoIds: string[]
    ) => Promise<string[]>
): Promise<BulkImportGpsGroup[]> {
    const detected = items.filter(
        (item): item is BulkImportItem & { videoId: string; detectedResort: string } =>
            item.status === "success" && !!item.detectedResort && !!item.videoId
    );
    const detectedVideoIds = detected.map((item) => item.videoId);

    const resortNamesByDay = new Map<string, Set<string>>();
    for (const item of detected) {
        if (item.capturedAt == null) continue;
        const dateKey = toDateKey(item.capturedAt);
        const resortNames = resortNamesByDay.get(dateKey) ?? new Set<string>();
        resortNames.add(item.detectedResort);
        resortNamesByDay.set(dateKey, resortNames);
    }

    const byResort = new Map<
        string,
        { distanceKm: number; videoIds: string[]; capturedAtValues: number[] }
    >();
    for (const item of detected) {
        const entry = byResort.get(item.detectedResort);
        if (entry) {
            entry.videoIds.push(item.videoId);
            if (item.detectedResortDistance != null) {
                entry.distanceKm = Math.min(entry.distanceKm, item.detectedResortDistance);
            }
            if (item.capturedAt != null) {
                entry.capturedAtValues.push(item.capturedAt);
            }
        } else {
            byResort.set(item.detectedResort, {
                distanceKm: item.detectedResortDistance ?? 0,
                videoIds: [item.videoId],
                capturedAtValues: item.capturedAt != null ? [item.capturedAt] : [],
            });
        }
    }

    const groups: BulkImportGpsGroup[] = [];
    for (const [resortName, data] of byResort.entries()) {
        const eligibleCapturedAtValues = data.capturedAtValues.filter(
            (capturedAt) => resortNamesByDay.get(toDateKey(capturedAt))?.size === 1
        );
        const sameDayUnassignedVideoIds = await findSameDayUnassignedVideoIds(
            eligibleCapturedAtValues,
            detectedVideoIds
        );
        groups.push({
            resortName,
            distanceKm: data.distanceKm,
            videoIds: data.videoIds,
            sameDayUnassignedVideoIds,
            confirmed: true,
        });
    }
    return groups;
}
