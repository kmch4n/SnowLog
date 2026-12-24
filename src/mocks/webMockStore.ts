/**
 * Web プレビュー用のインメモリストア
 *
 * Web では SQLite を使わず、各リポジトリの `.web.ts` がこのストアを読み書きする。
 * 以前はリポジトリごとに固定のモック配列を持ち、書き込みはすべて何もしなかったため、
 * 削除・お気に入り・タグ削除・並べ替えを押しても画面が変わらず、動作確認にならなかった
 * （Issue #74 の受け入れ条件）。ここに 1 つの状態としてまとめ、ネイティブと同じ形の行を返す。
 *
 * - 行の形はネイティブのリポジトリが返す生の行に合わせる。特に `videos.techniques` は
 *   JSON 文字列で持つ。フックが `parseTechniques` で文字列として読むため、配列で返すと
 *   滑走種別が常に空になる。
 * - 状態はページの再読み込みで初期値に戻る。永続化はしない。
 * - Web 専用。`.web.ts` からだけ import すること（ネイティブのバンドルに入れない）。
 */
import { DEFAULT_TECHNIQUE_OPTIONS } from "@/constants/techniques";
import { getCurrentSeason, toDateKey } from "@/utils/dateUtils";
import type {
    DiaryEntrySelect,
    TagSelect,
    TechniqueOptionSelect,
    VideoSelect,
} from "@/database/schema";

/**
 * モックの撮影日は「現在のシーズン」の中の、今日までの日付に置く。ダッシュボードは
 * 現在のシーズンを既定で開くので、固定の過去日付だと Web の統計が常に空になる。
 * 未来の日付にもしない（カレンダーや「今月」の絞り込みで不自然になる）。
 * シーズンが始まったばかりで遡りきれないときは、シーズン初日に寄せる。
 */
const SEASON_START = getCurrentSeason().dateFrom;

function daysAgo(days: number, hour: number, minute: number): number {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(hour, minute, 0, 0);
    return Math.max(Math.floor(date.getTime() / 1000), SEASON_START + hour * 3600 + minute * 60);
}

const HAKUBA_AT = daysAgo(16, 9, 30);
const ZAO_AT = daysAgo(9, 10, 15);
const NISEKO_AT = daysAgo(2, 13, 40);
const SEED_CREATED_AT = HAKUBA_AT + 3600;

/**
 * A drawn slope standing in for a first frame. Every screen is built around
 * footage, so a preview without images would hide most layout mistakes.
 */
