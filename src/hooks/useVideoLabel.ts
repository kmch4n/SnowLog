import { useCallback } from "react";

import { useTranslation } from "@/i18n/useTranslation";
import type { VideoWithTags } from "@/types";
import { formatDate, formatDurationLabel } from "@/utils/dateUtils";

/** Spoken description of a video card: title, full date, length, techniques and state. */
export function useVideoLabel(): (video: VideoWithTags) => string {
    const { t, locale } = useTranslation();
    return useCallback(
        (video) =>
            [
                video.title ?? video.filename,
                formatDate(video.capturedAt, locale),
                formatDurationLabel(video.duration, locale),
                video.skiResortName,
                ...(video.techniques ?? []),
                ...video.tags.filter((tag) => tag.type !== "technique").map((tag) => tag.name),
                video.isFavorite === 1 ? t("a11y.iconFavorite") : null,
                video.isFileAvailable === 0 ? t("videoDetail.fileMissing") : null,
            ]
                .filter((part): part is string => Boolean(part))
                .join(t("a11y.listSeparator")),
        [t, locale]
    );
}
