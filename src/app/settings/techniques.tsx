import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    type ViewStyle,
} from "react-native";
import DraggableFlatList, { type RenderItemParams } from "react-native-draggable-flatlist";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
    deleteTechniqueOption,
    getAllTechniqueOptions,
    insertTechniqueOption,
    reorderTechniqueOptions,
} from "@/database/repositories/techniqueOptionRepository";
import { AddRow } from "@/components/ui/AddRow";
import { EmptyState } from "@/components/ui/EmptyState";
import { GroupDivider } from "@/components/ui/Group";
import { Icon } from "@/components/ui/Icon";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { Radius, SCREEN_MARGIN } from "@/constants/theme";
import { useKeyboardBottomInset } from "@/hooks/useKeyboardBottomInset";
import type { TechniqueOptionSelect } from "@/database/schema";
import { useTranslation } from "@/i18n/useTranslation";

// Web 専用の調整。ネイティブでは空なので挙動は変わらない。
// - RNGH はリストの ScrollView を NativeViewGestureHandler で包む。Web 版のこのハンドラは
//   scrollEnabled を見ずに 10px 動いた時点で activate し、DraggableFlatList の Pan を失敗させる。
//   すると持ち上げた行がポインタに追従しない。Web のスクロールはブラウザが担うので、止めても失うものはない。
// - タッチでは touchstart 時点の touch-action でブラウザがスクロールを奪い pointercancel を出す。
//   ハンドルだけ touch-action: none にして、ハンドルから始まったタッチをドラッグに回す。
const WEB_LIST_GESTURE_PROPS = Platform.OS === "web" ? { enabled: false } : {};
const WEB_DRAG_HANDLE_STYLE =
    Platform.OS === "web" ? ({ touchAction: "none" } as ViewStyle) : null;

/**
 * 滑走種別管理画面
 * 種別の追加・削除・ドラッグ並べ替えを行う
 */
export default function TechniquesSettingsScreen() {
    const { t } = useTranslation();
    const keyboard = useKeyboardBottomInset();
    const insets = useSafeAreaInsets();
    const [options, setOptions] = useState<TechniqueOptionSelect[]>([]);
    const [input, setInput] = useState("");

    const loadOptions = useCallback(async () => {
        const data = await getAllTechniqueOptions();
        setOptions(data);
    }, []);

    useEffect(() => {
        loadOptions();
    }, [loadOptions]);

    const handleAdd = useCallback(async () => {
        const name = input.trim();
        if (!name) return;

        if (options.some((o) => o.name === name)) {
            Alert.alert(
                t("settings.common.addFailed"),
                t("settings.techniques.duplicateName")
            );
            return;
        }

        await insertTechniqueOption(name);
        setInput("");
        await loadOptions();
    }, [input, options, loadOptions, t]);

    const handleDragEnd = useCallback(
        async ({ data }: { data: TechniqueOptionSelect[] }) => {
            setOptions(data);
            await reorderTechniqueOptions(data.map((o) => o.id));
        },
        []
    );

    const handleDelete = useCallback(
        (option: TechniqueOptionSelect) => {
            Alert.alert(
                t("settings.common.deleteConfirm"),
                t("settings.techniques.deleteConfirmWithImpact", { name: option.name }),
                [
                    { text: t("common.cancel"), style: "cancel" },
                    {
                        text: t("common.delete"),
                        style: "destructive",
                        onPress: async () => {
                            await deleteTechniqueOption(option.id);
                            await loadOptions();
                        },
                    },
                ]
            );
        },
        [loadOptions, t]
    );

    const renderItem = useCallback(
        ({ item, drag, isActive, getIndex }: RenderItemParams<TechniqueOptionSelect>) => {
            const index = getIndex();
            return (
                <View
                    style={[
                        styles.row,
                        index === 0 && styles.rowFirst,
                        index === options.length - 1 && styles.rowLast,
                        isActive && styles.rowActive,
                    ]}
                >
                    <TouchableOpacity
                        onLongPress={drag}
                        delayLongPress={100}
                        accessibilityLabel={t("a11y.reorderNamed", { name: item.name })}
                        style={[styles.dragHandle, WEB_DRAG_HANDLE_STYLE]}
                    >
                        <Icon
                            name={IconNames.dragHandle}
                            size={17}
                            color={Colors.inkTertiary}
                            fallback="≡"
                        />
                    </TouchableOpacity>
                    <Text style={styles.rowText}>{item.name}</Text>
                    <TouchableOpacity
                        testID={`technique-delete-${item.name}`}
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
            );
        },
        [handleDelete, options.length, t]
    );

    return (
        <View
            ref={keyboard.ref}
            style={[styles.container, { paddingBottom: keyboard.inset }]}
        >
            <DraggableFlatList
                data={options}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                onDragEnd={handleDragEnd}
                // The list's own wrapper does not shrink by default; without this
                // the keyboard padding pushes the add row off screen instead (#99).
                containerStyle={styles.listContainer}
                {...WEB_LIST_GESTURE_PROPS}
                contentInsetAdjustmentBehavior="automatic"
                ListEmptyComponent={
                    <EmptyState
                        icon={IconNames.skiing}
                        title={t("settings.techniques.empty")} body={t("settings.techniques.emptyHint")}
                    />
                }
                ItemSeparatorComponent={RowDivider}
                contentContainerStyle={styles.list}
            />

            <AddRow
                value={input}
                onChangeText={setInput}
                onAdd={handleAdd}
                placeholder={t("settings.techniques.addPlaceholder")}
                inputTestID="technique-add-input"
                buttonTestID="technique-add-button"
                bottomInset={keyboard.inset > 0 ? 0 : insets.bottom}
            />
        </View>
    );
}

const RowDivider = () => (
    <View style={styles.divider}>
        <GroupDivider inset={56} />
    </View>
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    listContainer: {
        flex: 1,
    },
    list: {
        padding: SCREEN_MARGIN,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 56,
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
    rowActive: {
        borderRadius: Radius.control,
        backgroundColor: Colors.fillStrong,
    },
    dragHandle: {
        width: 56,
        height: 56,
        alignItems: "center",
        justifyContent: "center",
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
