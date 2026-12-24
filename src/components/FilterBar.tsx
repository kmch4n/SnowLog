import { useCallback, useEffect, useRef, useState } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useFocusEffect } from "expo-router";

import { Colors } from "../constants/colors";
import { IconNames } from "../constants/icons";
import { MIN_TOUCH, Radius, SCREEN_MARGIN } from "../constants/theme";
import { getAllTags } from "../database/repositories/tagRepository";
import { useTranslation } from "../i18n/useTranslation";
import { endOfMonth, formatDateShort, getCurrentSeason, startOfMonth } from "../utils/dateUtils";
import type { FilterOptions, Tag } from "../types";
import { SkiResortSearch } from "./SkiResortSearch";
import { Chip } from "./ui/Chip";
import { Icon } from "./ui/Icon";
import { PressableScale } from "./ui/PressableScale";

interface FilterBarProps {
    filter: FilterOptions;
    onChange: (filter: FilterOptions) => void;
}

const DATE_PRESETS = [
    { key: "thisMonth" },
    { key: "lastMonth" },
    { key: "thisSeason" },
] as const;

type PresetKey = (typeof DATE_PRESETS)[number]["key"];

/** Compute dateFrom/dateTo (unix seconds) for a given preset */
function computeDateRange(key: PresetKey): { dateFrom: number; dateTo: number } {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1; // 1-based

    switch (key) {
        case "thisMonth":
            return { dateFrom: startOfMonth(year, month), dateTo: endOfMonth(year, month) };
        case "lastMonth": {
            const prevMonth = month === 1 ? 12 : month - 1;
            const prevYear = month === 1 ? year - 1 : year;
            return { dateFrom: startOfMonth(prevYear, prevMonth), dateTo: endOfMonth(prevYear, prevMonth) };
        }
        case "thisSeason": {
            // 統計と同じシーズン（10月〜翌年9月。dateUtils の SEASON_START_MONTH）
            const season = getCurrentSeason(now);
            return { dateFrom: season.dateFrom, dateTo: season.dateTo };
        }
    }
}

/**
 * 絞り込みの期間がどのプリセットに当たるか。プリセットの強調は状態として持たずに期間から求める。
 * 統計の月や日をタップして来たときは、どのプリセットにも当たらない（以前は直前に選んでいた
 * プリセットが強調されたまま、別の月で絞り込まれていた）
 */
function presetForRange(dateFrom: number | undefined, dateTo: number | undefined): PresetKey | null {
    if (dateFrom === undefined || dateTo === undefined) return null;
    for (const preset of DATE_PRESETS) {
        const range = computeDateRange(preset.key);
        if (range.dateFrom === dateFrom && range.dateTo === dateTo) return preset.key;
    }
    return null;
}

function formatCustomRange(
    dateFrom: number | undefined,
    dateTo: number | undefined,
    locale: "ja" | "en"
): string {
    const from = dateFrom !== undefined ? formatDateShort(dateFrom, locale) : "";
    const to = dateTo !== undefined ? formatDateShort(dateTo, locale) : "";
    if (from === to) return from;
    return `${from}〜${to}`;
}

const DEBOUNCE_MS = 400;

/**
 * 動画一覧の絞り込みバー
 * テキスト検索・スキー場名・タグ・期間でのフィルタリングをサポート
 */
