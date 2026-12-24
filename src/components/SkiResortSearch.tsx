import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { Colors } from "../constants/colors";
import { IconNames } from "../constants/icons";
import { getFavoriteResorts } from "../database/repositories/favoriteResortRepository";
import { useTranslation } from "../i18n/useTranslation";
import SKI_RESORTS from "../constants/skiResorts.json";
import type { SkiResort } from "../types";
import { Icon } from "./ui/Icon";
import type { SkiResortSuggestionGroup } from "../hooks/useSkiResortSuggestions";

interface SkiResortSearchProps {
    value: string | null;
    onSelect: (name: string | null) => void;
    suggestionGroups?: SkiResortSuggestionGroup[];
    /**
     * お気に入りのチップを出すか（既定は出す）。お気に入りの管理画面では、登録済みの
     * ものを選び直しても重複の警告になるだけなので出さない
     */
    showFavoriteChips?: boolean;
}

const MAX_RESULTS = 20;

/** 前後の空白を除いてマスターの名前と完全に一致するスキー場 */
function findMasterResort(text: string): SkiResort | null {
    const name = text.trim();
    return (SKI_RESORTS as SkiResort[]).find((resort) => resort.name === name) ?? null;
}

/**
 * スキー場名のインクリメンタル検索コンポーネント
 * src/constants/skiResorts.json のマスターデータからフィルタリングする
 *
 * 値が決まるのは、候補・チップを選んだとき、×で消したとき、入力を空にしたとき、
 * 入力した文字がマスターの名前と完全に一致した（✓ が付いた）とき。保存ボタンは入力欄の
 * フォーカスを外さないので、離れるのを待つと ✓ の付いた名前が保存されない（#106）。
 * 一致した後も入力を続けたら、打ち始める前の値に戻す。
 * 一致しない途中の文字のまま離れたら、表示を今の値に戻す。以前は入力欄の
 * 文字と保存された値が食い違ったままになり、消したつもりの絞り込みや名前が残っていた。
 */
