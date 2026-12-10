/**
 * 日時フォーマットユーティリティ
 */

import type { Season } from "../types/dashboard";
import type { SupportedLocale } from "../i18n/types";

/** BCP 47 tag for Intl and native pickers */
export function toIntlLocale(locale: SupportedLocale = "ja"): string {
    return locale === "ja" ? "ja-JP" : "en-US";
}

/**
 * EXIF DateTimeOriginal 文字列をミリ秒タイムスタンプに変換する
 * EXIF 2.32 仕様の "YYYY:MM:DD HH:MM:SS" を ISO 8601 に変換してパースする。
 * パース失敗時は null を返す。
 */
export function parseExifDateTime(exifStr: string): number | null {
    // "2026:03:31 13:42:10" → "2026-03-31T13:42:10"
    const m = exifStr.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
    if (!m) return null;
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}`;
    const ts = new Date(iso).getTime();
    return Number.isFinite(ts) ? ts : null;
}

/**
 * Unix timestamp（秒）を日本語形式の日付文字列に変換する
 * 例: 1735689600 → "2025年1月1日"
 */
export function formatDate(
    unixTimestamp: number,
    locale: SupportedLocale = "ja"
): string {
    const date = new Date(unixTimestamp * 1000);
    return date.toLocaleDateString(toIntlLocale(locale), {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
}

/**
 * 日付キー（"YYYY-MM-DD"、端末のローカル日付）を読み上げ用の長い日付に変換する
 * 例: "2025-01-01" → "2025年1月1日" / "January 1, 2025"。形が違えばそのまま返す。
 */
export function describeDateKey(dateKey: string, locale: SupportedLocale = "ja"): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!match) return dateKey;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString(toIntlLocale(locale), {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
}

/**
 * Unix timestamp（秒）を短い日付形式に変換する
 * 例: 1735689600 → "2025/01/01"
 */
export function formatDateShort(
    unixTimestamp: number,
    locale: SupportedLocale = "ja"
): string {
    const date = new Date(unixTimestamp * 1000);
    return date.toLocaleDateString(toIntlLocale(locale), {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
}

/**
 * Unix timestamp（秒）を日本語形式の日時文字列に変換する
 * 例: 1735689600 → "2025年1月1日 14:30"
 */
export function formatDateTime(
    unixTimestamp: number,
    locale: SupportedLocale = "ja"
): string {
    const date = new Date(unixTimestamp * 1000);
    return date.toLocaleString(toIntlLocale(locale), {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

/**
 * 小数秒を "1分12.5秒" 形式に変換する
 * 例: 72.483 → "1分12.5秒"
 */
export function formatDurationDecimal(
    seconds: number,
    locale: SupportedLocale = "ja"
): string {
    // 先に 0.1 秒単位へ丸めてから分と秒に分ける。秒だけを丸めると 59.96 秒が
    // 「60.0秒」に、119.97 秒が「1m 60.0s」になっていた
    const tenths = Math.round(seconds * 10);
    const m = Math.floor(tenths / 600);
    const s = ((tenths % 600) / 10).toFixed(1);
    if (locale === "en") {
        return m > 0 ? `${m}m ${s}s` : `${s}s`;
    }
    return m > 0 ? `${m}分${s}秒` : `${s}秒`;
}

/**
 * 秒数を "mm:ss" 形式に変換する
 * 例: 185 → "3:05"
 */
export function formatDuration(
    seconds: number,
    _locale: SupportedLocale = "ja"
): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * 動画カード向けに秒数を短い単位表記へ変換する
 * 例: 19 → "19秒", 79 → "1分19秒"
 */
export function formatDurationLabel(
    seconds: number,
    locale: SupportedLocale = "ja"
): string {
    const roundedSeconds = Math.max(0, Math.round(seconds));
    const minutes = Math.floor(roundedSeconds / 60);
    const remainingSeconds = roundedSeconds % 60;

    if (locale === "en") {
        return minutes > 0
            ? `${minutes}m ${remainingSeconds}s`
            : `${remainingSeconds}s`;
    }

    return minutes > 0
        ? `${minutes}分${remainingSeconds}秒`
        : `${remainingSeconds}秒`;
}

/**
 * Unix timestamp（秒）を "YYYY-MM-DD" 形式の文字列に変換する
 * カレンダーの日付マーカー比較に使用
 */
export function toDateKey(unixSec: number): string {
    const d = new Date(unixSec * 1000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

/**
 * 指定した年月の月初 Unix タイムスタンプ（秒）を返す
 * @param month 1-based
 */
export function startOfMonth(year: number, month: number): number {
    return Math.floor(new Date(year, month - 1, 1, 0, 0, 0, 0).getTime() / 1000);
}

/**
 * 指定した年月の月末 Unix タイムスタンプ（秒）を返す
 * @param month 1-based
 */
export function endOfMonth(year: number, month: number): number {
    // 翌月0日 = 当月末日
    return Math.floor(new Date(year, month, 0, 23, 59, 59, 999).getTime() / 1000);
}

// --- ダッシュボード用ユーティリティ ---

/**
 * シーズンが始まる月（1-based）。10 月 1 日から翌年 9 月 30 日までを 1 シーズンとする。
 *
 * 12 か月なので、どの撮影日もちょうど 1 つのシーズンに入る。以前の 11 月〜5 月では
 * 6〜10 月に撮った動画がどの統計にも出なかった（#89）。シーズンの判定はすべてここを通すこと。
 */
export const SEASON_START_MONTH = 10;

/**
 * シーズンオブジェクトを構築する（10月〜翌年9月）
 * @param startYear シーズン開始年（例: 2025 → 2025年10月〜2026年9月）
 */
export function buildSeason(startYear: number): Season {
    return {
        label: `${startYear}-${String(startYear + 1).slice(2)}`,
        startYear,
        endYear: startYear + 1,
        dateFrom: startOfMonth(startYear, SEASON_START_MONTH),
        dateTo: endOfMonth(startYear + 1, SEASON_START_MONTH - 1),
    };
}

/** 日付が属するシーズンの開始年（10月以降は今年、9月以前は前年） */
export function seasonStartYearOf(date: Date): number {
    const year = date.getFullYear();
    return date.getMonth() + 1 >= SEASON_START_MONTH ? year : year - 1;
}

/** 現在の日時に基づいて現在のシーズンを返す */
export function getCurrentSeason(now: Date = new Date()): Season {
    return buildSeason(seasonStartYearOf(now));
}

/** シーズンに含まれる 12 か月を、開始月から順に返す */
export function seasonMonths(season: Season): { year: number; month: number }[] {
    const months: { year: number; month: number }[] = [];
    for (let i = 0; i < 12; i++) {
        const month = ((SEASON_START_MONTH - 1 + i) % 12) + 1;
        months.push({ year: month >= SEASON_START_MONTH ? season.startYear : season.endYear, month });
    }
    return months;
}

/**
 * 秒数を "X時間Y分" 形式にフォーマットする（ダッシュボード表示用）
 * 例: 12240 → "3時間24分", 300 → "5分"
 */
export function formatDurationHM(
    totalSeconds: number,
    locale: SupportedLocale = "ja"
): string {
    // 動画があるのに「0分」と出さない
    if (totalSeconds > 0 && totalSeconds < 60) {
        return locale === "en" ? "< 1 min" : "1分未満";
    }
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    if (locale === "en") {
        if (h === 0) return `${m} min`;
        return `${h} hr ${m} min`;
    }
    if (h === 0) return `${m}分`;
    return `${h}時間${m}分`;
}
