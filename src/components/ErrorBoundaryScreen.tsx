import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticError } from "@/services/hapticsService";

interface ErrorBoundaryScreenProps {
    error: Error;
    retry: () => void;
}

/**
 * Full-screen fallback rendered by the Expo Router ErrorBoundary export when
 * a route subtree throws during render. Surfaces a retry path so the app can
 * recover without a force quit.
 */
export function ErrorBoundaryScreen({ error, retry }: ErrorBoundaryScreenProps) {
    const { t } = useTranslation();

    useEffect(() => {
        hapticError();
        console.error("[ErrorBoundary]", error);
    }, [error]);

    return (
        <View style={styles.container}>
            <Icon
                name={IconNames.warning}
                size={48}
                color={Colors.danger}
                weight="semibold"
                fallback="!"
            />
            <Text style={styles.title}>{t("errors.boundary.title")}</Text>
            <Text style={styles.body}>{t("errors.boundary.body")}</Text>
            {__DEV__ ? (
                <Text style={styles.detail} numberOfLines={4}>
                    {error.message}
                </Text>
            ) : null}
            <Button
                label={t("errors.boundary.retry")}
                onPress={retry}
                style={styles.button}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: Colors.canvas,
        paddingHorizontal: 32,
        gap: 16,
    },
    title: {
        fontSize: 22,
        fontWeight: "700",
        color: Colors.ink,
        marginTop: 8,
    },
    body: {
        fontSize: 15,
        color: Colors.inkSecondary,
        textAlign: "center",
        lineHeight: 22,
    },
    detail: {
        fontSize: 12,
        color: Colors.inkTertiary,
        textAlign: "center",
        marginTop: 4,
    },
    button: {
        marginTop: 16,
    },
});