export function FilterBar({ filter, onChange }: FilterBarProps) {
    const { t, locale } = useTranslation();
    const [allTags, setAllTags] = useState<Tag[]>([]);
    const [searchDraft, setSearchDraft] = useState(filter.searchText ?? "");
    const activePreset = presetForRange(filter.dateFrom, filter.dateTo);
    const hasDateFilter = filter.dateFrom !== undefined || filter.dateTo !== undefined;
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // The newest filter, whether it came from the parent or was just emitted from
    // here. Every change merges against this rather than the `filter` captured by
    // a closure: the debounced search fires 400 ms later, and merging against the
    // filter from when it was armed would undo a tag or date change made since.
    const latestFilterRef = useRef(filter);

    useEffect(() => {
        latestFilterRef.current = filter;
    }, [filter]);

    function updateFilter(changes: Partial<FilterOptions>) {
        const next = { ...latestFilterRef.current, ...changes };
        latestFilterRef.current = next;
        onChange(next);
    }

    // Clear any pending debounce on unmount so the callback cannot fire
    // against a stale parent (navigation away mid-typing).
    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, []);

    useFocusEffect(
        useCallback(() => {
            getAllTags().then((tags) => {
                setAllTags(tags);
                // 設定で消したタグが絞り込みに残ると、チップは消えるのに結果が 0 件のままになる
                const selected = latestFilterRef.current.tagIds;
                if (!selected || selected.length === 0) return;
                const existing = new Set(tags.map((tag) => tag.id));
                const kept = selected.filter((id) => existing.has(id));
                if (kept.length !== selected.length) {
                    const next = {
                        ...latestFilterRef.current,
                        tagIds: kept.length > 0 ? kept : undefined,
                    };
                    latestFilterRef.current = next;
                    onChange(next);
                }
            });
        }, [onChange])
    );

    // Sync internal search state when parent clears filters
    useEffect(() => {
        setSearchDraft(filter.searchText ?? "");
    }, [filter.searchText]);

    function handleSearchChange(text: string) {
        setSearchDraft(text);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            updateFilter({ searchText: text.length > 0 ? text : undefined });
        }, DEBOUNCE_MS);
    }

    function clearSearch() {
        setSearchDraft("");
        if (debounceRef.current) clearTimeout(debounceRef.current);
        updateFilter({ searchText: undefined });
    }

    function toggleTag(tagId: number) {
        const current = latestFilterRef.current.tagIds ?? [];
        const updated = current.includes(tagId)
            ? current.filter((id) => id !== tagId)
            : [...current, tagId];
        updateFilter({ tagIds: updated.length > 0 ? updated : undefined });
    }

    function handlePresetPress(key: PresetKey) {
        if (activePreset === key) {
            updateFilter({ dateFrom: undefined, dateTo: undefined });
        } else {
            const range = computeDateRange(key);
            updateFilter({ dateFrom: range.dateFrom, dateTo: range.dateTo });
        }
    }

    function clearDateRange() {
        updateFilter({ dateFrom: undefined, dateTo: undefined });
    }

    function clearAll() {
        setSearchDraft("");
        if (debounceRef.current) clearTimeout(debounceRef.current);
        latestFilterRef.current = {};
        onChange({});
    }

    const hasActiveFilter =
        (filter.skiResortName && filter.skiResortName.length > 0) ||
        (filter.tagIds && filter.tagIds.length > 0) ||
        (filter.searchText && filter.searchText.length > 0) ||
        hasDateFilter;

    // プリセットに当たらない期間（統計の月・日から来たとき）も、見えるチップにして外せるようにする
    const customRangeLabel =
        hasDateFilter && activePreset === null
            ? formatCustomRange(filter.dateFrom, filter.dateTo, locale)
            : null;

    return (
        <View style={styles.container}>
            {/* Text search input */}
            <View style={styles.searchField}>
                <Icon
                    name={IconNames.search}
                    size={17}
                    weight="medium"
                    color={Colors.inkTertiary}
                    fallback=""
                />
                <TextInput
                    testID="search-input"
                    style={styles.searchInput}
                    value={searchDraft}
                    onChangeText={handleSearchChange}
                    placeholder={t("search.searchPlaceholder")}
                    placeholderTextColor={Colors.inkTertiary}
                    returnKeyType="search"
                    autoCorrect={false}
                />
                {searchDraft.length > 0 && (
                    <TouchableOpacity
                        style={styles.searchClear}
                        onPress={clearSearch}
                        accessibilityRole="button"
                        accessibilityLabel={t("a11y.clearSearchText")}
                    >
                        <Icon
                            name={IconNames.clearCircle}
                            size={18}
                            color={Colors.inkTertiary}
                            fallback="×"
                        />
                    </TouchableOpacity>
                )}
            </View>

            {/* Ski resort filter */}
            <View style={styles.resortField}>
                <SkiResortSearch
                    value={filter.skiResortName ?? null}
                    onSelect={(name) => updateFilter({ skiResortName: name ?? undefined })}
                />
            </View>

            {/* Period and tags, in one row that runs to the screen edges */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.chipScroll}
                contentContainerStyle={styles.chipScrollContent}
            >
                {hasActiveFilter && (
                    <PressableScale
                        style={styles.clearAll}
                        onPress={clearAll}
                        hitSlop={{ top: 4, bottom: 4 }}
                        accessibilityRole="button"
                    >
                        <Text style={styles.clearAllText}>{t("search.clearAll")}</Text>
                    </PressableScale>
                )}
                {customRangeLabel !== null && (
                    <Chip
                        label={`${customRangeLabel}  ×`}
                        isSelected
                        onPress={clearDateRange}
                        accessibilityLabel={t("search.clearDateRange", { range: customRangeLabel })}
                    />
                )}
                {DATE_PRESETS.map((preset) => (
                    <Chip
                        key={preset.key}
                        label={t(`search.datePresets.${preset.key}`)}
                        isSelected={activePreset === preset.key}
                        onPress={() => handlePresetPress(preset.key)}
                    />
                ))}
                {allTags.map((tag) => (
                    <Chip
                        key={tag.id}
                        label={tag.name}
                        isSelected={filter.tagIds?.includes(tag.id) ?? false}
                        onPress={() => toggleTag(tag.id)}
                    />
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingTop: 8,
    },
    searchField: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 48,
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 10,
        paddingLeft: 14,
        borderRadius: Radius.control,
        backgroundColor: Colors.fill,
    },
    searchInput: {
        flex: 1,
        minHeight: 48,
        paddingVertical: 10,
        fontSize: 16,
        color: Colors.ink,
    },
    searchClear: {
        width: MIN_TOUCH,
        height: MIN_TOUCH,
        alignItems: "center",
        justifyContent: "center",
    },
    resortField: {
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 12,
    },
    chipScroll: {
        flexGrow: 0,
    },
    chipScrollContent: {
        gap: 8,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 4,
    },
    clearAll: {
        minHeight: 36,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderRadius: Radius.capsule,
        backgroundColor: Colors.dangerSoft,
    },
    clearAllText: {
        fontSize: 14,
        fontWeight: "600",
        color: Colors.danger,
    },
});
