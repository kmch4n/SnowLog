import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { Colors } from "../constants/colors";
import { Radius, Type } from "../constants/theme";
import { getAllTags, getOrCreateTag } from "../database/repositories/tagRepository";
import { useTranslation } from "../i18n/useTranslation";
import type { Tag } from "../types";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";

interface TagSelectorProps {
    selectedTagIds: number[];
    onChange: (tagIds: number[]) => void;
}

/**
 * タグ選択UIコンポーネント
 * - 既存の滑走者タグ
 * - 自由入力カスタムタグ
 * ※ 滑走種別は TechniqueSelector で独立管理
 */
export function TagSelector({ selectedTagIds, onChange }: TagSelectorProps) {
    const { t } = useTranslation();
    const [allTags, setAllTags] = useState<Tag[]>([]);
    const [customInput, setCustomInput] = useState("");

    useFocusEffect(
        useCallback(() => {
            loadTags();
        }, [])
    );

    async function loadTags() {
        const tags = await getAllTags();
        setAllTags(tags);
    }

    function isSelected(tagId: number): boolean {
        return selectedTagIds.includes(tagId);
    }

    function toggleTag(tag: Tag) {
        if (isSelected(tag.id)) {
            onChange(selectedTagIds.filter((id) => id !== tag.id));
        } else {
            onChange([...selectedTagIds, tag.id]);
        }
    }

    async function addCustomTag() {
        const name = customInput.trim();
        if (!name) return;

        const tag = await getOrCreateTag(name, "custom");
        setAllTags((prev) => (prev.find((t) => t.id === tag.id) ? prev : [...prev, tag]));
        if (!isSelected(tag.id)) {
            onChange([...selectedTagIds, tag.id]);
        }
        setCustomInput("");
    }

    const skierTags = allTags.filter((t) => t.type === "skier");
    const customTags = allTags.filter((t) => t.type === "custom");

    const renderChips = (tags: Tag[]) => (
        <View style={styles.chips}>
            {tags.map((tag) => (
                <Chip
                    key={tag.id}
                    label={tag.name}
                    isSelected={isSelected(tag.id)}
                    onPress={() => toggleTag(tag)}
                />
            ))}
        </View>
    );

    return (
        <View style={styles.container}>
            {/* 滑走者 */}
            {skierTags.length > 0 && (
                <View style={styles.group}>
                    <Text style={styles.sectionLabel}>{t("components.tagSelector.skierHeader")}</Text>
                    {renderChips(skierTags)}
                </View>
            )}

            {/* カスタムタグ */}
            {customTags.length > 0 && renderChips(customTags)}
            <View style={styles.inputRow}>
                <TextInput
                    style={styles.input}
                    value={customInput}
                    onChangeText={setCustomInput}
                    placeholder={t("components.tagSelector.placeholder")}
                    placeholderTextColor={Colors.inkTertiary}
                    onSubmitEditing={addCustomTag}
                    returnKeyType="done"
                />
                <Button
                    label={t("common.add")}
                    variant="soft"
                    onPress={addCustomTag}
                    disabled={!customInput.trim()}
                    style={styles.addButton}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        gap: 14,
    },
    group: {
        gap: 8,
    },
    sectionLabel: {
        ...Type.footnote,
        color: Colors.inkSecondary,
    },
    chips: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    inputRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    input: {
        flex: 1,
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 16,
        color: Colors.ink,
        borderRadius: Radius.control,
        backgroundColor: Colors.fill,
    },
    addButton: {
        minHeight: 48,
        paddingHorizontal: 18,
    },
});
