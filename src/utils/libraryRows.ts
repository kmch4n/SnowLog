/**
 * Turns the video list into the rows of the Home screen.
 *
 * Type-only imports, so `scripts/tests/libraryRows.test.cjs` can compile this
 * file on its own.
 */
import type { VideoSortOrder, VideoWithTags } from "../types";

/** Bucket for videos without a resort. Must not collide with any real resort name. */
export const UNSET_RESORT_SENTINEL = "__SNOWLOG_UNSET_RESORT__";

export type LibraryViewMode = "grid" | "list";

export interface VideoSection {
    /** Resort name, or UNSET_RESORT_SENTINEL */
    title: string;
    videos: VideoWithTags[];
}

export type LibraryRow =
    | { kind: "hero"; key: string; video: VideoWithTags; title: string; count: number }
    | { kind: "header"; key: string; title: string; count: number }
    | { kind: "wide"; key: string; video: VideoWithTags }
    | { kind: "pair"; key: string; videos: [VideoWithTags, VideoWithTags] }
    | { kind: "item"; key: string; video: VideoWithTags };

/**
 * 動画をスキー場別にセクション化する。
 *
 *   - "newest": セクション内 capturedAt desc、セクション順はセクション最新 capturedAt desc
 *   - "oldest": セクション内 capturedAt asc、セクション順はセクション最古 capturedAt asc
 *   - "resort": セクション名の localeCompare 昇順（「スキー場未設定」は末尾）、
 *               セクション内は capturedAt desc を維持
 *
 * @param videos capturedAt の降順であること（`useVideos` が返す順）
 */
export function buildVideoSections(
    videos: VideoWithTags[],
    sortOrder: VideoSortOrder
): VideoSection[] {
    const byResort = new Map<string, VideoWithTags[]>();
    for (const video of videos) {
        const key = video.skiResortName ?? UNSET_RESORT_SENTINEL;
        const bucket = byResort.get(key);
        if (bucket) bucket.push(video);
        else byResort.set(key, [video]);
    }

    if (sortOrder === "oldest") {
        for (const list of byResort.values()) list.reverse();
    }

    const entries = Array.from(byResort.entries());
    if (sortOrder === "newest") {
        entries.sort((a, b) => b[1][0].capturedAt - a[1][0].capturedAt);
    } else if (sortOrder === "oldest") {
        entries.sort((a, b) => a[1][0].capturedAt - b[1][0].capturedAt);
    } else {
        entries.sort(([a], [b]) => {
            // unset bucket sinks to the bottom regardless of locale
            if (a === UNSET_RESORT_SENTINEL) return 1;
            if (b === UNSET_RESORT_SENTINEL) return -1;
            return a.localeCompare(b, "ja");
        });
    }

    return entries.map(([title, list]) => ({ title, videos: list }));
}

function pairUp(videos: VideoWithTags[]): LibraryRow[] {
    const rows: LibraryRow[] = [];
    for (let i = 0; i + 1 < videos.length; i += 2) {
        const pair: [VideoWithTags, VideoWithTags] = [videos[i], videos[i + 1]];
        rows.push({ kind: "pair", key: `pair-${pair[0].id}`, videos: pair });
    }
    return rows;
}

const wide = (video: VideoWithTags): LibraryRow => ({
    kind: "wide",
    key: `wide-${video.id}`,
    video,
});

/**
 * Lays sections out as rows; every video appears exactly once.
 *
 * In the grid the first video leads as the hero and stands in for its section's
 * header. An odd remainder gets one full-width card rather than a hole: first in
 * a section, but last under the hero, where two large images would compete.
 */
export function buildLibraryRows(
    sections: VideoSection[],
    viewMode: LibraryViewMode
): LibraryRow[] {
    return sections.flatMap((section, index): LibraryRow[] => {
        const { title, videos } = section;
        const header: LibraryRow = {
            kind: "header",
            key: `header-${title}`,
            title,
            count: videos.length,
        };

        if (viewMode === "list") {
            return [
                header,
                ...videos.map((video): LibraryRow => ({
                    kind: "item",
                    key: `item-${video.id}`,
                    video,
                })),
            ];
        }

        if (index === 0) {
            const [lead, ...rest] = videos;
            const hero: LibraryRow = {
                kind: "hero",
                key: "hero",
                video: lead,
                title,
                count: videos.length,
            };
            return rest.length % 2 === 0
                ? [hero, ...pairUp(rest)]
                : [hero, ...pairUp(rest.slice(0, -1)), wide(rest[rest.length - 1])];
        }

        return videos.length % 2 === 0
            ? [header, ...pairUp(videos)]
            : [header, wide(videos[0]), ...pairUp(videos.slice(1))];
    });
}
