import type { SupportedLocale } from "../i18n/types";
import { formatDateTime } from "./dateUtils";

/**
 * The title an import gets when the user leaves it empty: its capture date and
 * time. Kept in one place because the detail screen has to recognise such a title
 * to move it along with an edited capture date (#93).
 */

const LOCALES: SupportedLocale[] = ["ja", "en"];

/** ICU versions differ in the space before AM/PM (U+202F or U+0020); treat them alike */
function normalizeSpaces(text: string): string {
    return text.replace(/\u202f/g, " ");
}

/** The title written for an import the user did not name */
export function buildDefaultTitle(capturedAt: number, locale: SupportedLocale): string {
    return formatDateTime(capturedAt, locale);
}

/** The language a title is the default one in, or undefined when the user wrote it */
function defaultTitleLocale(title: string, capturedAt: number): SupportedLocale | undefined {
    const current = normalizeSpaces(title);
    return LOCALES.find(
        (candidate) => normalizeSpaces(buildDefaultTitle(capturedAt, candidate)) === current
    );
}

/** Whether the title says no more than the capture date does */
export function isDefaultTitle(title: string, capturedAt: number): boolean {
    return defaultTitleLocale(title, capturedAt) !== undefined;
}

export interface TitleChange {
    from: string;
    to: string;
}

/**
 * The title change that goes with a new capture date, or null when the title stays.
 *
 * Only a title that is exactly the default one for the old date is replaced, in the
 * language it was written in. Anything the user added to it, and a default title
 * formatted in another time zone, counts as the user's own text.
 */
export function followCaptureDate(
    title: string | null,
    oldCapturedAt: number,
    newCapturedAt: number
): TitleChange | null {
    if (title === null) return null;
    const locale = defaultTitleLocale(title, oldCapturedAt);
    if (!locale) return null;

    const to = buildDefaultTitle(newCapturedAt, locale);
    return to === title ? null : { from: title, to };
}
