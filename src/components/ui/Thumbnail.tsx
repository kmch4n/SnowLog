import { Image } from "expo-image";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { useTranslation } from "@/i18n/useTranslation";
import { THUMBNAIL_MISSING_SENTINEL, resolveThumbnailUri } from "@/services/thumbnailService";
import { Icon } from "./Icon";

interface ThumbnailProps {
    /** Stored thumbnail path, or the missing sentinel */
    uri: string;
    /** Identifies the row, so a recycled view never flashes another video's image */
    recyclingKey?: string;
    iconSize?: number;
    style?: StyleProp<ViewStyle>;
    /** Drawn over the image */
    children?: React.ReactNode;
}

/** A video's poster image, or a symbol when it could not be generated. */
export function Thumbnail({ uri, recyclingKey, iconSize = 28, style, children }: ThumbnailProps) {
    const { t } = useTranslation();
    return (
        <View style={[styles.frame, style]}>
            {uri === THUMBNAIL_MISSING_SENTINEL ? (
                <Icon
                    name={IconNames.photo}
                    size={iconSize}
                    color={Colors.inkTertiary}
                    fallback="–"
                    accessibilityLabel={t("a11y.iconPhotoMissing")}
                />
            ) : (
                <Image
                    source={{ uri: resolveThumbnailUri(uri) }}
                    recyclingKey={recyclingKey}
                    contentFit="cover"
                    transition={120}
                    accessible={false}
                    style={StyleSheet.absoluteFill}
                />
            )}
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    frame: {
        backgroundColor: Colors.fillStrong,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
    },
});
