import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import {
    addFavoriteResort,
    getFavoriteResorts,
    removeFavoriteResort,
} from "@/database/repositories/favoriteResortRepository";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius, SCREEN_MARGIN } from "@/constants/theme";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { GroupDivider } from "@/components/ui/Group";
import { Icon } from "@/components/ui/Icon";
import { SkiResortSearch } from "@/components/SkiResortSearch";
import { useTranslation } from "@/i18n/useTranslation";

/**
 * お気に入りスキー場管理画面
 * 登録・削除を行う
 */
export default function FavoriteResortsScreen() {
    const { t } = useTranslation();
    const [favorites, setFavorites] = useState<string[]>([]);
    const [selectedResort, setSelectedResort] = useState<string | null>(null);

    const loadFavorites = useCallback(async () => {
        const data = await getFavoriteResorts();
        setFavorites(data);
    }, []);

    useEffect(() => {
        loadFavorites();
    }, [loadFavorites]);

    const handleAdd = useCallback(async () => {
        if (!selectedResort) return;

        if (favorites.includes(selectedResort)) {
            Alert.alert(
                t("settings.common.addFailed"),
                t("settings.favoriteResorts.duplicateName")
            );
            return;
        }

        await addFavoriteResort(selectedResort);
        setSelectedResort(null);
        await loadFavorites();
    }, [selectedResort, favorites, loadFavorites, t]);

    const handleDelete = useCallback(
        (name: string) => {
            Alert.alert(
                t("settings.common.deleteConfirm"),
                t("settings.favoriteResorts.deleteConfirm.body", { name }),
                [
                    { text: t("common.cancel"), style: "cancel" },
                    {
                        text: t("common.delete"),
                        style: "destructive",
                        onPress: async () => {
                            await removeFavoriteResort(name);
                            await loadFavorites();
                        },
                    },
                ]
            );
        },
        [loadFavorites, t]
    );

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <FlatList
                data={favorites}
                keyExtractor={(item) => item}
                contentInsetAdjustmentBehavior="automatic"
                // 追加フォームは上部。サジェストが下方向に展開できる
                ListHeaderComponent={
                    <View style={styles.addForm}>
                        <SkiResortSearch
                            value={selectedResort}
                            onSelect={setSelectedResort}
                            showFavoriteChips={false}
                        />
                        <Button
                            label={t("common.add")}
                            onPress={handleAdd}
                            disabled={!selectedResort}
                        />
                    </View>
                }
                ListEmptyComponent={
                    <EmptyState
                        icon={IconNames.starOutline}
                        title={t("settings.favoriteResorts.empty")} body={t("settings.favoriteResorts.emptyHint")}
                    />
                }
                renderItem={({ item, index }) => (
                    <View
                        style={[
                            styles.row,
                            index === 0 && styles.rowFirst,
                            index === favorites.length - 1 && styles.rowLast,
                        ]}
                    >
                        <Icon
                            name={IconNames.starFill}
                            size={16}
                            color={Colors.gold}
                            fallback="★"
                        />
                        <Text style={styles.rowText}>{item}</Text>
                        <TouchableOpacity
                            style={styles.deleteButton}
                            onPress={() => handleDelete(item)}
                            accessibilityRole="button"
                            accessibilityLabel={t("a11y.deleteNamed", { name: item })}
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
                keyboardShouldPersistTaps="handled"
            />
        </KeyboardAvoidingView>
    );
}

const RowDivider = () => (
    <View style={styles.divider}>
        <GroupDivider inset={SCREEN_MARGIN + 28} />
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
    addForm: {
        gap: 12,
        marginBottom: 24,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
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
