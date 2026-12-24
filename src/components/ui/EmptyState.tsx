import { StyleSheet, Text, View } from "react-native";

import { Colors } from "@/constants/colors";
import { Type } from "@/constants/theme";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";

interface EmptyStateProps {
    icon: IconName;
    title: string;
    body?: string;
    action?: { label: string; onPress: () => void; testID?: string };
}

/** What a screen shows when it has nothing yet: what is missing and how to fix it. */
export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
    return (
        <View style={styles.container}>
            <Icon name={icon} size={44} weight="light" color={Colors.inkTertiary} fallback="" />
            <Text style={styles.title}>{title}</Text>
            {body ? <Text style={styles.body}>{body}</Text> : null}
            {action && (
                <Button
                    testID={action.testID}
                    label={action.label}
                    onPress={action.onPress}
                    style={styles.button}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 32,
        paddingVertical: 48,
    },
    title: {
        ...Type.title,
        fontSize: 20,
        color: Colors.ink,
        textAlign: "center",
        marginTop: 16,
    },
    body: {
        ...Type.callout,
        fontWeight: "400",
        lineHeight: 22,
        color: Colors.inkSecondary,
        textAlign: "center",
        marginTop: 6,
    },
    button: {
        marginTop: 20,
    },
});
