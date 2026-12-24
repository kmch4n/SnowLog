import type { DiaryEntry } from "@/types";

export type DiaryDetail =
    | { field: "temperature" | "fatigueLevel" | "expenses" | "numberOfRuns"; value: number }
    | { field: "companions"; value: string };

/** The filled optional fields of a diary entry, in the order of the editor */
export function getDiaryDetails(diary: DiaryEntry): DiaryDetail[] {
    const details: DiaryDetail[] = [];
    if (diary.temperature != null) details.push({ field: "temperature", value: diary.temperature });
    if (diary.companions) details.push({ field: "companions", value: diary.companions });
    if (diary.fatigueLevel != null) details.push({ field: "fatigueLevel", value: diary.fatigueLevel });
    if (diary.expenses != null) details.push({ field: "expenses", value: diary.expenses });
    if (diary.numberOfRuns != null) details.push({ field: "numberOfRuns", value: diary.numberOfRuns });
    return details;
}
