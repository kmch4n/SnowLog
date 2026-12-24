import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
    deleteCustomTag,
    getAllTags,
    getOrCreateTag,
} from "@/database/repositories/tagRepository";
import { AddRow } from "@/components/ui/AddRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { GroupDivider } from "@/components/ui/Group";
import { Icon } from "@/components/ui/Icon";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius, SCREEN_MARGIN } from "@/constants/theme";
import { useKeyboardBottomInset } from "@/hooks/useKeyboardBottomInset";
import { useTranslation } from "@/i18n/useTranslation";
import type { Tag } from "@/types";

/**
 * カスタムタグ管理画面
 * タグの追加・削除を行う
 */
export default function TagsSettingsScreen() {
    const { t } = useTranslation();
    const keyboard = useKeyboardBottomInset();
    const insets = useSafeAreaInsets();
    const [customTags, setCustomTags] = useState<Tag[]>([]);
    const [input, setInput] = useState("");

    const loadTags = useCallback(async () => {
        const all = await getAllTags();
        setCustomTags(all.filter((t) => t.type === "custom"));
    }, []);

    useEffect(() => {
        loadTags();
    }, [loadTags]);

    const handleAdd = useCallback(async () => {
        const name = input.trim();
        if (!name) return;

        if (customTags.some((t) => t.name === name)) {
            Alert.alert(
                t("settings.common.addFailed"),
                t("settings.tags.duplicateName")
            );
            return;
        }

        await getOrCreateTag(name, "custom");
        setInput("");
        await loadTags();
    }, [input, customTags, loadTags, t]);

    const handleDelete = useCallback(
        (tag: Tag) => {
            Alert.alert(
                t("settings.tags.deleteConfirm.title"),
                t("settings.tags.deleteConfirmDetailed", { name: tag.name }),
                [
                    { text: t("common.cancel"), style: "cancel" },
                    {
                        text: t("common.delete"),
                        style: "destructive",
                        onPress: async () => {
                            await deleteCustomTag(tag.id);
                            await loadTags();
                        },
                    },
                ]
            );
        },
        [loadTags, t]
    );

    return (
        <View
            ref={keyboard.ref}
            style={[styles.container, { paddingBottom: keyboard.inset }]}
        >
            <FlatList
                data={customTags}
                keyExtractor={(item) => String(item.id)}
                contentInsetAdjustmentBehavior="automatic"
                ListEmptyComponent={
                    <EmptyState icon={IconNames.tag} title={t("settings.tags.empty")} body={t("settings.tags.emptyHint")} />
                }
                renderItem={({ item, index }) => (
                    <View
                        style={[
                            styles.row,
                            index === 0 && styles.rowFirst,
                            index === customTags.length - 1 && styles.rowLast,
                        ]}
                    >
                        <Text style={styles.rowText}>{item.name}</Text>
                        <TouchableOpacity
                            testID={`tag-delete-${item.name}`}
                            style={styles.deleteButton}
                            onPress={() => handleDelete(item)}
                            accessibilityRole="button"
                            accessibilityLabel={t("a11y.deleteNamed", { name: item.name })}
                        >
                            <Icon
                                name={IconNames.trash}
                                size={18}
                                color={Colors.danger}
                                fallback="×"
                            />
                        </TouchableOpacity>
                    </View>
                )}
                ItemSeparatorComponent={RowDivider}
                contentContainerStyle={styles.list}
            />

            <AddRow
                value={input}
                onChangeText={setInput}
                onAdd={handleAdd}
                placeholder={t("settings.tags.addPlaceholder")}
                inputTestID="tag-add-input"
                buttonTestID="tag-add-button"
                bottomInset={keyboard.inset > 0 ? 0 : insets.bottom}
            />
        </View>
    );
}

const RowDivider = () => (
    <View style={styles.divider}>
        <GroupDivider />
    </View>
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    list: {
        flexGrow: 1,
        padding: SCREEN_MARGIN,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 56,
        paddingLeft: SCREEN_MARGIN,
        backgroundColor: Colors.surface,
    },
    rowFirst: {
        borderTopLeftRadius: Radius.card,
        borderTopRightRadius: Radius.card,
    },
    rowLast: {
        borderBottomLeftRadius: Radius.card,
        borderBottomRightRadius: Radius.card,
    },
    rowText: {
        flex: 1,
        fontSize: 17,
        paddingVertical: 10,
        color: Colors.ink,
    },
    deleteButton: {
        width: 56,
        height: 56,
        alignItems: "center",
        justifyContent: "center",
    },
    divider: {
        backgroundColor: Colors.surface,
    },
});
