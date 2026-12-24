/**
 * Web用インポート画面
 * expo-image-picker はブラウザ非対応のため、未対応メッセージを表示する
 */
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { EmptyState } from "@/components/ui/EmptyState";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { useTranslation } from "@/i18n/useTranslation";

export default function VideoImportScreen() {
    const router = useRouter();
    const { t } = useTranslation();

    return (
        <View style={styles.container}>
            <EmptyState
                icon={IconNames.videoAdd}
                title={t("import.webUnsupportedTitle")}
                body={t("import.webUnsupportedBody")}
                action={{ label: t("common.back"), onPress: () => router.back() }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
});