export function SkiResortSearch({
    value,
    onSelect,
    suggestionGroups = [],
    showFavoriteChips = true,
}: SkiResortSearchProps) {
    const { t } = useTranslation();
    const [query, setQuery] = useState(value ?? "");
    const [isFocused, setIsFocused] = useState(false);
    const [favorites, setFavorites] = useState<string[]>([]);
    const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const selectedMasterResort = useMemo(() => findMasterResort(query), [query]);

    // 今の値。親から受け取ったもの、またはこの入力欄が最後に報告したもの
    const currentValueRef = useRef(value);
    // 打ち始める前の値。一致した名前からさらに入力を続けたときに戻す先
    const valueBeforeTypingRef = useRef(value);

    // 親が value を変えたとき（clearAll など）に表示を同期する。自分が報告した値が
    // 返ってきただけなら、入力中の文字に触れない
    useEffect(() => {
        if (value === currentValueRef.current) return;
        currentValueRef.current = value;
        valueBeforeTypingRef.current = value;
        setQuery(value ?? "");
    }, [value]);

    // blur タイマーが残ったまま unmount するとゾンビ setState が走るので
    // クリーンアップで必ずクリアする
    useEffect(() => {
        return () => {
            if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
        };
    }, []);

    // お気に入りスキー場をロード
    useFocusEffect(
        useCallback(() => {
            getFavoriteResorts().then(setFavorites);
        }, [])
    );

    const suggestions = useMemo<SkiResort[]>(() => {
        if (!query.trim()) return [];
        const lower = query.toLowerCase();
        return (SKI_RESORTS as SkiResort[])
            .filter(
                (r) =>
                    r.name.toLowerCase().includes(lower) ||
                    r.prefecture.includes(query)
            )
            .slice(0, MAX_RESULTS);
    }, [query]);

    // 選択操作は入力欄の blur より後に届く。blur 後の確定処理が選択を上書きしないよう、
    // どの選択でも先にタイマーを止める
    function cancelPendingBlur() {
        if (blurTimeoutRef.current) {
            clearTimeout(blurTimeoutRef.current);
            blurTimeoutRef.current = null;
        }
    }

    /** 候補・チップ・× で値を決める */
    function choose(name: string | null) {
        cancelPendingBlur();
        setQuery(name ?? "");
        currentValueRef.current = name;
        valueBeforeTypingRef.current = name;
        onSelect(name);
    }

    function handleSelect(resort: SkiResort) {
        setIsFocused(false);
        choose(resort.name);
    }

    function handleChangeText(text: string) {
        setQuery(text);
        // 候補を選んだ後もキーボードは出たままで onFocus は来ないので、入力で候補を出し直す（#112）
        setIsFocused(true);

        // 入力を空にしたら × と同じく値を消す
        if (!text.trim()) valueBeforeTypingRef.current = null;
        const next = findMasterResort(text)?.name ?? valueBeforeTypingRef.current;
        if (next !== currentValueRef.current) {
            currentValueRef.current = next;
            onSelect(next);
        }
    }

    return (
        <View style={styles.container}>
            <View style={[
                styles.inputRow,
                selectedMasterResort && styles.inputRowSelected,
            ]}>
                {selectedMasterResort && (
                    <View style={styles.selectedBadge}>
                        <Icon
                            name={IconNames.checkmark}
                            size={13}
                            color={Colors.headerText}
                            weight="bold"
                            fallback="✓"
                            accessibilityLabel={t("a11y.iconCheckmarkSelected")}
                        />
                    </View>
                )}
                <TextInput
                    testID="resort-search-input"
                    style={[
                        styles.input,
                        selectedMasterResort && styles.inputSelected,
                    ]}
                    value={query}
                    onChangeText={handleChangeText}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => {
                        blurTimeoutRef.current = setTimeout(() => {
                            setIsFocused(false);
                            blurTimeoutRef.current = null;
                            // 一致した名前は入力中に確定済み。途中の文字は今の値に戻す
                            setQuery(currentValueRef.current ?? "");
                        }, 200);
                    }}
                    placeholder={t("components.skiResortSearch.placeholder")}
                    returnKeyType="done"
                />
                {query.length > 0 && (
                    <TouchableOpacity
                        onPress={() => choose(null)}
                        style={styles.clearButton}
                        accessibilityRole="button"
                        accessibilityLabel={t("a11y.clearResort")}
                    >
                        <Icon
                            name={IconNames.xmark}
                            size={18}
                            color={selectedMasterResort ? Colors.alpineBlue : Colors.textTertiary}
                            weight="semibold"
                            fallback="×"
                            accessibilityLabel={t("a11y.iconClear")}
                        />
                    </TouchableOpacity>
                )}
            </View>

            {!query && suggestionGroups.map((group) => (
                <View key={group.key} style={styles.contextSuggestionGroup}>
                    <Text style={styles.contextSuggestionLabel}>{group.label}</Text>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.contextSuggestionContent}
                        keyboardShouldPersistTaps="always"
                    >
                        {group.names.map((name) => (
                            <TouchableOpacity
                                key={name}
                                style={styles.contextSuggestionChip}
                                onPress={() => choose(name)}
                                accessibilityRole="button"
                            >
                                <Text style={styles.contextSuggestionChipText}>{name}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            ))}

            {/* お気に入りチップ（query が空のときのみ表示） */}
            {showFavoriteChips && !query && favorites.length > 0 && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.favoriteScroll}
                    contentContainerStyle={styles.favoriteScrollContent}
                    keyboardShouldPersistTaps="always"
                >
                    {favorites.map((name) => (
                        <TouchableOpacity
                            key={name}
                            style={styles.favoriteChip}
                            onPress={() => choose(name)}
                            accessibilityRole="button"
                        >
                            <Icon
                                name={IconNames.starFill}
                                size={13}
                                color={Colors.alpineBlue}
                                weight="semibold"
                                fallback="⭐"
                                accessibilityLabel={t("a11y.iconFavorite")}
                            />
                            <Text style={styles.favoriteChipText}>{name}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}

            {/* サジェストリスト */}
            {isFocused && suggestions.length > 0 && (
                <View style={styles.suggestionWrapper}>
                    <ScrollView
                        style={styles.suggestionList}
                        keyboardShouldPersistTaps="always"
                        nestedScrollEnabled
                    >
                        {suggestions.map((item, index) => (
                            <View key={String(item.id)}>
                                {index > 0 && <View style={styles.separator} />}
                                <TouchableOpacity
                                    style={styles.suggestionItem}
                                    onPress={() => handleSelect(item)}
                                    accessibilityRole="button"
                                >
                                    <Text style={styles.suggestionName}>{item.name}</Text>
                                    <Text style={styles.suggestionPrefecture}>{item.prefecture}</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
                    </ScrollView>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: "relative",
    },
    inputRow: {
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 8,
        backgroundColor: Colors.freshSnow,
    },
    inputRowSelected: {
        borderColor: Colors.alpineBlue,
        borderWidth: 2,
        backgroundColor: Colors.alpineBlueLight,
    },
    selectedBadge: {
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: Colors.alpineBlue,
        justifyContent: "center",
        alignItems: "center",
        marginLeft: 10,
    },
    input: {
        flex: 1,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        color: Colors.textPrimary,
    },
    inputSelected: {
        paddingLeft: 8,
        color: Colors.alpineBlue,
        fontWeight: "700",
    },
    clearButton: {
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    contextSuggestionGroup: {
        marginTop: 8,
        gap: 6,
    },
    contextSuggestionLabel: {
        fontSize: 12,
        color: Colors.textSecondary,
        fontWeight: "700",
    },
    contextSuggestionContent: {
        gap: 6,
    },
    contextSuggestionChip: {
        backgroundColor: Colors.freshSnow,
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: Colors.alpineBlueLight,
    },
    contextSuggestionChipText: {
        fontSize: 13,
        color: Colors.alpineBlue,
        fontWeight: "600",
    },
    favoriteScroll: {
        marginTop: 8,
    },
    favoriteScrollContent: {
        gap: 6,
    },
    favoriteChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: Colors.alpineBlueLight,
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    favoriteChipText: {
        fontSize: 13,
        color: Colors.alpineBlue,
        fontWeight: "600",
    },
    suggestionWrapper: {
        marginTop: 6,
        backgroundColor: Colors.freshSnow,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: Colors.border,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 4,
        overflow: "hidden",
    },
    suggestionList: {
        maxHeight: 240,
    },
    suggestionItem: {
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    suggestionName: {
        fontSize: 14,
        color: Colors.textPrimary,
    },
    suggestionPrefecture: {
        fontSize: 12,
        color: Colors.textSecondary,
        marginTop: 1,
    },
    separator: {
        height: 1,
        backgroundColor: Colors.borderLight,
    },
});
