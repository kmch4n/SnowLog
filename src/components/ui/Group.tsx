import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { Colors } from "@/constants/colors";
import { Radius, SCREEN_MARGIN, Type } from "@/constants/theme";

interface GroupProps {
    title?: string;
    /** Sits at the trailing end of the title row */
    accessory?: React.ReactNode;
    footer?: string;
    /** Rows manage their own insets */
    flush?: boolean;
    style?: StyleProp<ViewStyle>;
    children: React.ReactNode;
}

/** Inset rounded group with its title outside, as in iOS Settings. */
export function Group({ title, accessory, footer, flush = false, style, children }: GroupProps) {
    return (
        <View style={[styles.wrapper, style]}>
            {(title || accessory) && (
                <View style={styles.titleRow}>
                    {title ? (
                        <Text style={styles.title} accessibilityRole="header">
                            {title}
                        </Text>
                    ) : null}
                    {accessory}
                </View>
            )}
            <View style={[styles.body, !flush && styles.padded]}>{children}</View>
            {footer ? <Text style={styles.footer}>{footer}</Text> : null}
        </View>
    );
}

/** Hairline between rows of a flush group. */
export function GroupDivider({ inset = SCREEN_MARGIN }: { inset?: number }) {
    return <View style={[styles.divider, { marginLeft: inset }]} />;
}

const styles = StyleSheet.create({
    wrapper: {
        marginHorizontal: SCREEN_MARGIN,
        marginBottom: 24,
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 4,
        marginBottom: 8,
        minHeight: 24,
    },
    title: {
        ...Type.headline,
        color: Colors.ink,
        flexShrink: 1,
    },
    body: {
        backgroundColor: Colors.surface,
        borderRadius: Radius.card,
        overflow: "hidden",
    },
    padded: {
        padding: SCREEN_MARGIN,
    },
    footer: {
        ...Type.footnote,
        lineHeight: 18,
        color: Colors.inkTertiary,
        paddingHorizontal: 4,
        marginTop: 8,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: Colors.hairline,
    },
});
