import { VideoView, useVideoPlayer } from "expo-video";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { isSyntheticAssetId } from "@/services/mediaService";
import {
    Alert,
    InputAccessoryView,
    Keyboard,
    KeyboardAvoidingView,
    Linking,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import Animated from "react-native-reanimated";

import { CapturedAtEditor } from "@/components/CapturedAtEditor";
import { SkiResortSearch } from "@/components/SkiResortSearch";
import { TagSelector } from "@/components/TagSelector";
import { TechniqueSelector } from "@/components/TechniqueSelector";
import { Button } from "@/components/ui/Button";
import { Group, GroupDivider } from "@/components/ui/Group";
import { headerActionOptions } from "@/components/ui/headerActions";
import { Icon } from "@/components/ui/Icon";
import { PressableScale } from "@/components/ui/PressableScale";
import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { LAYOUT_SPRING } from "@/constants/motion";
import { MIN_TOUCH, Radius, SCREEN_MARGIN, Type } from "@/constants/theme";
import { useAutosavedText } from "@/hooks/useAutosavedText";
import { useFootageStatusBar } from "@/hooks/useFootageStatusBar";
import { usePlaybackSource } from "@/hooks/usePlaybackSource";
import { useVideoDetail } from "@/hooks/useVideoDetail";
import { useSkiResortSuggestions } from "@/hooks/useSkiResortSuggestions";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticLight } from "@/services/hapticsService";
import { formatDuration, formatDurationDecimal } from "@/utils/dateUtils";

const MEMO_INPUT_ACCESSORY_ID = "video-detail-memo-accessory";

/**
 * 動画詳細画面
 * 動画再生・メタデータ表示・メモ編集・タグ編集を提供する
 */
