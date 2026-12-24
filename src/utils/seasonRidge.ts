import type { HeatmapDay, Season } from "../types/dashboard";
import { seasonMonths } from "./dateUtils";

/** Days 1-7, 8-14, 15-21 and 22-end. */
export const PARTS_PER_MONTH = 4;

export interface SeasonRidge {
    /** Videos per quarter-month, from the first season month to the last */
    counts: number[];
    /** The same values smoothed over their neighbours and scaled to 0..1 */
    silhouette: number[];
    max: number;
    /** Index of the highest count, the earliest one on a tie; null without videos */
    peakIndex: number | null;
}

/** Values the season ridgeline draws. Days outside the season are ignored. */
export function buildSeasonRidge(days: HeatmapDay[], season: Season): SeasonRidge {
    const monthIndex = new Map(
        seasonMonths(season).map(({ year, month }, index) => [
            `${year}-${String(month).padStart(2, "0")}`,
            index,
        ])
    );

    const counts = new Array<number>(monthIndex.size * PARTS_PER_MONTH).fill(0);
    for (const day of days) {
        const index = monthIndex.get(day.dateKey.slice(0, 7));
        if (index === undefined) continue;
        const dayOfMonth = Number(day.dateKey.slice(8, 10));
        const part = Math.min(Math.floor((dayOfMonth - 1) / 7), PARTS_PER_MONTH - 1);
        counts[index * PARTS_PER_MONTH + part] += day.count;
    }

    const max = Math.max(...counts);
    const smoothed = counts.map((count, i) => {
        const before = counts[i - 1] ?? 0;
        const after = counts[i + 1] ?? 0;
        return (before + 2 * count + after) / 4;
    });
    const smoothedMax = Math.max(...smoothed);

    return {
        counts,
        silhouette: smoothed.map((value) => (smoothedMax > 0 ? value / smoothedMax : 0)),
        max,
        peakIndex: max > 0 ? counts.indexOf(max) : null,
    };
}
