import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";

import { Colors } from "../constants/colors";
import { Type } from "../constants/theme";
import { getAllTechniqueOptions } from "../database/repositories/techniqueOptionRepository";
import { useTranslation } from "../i18n/useTranslation";
import type { TechniqueOptionSelect } from "../database/schema";
import { Chip } from "./ui/Chip";

interface TechniqueSelectorProps {
    selected: string[];
    onChange: (techniques: string[]) => void;
}

/**
 * 滑走種別プリセット選択コンポーネント
 * 完全制御コンポーネント。選択肢は technique_options テーブルから取得する
 */
export function TechniqueSelector({ selected, onChange }: TechniqueSelectorProps) {
    const { t } = useTranslation();
    const [options, setOptions] = useState<TechniqueOptionSelect[]>([]);

    useFocusEffect(
        useCallback(() => {
            getAllTechniqueOptions().then(setOptions);
        }, [])
    );

    function toggle(name: string) {
        if (selected.includes(name)) {
            onChange(selected.filter((t) => t !== name));
        } else {
            onChange([...selected, name]);
        }
    }

    // 設定で消した種別が付いたままの動画がある。選択肢に無くても選択中として出し、
    // 押せば外せるようにする（出さないと、カードや統計には残るのに外す手段が無い）
    const optionNames = new Set(options.map((opt) => opt.name));
    const removedButSelected = selected.filter((name) => !optionNames.has(name));

    if (options.length === 0 && removedButSelected.length === 0) {
        return (
            <Text style={styles.empty}>{t("components.techniqueSelector.manageHint")}</Text>
        );
    }

    return (
        <View style={styles.container}>
            {options.map((opt) => (
                <Chip
                    key={opt.id}
                    label={opt.name}
                    isSelected={selected.includes(opt.name)}
                    onPress={() => toggle(opt.name)}
                />
            ))}
            {removedButSelected.map((name) => (
                <Chip
                    key={`removed:${name}`}
                    label={name}
                    isSelected
                    onPress={() => toggle(name)}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    empty: {
        ...Type.footnote,
        color: Colors.inkTertiary,
    },
});