export default function VideoDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const navigation = useNavigation();
    const { t, locale } = useTranslation();
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const { video, isLoading, error, refresh, updateTitle, updateTechniques, updateMemo, updateSkiResort, updateCapturedAt, updateTags, toggleFavorite, removeVideo } = useVideoDetail(id);
    const resortSuggestionGroups = useSkiResortSuggestions({
        capturedAt: video?.capturedAt ?? null,
        excludeVideoId: video?.id,
        currentValue: video?.skiResortName,
    });

    const scrollViewRef = useRef<Animated.ScrollView>(null);
    const shouldScrollMemoIntoViewRef = useRef(false);
    const memoScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // タイトルとメモは入力から 1 秒後に自動保存する。予約した保存は、予約した描画時点の
    // updateTitle / updateMemo（＝そのとき表示していた動画）に書く
    const {
        value: titleInput,
        status: titleSaveStatus,
        onChangeText: handleTitleChange,
        seed: seedTitle,
        flush: flushTitleSave,
        cancel: cancelTitleSave,
    } = useAutosavedText((text) => updateTitle(text.trim() || null));
    const {
        value: memoInput,
        status: memoSaveStatus,
        onChangeText: handleMemoChange,
        seed: seedMemo,
        flush: flushMemoSave,
        cancel: cancelMemoSave,
    } = useAutosavedText((text) => updateMemo(text));
    const [tagIds, setTagIds] = useState<number[]>([]);
    const { videoUri, assetInfoMeta, accessBlocked } = usePlaybackSource(video, refresh);

    // アスペクト比に基づく動的プレイヤー高さ
    const playerHeight = useMemo(() => {
        if (!assetInfoMeta) return 240;
        const aspectRatio = assetInfoMeta.width / assetInfoMeta.height;
        if (aspectRatio < 1) {
            // 縦動画: 画面高さの 65% を上限にキャップ
            return Math.min(screenWidth / aspectRatio, screenHeight * 0.65);
        }
        // 横動画・正方形: 幅に合わせる
        return screenWidth / aspectRatio;
    }, [assetInfoMeta, screenWidth, screenHeight]);
    const { onScroll } = useFootageStatusBar(playerHeight);

    const clearMemoScrollTimer = useCallback(() => {
        if (memoScrollTimerRef.current) {
            clearTimeout(memoScrollTimerRef.current);
            memoScrollTimerRef.current = null;
        }
    }, []);

    const scrollMemoInputIntoView = useCallback(() => {
        if (!shouldScrollMemoIntoViewRef.current) {
            return;
        }

        clearMemoScrollTimer();
        memoScrollTimerRef.current = setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: true });
            memoScrollTimerRef.current = null;
        }, Platform.OS === "ios" ? 250 : 100);
    }, [clearMemoScrollTimer]);

    useEffect(() => {
        const keyboardShowSubscription = Keyboard.addListener(
            Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
            scrollMemoInputIntoView
        );

        return () => {
            keyboardShowSubscription.remove();
            clearMemoScrollTimer();
        };
    }, [clearMemoScrollTimer, scrollMemoInputIntoView]);

    const handleMemoFocus = useCallback(() => {
        shouldScrollMemoIntoViewRef.current = true;
        scrollMemoInputIntoView();
    }, [scrollMemoInputIntoView]);

    const handleMemoBlur = useCallback(() => {
        shouldScrollMemoIntoViewRef.current = false;
        clearMemoScrollTimer();
    }, [clearMemoScrollTimer]);

    // The video whose title and memo the inputs were last seeded from.
    const seededVideoIdRef = useRef<string | null>(null);

    useEffect(() => {
        if (!video) return;
        // technique タグは TechniqueSelector で管理するため除外する
        setTagIds(video.tags.filter((t) => t.type !== "technique").map((t) => t.id));

        // Seed the text inputs only when a different video loads. A refetch after
        // a save (favourite, tags, the other field's autosave) must not overwrite
        // what the user is typing.
        if (seededVideoIdRef.current === video.id) return;
        // Pending edits belong to the previous video; save them before replacing
        // the inputs. A no-op on first load.
        flushTitleSave();
        flushMemoSave();
        seededVideoIdRef.current = video.id;
        seedTitle(video.title ?? "");
        seedMemo(video.memo);
    }, [video, flushTitleSave, flushMemoSave, seedTitle, seedMemo]);

    /** Saves an edited capture date; a default title moves with it (#93) */
    const handleCapturedAtSave = useCallback(
        async (capturedAt: number) => {
            // A title typed less than a second ago is not in the row yet.
            flushTitleSave();
            const titleChange = await updateCapturedAt(capturedAt);
            // Autosave stores the trimmed text, so a stray space is not in the row either.
            if (titleChange && titleInput.trim() === titleChange.from) {
                seedTitle(titleChange.to);
            }
        },
        [flushTitleSave, updateCapturedAt, titleInput, seedTitle]
    );

    /** 動画レコードを削除する（確認ダイアログ付き） */
    const handleDelete = useCallback(() => {
        Alert.alert(
            t("videoDetail.deleteConfirm.title"),
            t("videoDetail.deleteConfirm.body"),
            [
                { text: t("common.cancel"), style: "cancel" },
                {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await removeVideo();
                        } catch {
                            // 行は残っている。保留中の編集もまだ生きているので、そのまま保存される
                            Alert.alert(
                                t("home.swipeDelete.deleteFailedTitle"),
                                t("home.swipeDelete.deleteFailedBody")
                            );
                            return;
                        }
                        // 消えた行への保存は捨てる。削除の前に取り消すと、削除が失敗したときに
                        // 入力欄には残っているのに保存されない編集ができる
                        cancelTitleSave();
                        cancelMemoSave();
                        router.back();
                    },
                },
            ]
        );
    }, [removeVideo, router, t, cancelTitleSave, cancelMemoSave]);

    const handleSaveSkiResort = useCallback(
        async (name: string | null) => {
            await updateSkiResort(name);
        },
        [updateSkiResort]
    );

    /** タグ変更時に即座に保存する（滑走種別と同じパターン） */
    const handleTagsChange = useCallback(
        async (newTagIds: number[]) => {
            setTagIds(newTagIds);
            await updateTags(newTagIds);
        },
        [updateTags]
    );

    /** メタ情報を1行にまとめる（長さと解像度） */
    const metaLine = useMemo(() => {
        if (!video) return "";
        // The date has its own editable row (CapturedAtEditor) above this line.
        const parts: string[] = [];
        if (assetInfoMeta) {
            parts.push(formatDurationDecimal(assetInfoMeta.duration, locale));
            parts.push(`${assetInfoMeta.width}×${assetInfoMeta.height}`);
        } else {
            parts.push(formatDuration(video.duration, locale));
        }
        return parts.join("  ");
    }, [video, assetInfoMeta, locale]);

    // The star lives in the bar, so it stays reachable while the form scrolls
    const isFavorite = video?.isFavorite === 1;
    const hasVideo = video != null;
    useLayoutEffect(() => {
        navigation.setOptions(
            headerActionOptions(
                hasVideo
                    ? [
                        {
                            kind: "button",
                            key: "favorite",
                            label: t(isFavorite ? "a11y.iconFavorite" : "a11y.iconNotFavorite"),
                            icon: isFavorite ? IconNames.starFill : IconNames.starOutline,
                            fallback: isFavorite ? "★" : "☆",
                            color: isFavorite ? Colors.gold : undefined,
                            onPress: () => {
                                hapticLight();
                                toggleFavorite();
                            },
                        },
                    ]
                    : []
            )
        );
    }, [navigation, t, hasVideo, isFavorite, toggleFavorite]);

    const openPhotosApp = useCallback(async () => {
        try {
            await Linking.openURL("photos-redirect://");
        } catch {
            Alert.alert(
                t("videoDetail.photosOpenFailed.title"),
                t("videoDetail.photosOpenFailed.body")
            );
        }
    }, [t]);

    if (isLoading) {
        return (
            <View style={styles.center}>
                <Text style={styles.loadingText}>{t("common.loading")}</Text>
            </View>
        );
    }

    if (error || !video) {
        return (
            <View style={styles.center}>
                <Text style={styles.loadingText}>{error ?? t("videoDetail.notFound")}</Text>
            </View>
        );
    }


    const canOpenPhotosApp =
        Platform.OS === "ios" && video.isFileAvailable === 1 && !isSyntheticAssetId(video.assetId);
    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <Animated.ScrollView
                ref={scrollViewRef}
                contentInsetAdjustmentBehavior="automatic"
                automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
                contentContainerStyle={styles.scroll}
                keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
                keyboardShouldPersistTaps="handled"
                onScroll={onScroll}
                scrollEventThrottle={16}
            >
                {/* Continues the stage behind the bar and past the top of the content */}
                <View style={styles.stageBleed} />

                {/* 動画プレイヤーエリア（ラッパーを永続させ、高さ変化を layout transition で遷移させる） */}
                <Animated.View layout={LAYOUT_SPRING} style={styles.stage}>
                    {accessBlocked ? (
                        <View style={styles.stageMessage}>
                            <Text style={styles.stageTitle}>
                                {t("permissions.photoLibraryPlaybackRequired.title")}
                            </Text>
                            <Text style={styles.stageBody}>
                                {t("permissions.photoLibraryPlaybackRequired.body")}
                            </Text>
                            <Button
                                label={t("common.openSettings")}
                                onPress={() => Linking.openSettings()}
                                style={styles.stageButton}
                            />
                        </View>
                    ) : video.isFileAvailable === 1 && videoUri ? (
                        <VideoPlayerView
                            uri={videoUri}
                            style={[styles.player, { height: playerHeight }]}
                        />
                    ) : video.isFileAvailable !== 1 ? (
                        <View style={styles.stageMessage}>
                            <Text style={styles.stageTitle}>{t("videoDetail.fileMissing")}</Text>
                        </View>
                    ) : (
                        <View style={{ height: playerHeight }} />
                    )}
                </Animated.View>

                {/* 編集フォーム。ステージの下端に角丸で重なる */}
                <Animated.View layout={LAYOUT_SPRING} style={styles.sheet}>
                    {/* タイトル（未設定時は filename を placeholder として表示） */}
                    <View style={styles.titleBlock}>
                        <TextInput
                            testID="detail-title-input"
                            style={styles.titleInput}
                            value={titleInput}
                            onChangeText={handleTitleChange}
                            placeholder={video.filename}
                            placeholderTextColor={Colors.inkTertiary}
                            returnKeyType="done"
                            numberOfLines={1}
                        />
                        <View style={styles.metaRow}>
                            <Text style={styles.metaText}>{metaLine}</Text>
                            <SaveStatus status={titleSaveStatus} />
                        </View>
                    </View>

                    <Group flush>
                        <CapturedAtEditor
                            capturedAt={video.capturedAt}
                            onSave={handleCapturedAtSave}
                        />
                        {canOpenPhotosApp && (
                            <>
                                <GroupDivider inset={SCREEN_MARGIN + 30} />
                                <PressableScale
                                    style={styles.linkRow}
                                    onPress={openPhotosApp}
                                    accessibilityRole="button"
                                >
                                    <Icon
                                        name={IconNames.photo}
                                        size={18}
                                        color={Colors.inkSecondary}
                                        fallback=""
                                    />
                                    <Text style={styles.linkText}>
                                        {t("videoDetail.openPhotos")}
                                    </Text>
                                    <Icon
                                        name={IconNames.openExternal}
                                        size={16}
                                        color={Colors.inkTertiary}
                                        fallback=""
                                    />
                                </PressableScale>
                            </>
                        )}
                    </Group>

                    <Group title={t("videoDetail.skiResortLabel")}>
                        <SkiResortSearch
                            value={video.skiResortName}
                            onSelect={handleSaveSkiResort}
                            suggestionGroups={resortSuggestionGroups}
                        />
                    </Group>

                    <Group title={t("videoDetail.techniquesLabel")}>
                        <TechniqueSelector
                            selected={video.techniques ?? []}
                            onChange={updateTechniques}
                        />
                    </Group>

                    {/* タグ（自動保存） */}
                    <Group title={t("videoDetail.tagsLabel")}>
                        <TagSelector selectedTagIds={tagIds} onChange={handleTagsChange} />
                    </Group>

                    {/* メモ（自動保存） */}
                    <Group
                        title={t("videoDetail.memoLabel")}
                        accessory={<SaveStatus status={memoSaveStatus} />}
                        flush
                    >
                        <TextInput
                            testID="detail-memo-input"
                            style={styles.memoInput}
                            value={memoInput}
                            onChangeText={handleMemoChange}
                            placeholder={t("videoDetail.memoPlaceholder")}
                            placeholderTextColor={Colors.inkTertiary}
                            multiline
                            numberOfLines={6}
                            textAlignVertical="top"
                            inputAccessoryViewID={Platform.OS === "ios" ? MEMO_INPUT_ACCESSORY_ID : undefined}
                            onFocus={handleMemoFocus}
                            onBlur={handleMemoBlur}
                        />
                    </Group>

                    <Button
                        label={t("videoDetail.deleteRecord")}
                        variant="dangerSoft"
                        onPress={handleDelete}
                        style={styles.deleteButton}
                    />
                </Animated.View>
            </Animated.ScrollView>
            {Platform.OS === "ios" && (
                <InputAccessoryView nativeID={MEMO_INPUT_ACCESSORY_ID}>
                    <View style={styles.keyboardAccessory}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={t("common.done")}
                            onPress={() => Keyboard.dismiss()}
                            style={styles.keyboardAccessoryButton}
                        >
                            <Text style={styles.keyboardAccessoryButtonText}>{t("common.done")}</Text>
                        </TouchableOpacity>
                    </View>
                </InputAccessoryView>
            )}
        </KeyboardAvoidingView>
    );
}

