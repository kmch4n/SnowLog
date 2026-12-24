import type { SupportedLocale } from "../i18n/types";
import type { VideoWithTags } from "../types";
import { formatDate, formatDateTime, toIntlLocale } from "./dateUtils";

type CaptionSource = Pick<
    VideoWithTags,
    "title" | "filename" | "capturedAt" | "techniques" | "tags"
>;

export interface VideoCaption {
    /** The user's title, or the capture date when there is none */
    primary: string;
    /** What the primary line leaves out: date or time, then techniques and tags */
    details: string[];
}

/** ICU versions differ in the space before AM/PM; treat all spaces alike */
const normalize = (text: string) => text.replace(/\s/gu, " ").trim();

/** An import the user did not name is titled with its capture date and time. */
export function hasOwnTitle(
    video: Pick<VideoWithTags, "title" | "capturedAt">
): boolean {
    if (!video.title?.trim()) return false;
    const title = normalize(video.title);
    return !(["ja", "en"] as const).some(
        (locale) => normalize(formatDateTime(video.capturedAt, locale)) === title
    );
}

/** Text for a video card. File names and automatic titles say nothing a date does not. */
export function buildVideoCaption(video: CaptionSource, locale: SupportedLocale): VideoCaption {
    const labels = [
        ...(video.techniques ?? []),
        ...video.tags.filter((tag) => tag.type !== "technique").map((tag) => tag.name),
    ];
    const date = formatDate(video.capturedAt, locale);
    if (hasOwnTitle(video)) {
        return { primary: video.title!.trim(), details: [date, ...labels] };
    }
    const time = new Date(video.capturedAt * 1000).toLocaleTimeString(toIntlLocale(locale), {
        hour: "2-digit",
        minute: "2-digit",
    });
    return { primary: date, details: [time, ...labels] };
}

/** "11/7" — digits only, for the numeral face. */
export function formatMonthDayDigits(capturedAt: number): string {
    const date = new Date(capturedAt * 1000);
    return `${date.getMonth() + 1}/${date.getDate()}`;
}
