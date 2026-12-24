import { StyleSheet, Text, View } from "react-native";

import { GroupDivider } from "@/components/ui/Group";
import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import { NUMERAL_FONT, Radius, SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";

export interface RankedItem {
    label: string;
    value: number;
    /** Unit set small after the figure, such as "日" */
    unit: string;
    /** The value in words for VoiceOver, such as "滑走3日" */
    valueText: string;
    detail?: string;
}

interface RankedBarsProps {
    items: RankedItem[];
    maxItems: number;
    onItemPress?: (item: RankedItem) => void;
}

/** Ranked rows with the label on its own line, so long resort names stay whole. */
export function RankedBars({ items, maxItems, onItemPress }: RankedBarsProps) {
    const { t } = useTranslation();
    const shown = items.slice(0, maxItems);
    const max = Math.max(...shown.map((item) => item.value), 1);

    if (shown.length === 0) {
        return <Text style={styles.empty}>{t("dashboard.empty")}</Text>;
    }

    return shown.map((item, index) => {
        const accessibilityLabel = [item.label, item.valueText, item.detail]
            .filter(Boolean)
            .join(t("a11y.listSeparator"));
        const content = (
            <>
                <View style={styles.line}>
                    <Text style={styles.label}>{item.label}</Text>
                    {item.detail && <Text style={styles.detail}>{item.detail}</Text>}
                    <Text style={styles.value} maxFontSizeMultiplier={1.5}>
                        {item.value}
                        <Text style={styles.unit}> {item.unit}</Text>
                    </Text>
                </View>
                <View style={styles.track}>
                    <View style={[styles.fill, { width: `${(item.value / max) * 100}%` }]} />
                </View>
            </>
        );
        return (
            <View key={item.label}>
                {index > 0 && <GroupDivider />}
                {onItemPress ? (
                    <PressableScale
                        style={styles.row}
                        onPress={() => onItemPress(item)}
                        accessibilityRole="button"
                        accessibilityLabel={accessibilityLabel}
                    >
                        {content}
                    </PressableScale>
                ) : (
                    <View style={styles.row} accessible accessibilityLabel={accessibilityLabel}>
                        {content}
                    </View>
                )}
            </View>
        );
    });
}

const styles = StyleSheet.create({
    row: {
        minHeight: 56,
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 12,
    },
    line: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 12,
    },
    label: {
        flex: 1,
        fontSize: 16,
        color: Colors.ink,
    },
    detail: {
        fontSize: 13,
        color: Colors.inkSecondary,
    },
    value: {
        minWidth: 44,
        textAlign: "right",
        fontFamily: NUMERAL_FONT,
        fontSize: 22,
        color: Colors.ink,
    },
    unit: {
        // The numeral face has no letters
        fontFamily: "System",
        fontSize: 13,
        fontWeight: "500",
        color: Colors.inkSecondary,
    },
    track: {
        height: 6,
        borderRadius: Radius.capsule,
        backgroundColor: Colors.fill,
        overflow: "hidden",
    },
    fill: {
        height: "100%",
        borderRadius: Radius.capsule,
        backgroundColor: Colors.ridgeNear,
    },
    empty: {
        padding: SCREEN_MARGIN,
        fontSize: 15,
        color: Colors.inkSecondary,
    },
});
