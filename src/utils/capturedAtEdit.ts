/**
 * Rules for the detail screen's capture-date edit (#93). Pure, so the range and
 * the "nothing changed" check are testable without the picker.
 */

/** The earliest date the editor offers: 2000-01-01 00:00 in local time */
export function earliestEditableCaptureDate(): Date {
    return new Date(2000, 0, 1, 0, 0, 0, 0);
}

export type CapturedAtEditResult =
    | { kind: "unchanged" }
    | { kind: "outOfRange" }
    | { kind: "changed"; capturedAt: number };

/**
 * Decides what Save should write.
 *
 * @param picked the picker's value
 * @param currentCapturedAt the stored value, Unix seconds
 * @param latestMs the picker's maximum, the moment the editor opened (ms)
 */
export function resolveEditedCapturedAt(
    picked: Date,
    currentCapturedAt: number,
    latestMs: number
): CapturedAtEditResult {
    const pickedMs = picked.getTime();
    if (!Number.isFinite(pickedMs)) return { kind: "outOfRange" };

    const capturedAt = Math.floor(pickedMs / 1000);
    if (capturedAt === currentCapturedAt) return { kind: "unchanged" };

    if (pickedMs < earliestEditableCaptureDate().getTime() || pickedMs > latestMs) {
        return { kind: "outOfRange" };
    }
    return { kind: "changed", capturedAt };
}