function poster(sky: string, snow: string, shade: string, peakX: number): string {
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice">`
        + `<rect width="160" height="90" fill="${sky}"/>`
        + `<path d="M0 62 L${peakX} 18 L160 58 V90 H0Z" fill="${shade}"/>`
        + `<path d="M0 74 Q${peakX} 44 160 70 V90 H0Z" fill="${snow}"/>`
        + `<path d="M${peakX} 52 q-22 14 6 22 t-10 16" stroke="${shade}" fill="none" stroke-width="1.6"/>`
        + `</svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function video(
    row: Omit<
        VideoSelect,
        | "capturedAtManual"
        | "isFileAvailable"
        | "storageMode"
        | "managedVideoPath"
        | "updatedAt"
    >
): VideoSelect {
    return {
        ...row,
        capturedAtManual: 0,
        isFileAvailable: 1,
        storageMode: "reference",
        managedVideoPath: null,
        updatedAt: row.createdAt,
    };
}

/** Enough extra runs to fill a grid, several days and a missing first frame. */
function seedMoreRuns(): VideoSelect[] {
    const resorts = [
        "白馬八方尾根スキー場",
        "山形蔵王温泉スキー場",
        "ニセコマウンテンリゾート グラン・ヒラフ",
        null,
    ];
    const skies = ["#1E4E86", "#C9D6E2", "#E58E6B", "#3F7F9E", "#5E6C8F"];
    return Array.from({ length: 13 }, (_, index) => {
        const capturedAt = daysAgo(2 + Math.floor(index / 2) * 4, 9 + (index % 6), 12);
        return video({
            id: `mock-${index + 4}`,
            assetId: `asset-${index + 4}`,
            filename: `run_${index + 4}.mov`,
            thumbnailUri:
                index === 5
                    ? ""
                    : poster(skies[index % skies.length], "#EEF3F8", "#7C93AD", 30 + index * 8),
            duration: 14 + index * 7,
            capturedAt,
            skiResortName: resorts[index % resorts.length],
            memo: "",
            title: index % 4 === 0 ? "中斜面の小回り、板の返りを待つ練習" : null,
            techniques: JSON.stringify(index % 2 === 0 ? ["小回り"] : ["大回り"]),
            isFavorite: index % 5 === 0 ? 1 : 0,
            createdAt: capturedAt + 3600,
        });
    });
}

function seedVideos(): VideoSelect[] {
    return [
        video({
            id: "mock-1",
            thumbnailUri: poster("#2F6FB5", "#EAF1F8", "#9DB8D6", 104),
            assetId: "asset-1",
            filename: "hakuba_carving_run.mov",
            duration: 45,
            capturedAt: HAKUBA_AT,
            skiResortName: "白馬八方尾根スキー場",
            memo: "Focused on edge control and smoother transitions.",
            title: null,
            techniques: JSON.stringify(["大回り", "カービング"]),
            isFavorite: 1,
            createdAt: SEED_CREATED_AT,
        }),
        video({
            id: "mock-2",
            thumbnailUri: poster("#8FA3B8", "#DDE5EC", "#6F8499", 52),
            assetId: "asset-2",
            filename: "zao_mogul_practice.mp4",
            duration: 28,
            capturedAt: ZAO_AT,
            skiResortName: "山形蔵王温泉スキー場",
            memo: "Practiced rhythm and absorption on the mogul line.",
            title: null,
            techniques: JSON.stringify(["小回り", "コブ"]),
            isFavorite: 0,
            createdAt: ZAO_AT + 3600,
        }),
        video({
            id: "mock-3",
            thumbnailUri: poster("#F0B48A", "#F7E6DA", "#8A6C86", 80),
            assetId: "asset-3",
            filename: "niseko_powder_run.mov",
            duration: 62,
            capturedAt: NISEKO_AT,
            skiResortName: "ニセコマウンテンリゾート グラン・ヒラフ",
            memo: "Deep powder run with a stable forward stance.",
            title: null,
            techniques: JSON.stringify(["パウダー"]),
            isFavorite: 0,
            createdAt: NISEKO_AT + 3600,
        }),
        // The same clip imported twice, for the duplicate candidates screen.
        video({
            id: "mock-copy",
            assetId: "asset-copy",
            filename: "zao_mogul_practice_1.mp4",
            thumbnailUri: poster("#8FA3B8", "#DDE5EC", "#6F8499", 52),
            duration: 28,
            capturedAt: ZAO_AT,
            skiResortName: "山形蔵王温泉スキー場",
            memo: "",
            title: null,
            techniques: JSON.stringify(["コブ"]),
            isFavorite: 0,
            createdAt: ZAO_AT + 7200,
        }),
        ...seedMoreRuns(),
    ];
}

function seedTags(): TagSelect[] {
    return [
        { id: 1, name: "大回り", type: "technique" },
        { id: 2, name: "小回り", type: "technique" },
        { id: 3, name: "カービング", type: "technique" },
        { id: 4, name: "コブ", type: "technique" },
        { id: 5, name: "パウダー", type: "technique" },
        { id: 6, name: "フリー", type: "technique" },
        { id: 7, name: "田中コーチ", type: "skier" },
        { id: 8, name: "山田さん", type: "skier" },
        { id: 9, name: "検定練習", type: "custom" },
        { id: 10, name: "朝イチ", type: "custom" },
    ];
}

function seedVideoTags(): { videoId: string; tagId: number }[] {
    return [
        { videoId: "mock-1", tagId: 1 },
        { videoId: "mock-1", tagId: 3 },
        { videoId: "mock-1", tagId: 7 },
        { videoId: "mock-1", tagId: 9 },
        { videoId: "mock-2", tagId: 2 },
        { videoId: "mock-2", tagId: 4 },
        { videoId: "mock-3", tagId: 5 },
        { videoId: "mock-3", tagId: 10 },
    ];
}

function seedTechniqueOptions(): TechniqueOptionSelect[] {
    return DEFAULT_TECHNIQUE_OPTIONS.map((name, index) => ({
        id: index + 1,
        name,
        sortOrder: index,
    }));
}

function seedDiaryEntries(): DiaryEntrySelect[] {
    return [
        {
            id: 1,
            dateKey: toDateKey(HAKUBA_AT),
            skiResortName: "白馬八方尾根スキー場",
            weather: "sunny",
            snowCondition: "packed",
            impressions: "Good grip in the morning, softer after noon.",
            temperature: -4,
            companions: "田中コーチ",
            fatigueLevel: 3,
            expenses: 6500,
            numberOfRuns: 14,
            createdAt: SEED_CREATED_AT,
            updatedAt: SEED_CREATED_AT,
        },
    ];
}

/** ストア本体。各 `.web.ts` リポジトリはここを直接読み書きする */
export const webMockStore = {
    videos: seedVideos(),
    tags: seedTags(),
    videoTags: seedVideoTags(),
    techniqueOptions: seedTechniqueOptions(),
    favoriteResorts: ["白馬八方尾根スキー場"],
    diaryEntries: seedDiaryEntries(),
    preferences: new Map<string, string>(),
};

type AutoIncrementTable = "tags" | "techniqueOptions" | "diaryEntries";

const lastIds: Record<AutoIncrementTable, number> = {
    tags: Math.max(...webMockStore.tags.map((row) => row.id)),
    techniqueOptions: Math.max(...webMockStore.techniqueOptions.map((row) => row.id)),
    diaryEntries: Math.max(...webMockStore.diaryEntries.map((row) => row.id)),
};

/** 自動採番。ネイティブの AUTOINCREMENT と同じく、削除済みの番号は再利用しない */
export function nextId(table: AutoIncrementTable): number {
    lastIds[table] += 1;
    return lastIds[table];
}

export function nowSeconds(): number {
    return Math.floor(Date.now() / 1000);
}