/** Autosave state next to the field it belongs to. */
function SaveStatus({ status }: { status: "idle" | "saving" | "saved" }) {
    const { t } = useTranslation();
    if (status === "idle") return null;
    return (
        <Text style={styles.saveStatus} accessibilityLiveRegion="polite">
            {t(`videoDetail.saveStatus.${status}`)}
        </Text>
    );
}

/** videoUri が確定してから useVideoPlayer を呼ぶためのラッパーコンポーネント */
function VideoPlayerView({ uri, style }: { uri: string; style: StyleProp<ViewStyle> }) {
    const ref = useRef<VideoView>(null);
    const player = useVideoPlayer(uri, (p) => {
        p.loop = false;
    });
    return (
        <VideoView
            ref={ref}
            player={player}
            style={style}
            nativeControls
            contentFit="contain"
            fullscreenOptions={{
                enable: true,
                orientation: "default",
                autoExitOnRotate: true,
            }}
        />
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 32,
        backgroundColor: Colors.canvas,
    },
    loadingText: {
        ...Type.callout,
        color: Colors.inkSecondary,
        textAlign: "center",
    },
    scroll: {
        paddingBottom: 48,
    },
    stageBleed: {
        position: "absolute",
        top: -1000,
        left: 0,
        right: 0,
        height: 1000,
        backgroundColor: Colors.stage,
    },
    stage: {
        backgroundColor: Colors.stage,
        // The form's rounded top overlaps this much of the stage
        paddingBottom: Radius.card,
    },
    player: {
        width: "100%",
        backgroundColor: Colors.stage,
    },
    stageMessage: {
        minHeight: 200,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: 32,
        paddingVertical: 24,
    },
    stageTitle: {
        ...Type.headline,
        color: Colors.onMedia,
        textAlign: "center",
    },
    stageBody: {
        ...Type.callout,
        fontWeight: "400",
        color: Colors.onMediaSecondary,
        textAlign: "center",
    },
    stageButton: {
        marginTop: 8,
    },
    sheet: {
        marginTop: -Radius.card,
        paddingTop: 24,
        borderTopLeftRadius: Radius.card,
        borderTopRightRadius: Radius.card,
        backgroundColor: Colors.canvas,
    },
    titleBlock: {
        paddingHorizontal: SCREEN_MARGIN + 4,
        marginBottom: 20,
        gap: 4,
    },
    titleInput: {
        minHeight: MIN_TOUCH,
        padding: 0,
        fontSize: 24,
        fontWeight: "700",
        color: Colors.ink,
    },
    metaRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        minHeight: 20,
    },
    metaText: {
        flexShrink: 1,
        fontSize: 15,
        color: Colors.inkSecondary,
        fontVariant: ["tabular-nums"],
    },
    linkRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 10,
    },
    linkText: {
        flex: 1,
        fontSize: 16,
        color: Colors.ink,
    },
    memoInput: {
        minHeight: 132,
        padding: SCREEN_MARGIN,
        fontSize: 16,
        lineHeight: 24,
        color: Colors.ink,
    },
    saveStatus: {
        ...Type.footnote,
        color: Colors.inkSecondary,
    },
    deleteButton: {
        marginHorizontal: SCREEN_MARGIN,
    },
    keyboardAccessory: {
        minHeight: MIN_TOUCH,
        paddingHorizontal: 12,
        alignItems: "flex-end",
        justifyContent: "center",
        backgroundColor: Colors.canvas,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: Colors.hairline,
    },
    keyboardAccessoryButton: {
        minHeight: MIN_TOUCH,
        paddingHorizontal: 12,
        justifyContent: "center",
    },
    keyboardAccessoryButtonText: {
        color: Colors.accent,
        fontSize: 17,
        fontWeight: "600",
    },
});
