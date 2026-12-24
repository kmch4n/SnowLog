import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useMigrations } from "drizzle-orm/expo-sqlite/migrator";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    InteractionManager,
    Linking,
    Pressable,
    StyleSheet,
    Text,
    useColorScheme,
    View,
} from "react-native";

import { ErrorBoundaryScreen } from "@/components/ErrorBoundaryScreen";
import { ThumbnailMigrationScreen } from "@/components/ThumbnailMigrationScreen";
import { Colors } from "@/constants/colors";
import { db } from "@/database";
import { migrateVideoStorage } from "@/services/storageMigrationService";
import {
    deletePreference,
    getPreference,
    setPreference,
} from "@/database/repositories/appPreferenceRepository";
import {
    getAllTechniqueOptions,
    insertTechniqueOption,
} from "@/database/repositories/techniqueOptionRepository";
import {
    getAllVideos,
    getVideosWithSuspiciousCapturedAt,
    updateVideoCapturedAt,
} from "@/database/repositories/videoRepository";
import { useTranslation } from "@/i18n/useTranslation";
import { clearImportCache } from "@/services/importStaging";
import { getAssetInfo, isSyntheticAssetId } from "@/services/mediaService";
import { cleanupOrphanedFiles } from "@/services/orphanedFileCleanupService";
import {
    isThumbnailMigrationNeeded,
    runThumbnailMigration,
} from "@/services/thumbnailMigrationService";
import {
    dismissOptionalUpdatePrompt,
    getOptionalUpdateInfo,
} from "@/services/updateCheckService";
import { DEFAULT_TECHNIQUE_OPTIONS } from "@/constants/techniques";
import {
    parseSeededTechniqueNames,
    planTechniqueSeed,
    TECHNIQUE_DEFAULTS_SEEDED_KEY,
} from "@/utils/techniqueSeeding";
import migrations from "../../drizzle/migrations";

/**
 * デフォルトの滑走種別を登録する。各既定は 1 回だけ追加し、利用者が消したものは
 * 戻さない（`planTechniqueSeed`）
 */
async function seedTechniqueOptions() {
    const existing = await getAllTechniqueOptions();
    const existingNames = new Set(existing.map((o) => o.name));
    const storedSeeded = parseSeededTechniqueNames(
        await getPreference(TECHNIQUE_DEFAULTS_SEEDED_KEY)
    );
    const plan = planTechniqueSeed(DEFAULT_TECHNIQUE_OPTIONS, existingNames, storedSeeded);
    for (const name of plan.toInsert) {
        await insertTechniqueOption(name);
    }
    await setPreference(TECHNIQUE_DEFAULTS_SEEDED_KEY, JSON.stringify(plan.seeded));
}

/**
 * capturedAt が不正なレコードを修復する
 *
 * Repair strategy:
 *   - First launch (no stored version): full scan over all videos, comparing
 *     capturedAt against MediaLibrary creationTime. Fixes NaN/0/null and
 *     Date.now()-based values (> 1 hour drift). Stores REPAIR_VERSION afterward.
 *   - Subsequent launches (version matches): fast path — only queries rows
 *     with capturedAt <= MIN_VALID_TIMESTAMP (obviously invalid). Already-
 *     repaired datasets skip the scan entirely.
 *
 * Bump REPAIR_VERSION whenever the repair logic changes materially so that
 * existing users get one fresh full scan. Rows the user dated themselves
 * (`capturedAtManual = 1`) are skipped in both modes, so a bump is safe for them.
 */
const MIN_VALID_TIMESTAMP = 946684800; // 2000-01-01 UTC (seconds)
const REPAIR_VERSION = "1";
const REPAIR_VERSION_KEY = "capturedAt_repair_version";

/**
 * Preference key written by the removed in-app language picker (`bab0b45`).
 * The name is `app_locale`, not `locale` — it came from the deleted
 * `LOCALE_PREFERENCE_KEY` in `src/i18n/types.ts`.
 */
const STALE_LOCALE_PREFERENCE_KEY = "app_locale";

async function repairInvalidCapturedAt() {
    try {
        const storedVersion = await getPreference(REPAIR_VERSION_KEY);
        const needsFullScan = storedVersion !== REPAIR_VERSION;

        // Fast path: only fetch obviously-invalid rows when full scan is done
        const targets = needsFullScan
            ? await getAllVideos()
            : await getVideosWithSuspiciousCapturedAt(MIN_VALID_TIMESTAMP);

        // Nothing to repair — record version and bail out
        if (targets.length === 0) {
            if (needsFullScan) {
                await setPreference(REPAIR_VERSION_KEY, REPAIR_VERSION);
            }
            return;
        }

        for (const video of targets) {
            try {
                if (isSyntheticAssetId(video.assetId)) continue;
                // A date the user set on the detail screen is never "repaired" (#93).
                // updateVideoCapturedAt guards this too; skipping here saves the Photos lookup.
                if (video.capturedAtManual === 1) continue;
                const info = await getAssetInfo(video.assetId, { shouldDownloadFromNetwork: false });
                if (!info?.creationTime || !Number.isFinite(info.creationTime)) continue;

                const correctAt = Math.floor(info.creationTime / 1000);
                if (correctAt <= MIN_VALID_TIMESTAMP) continue;

                const needsRepair = !Number.isFinite(video.capturedAt)
                    || video.capturedAt <= MIN_VALID_TIMESTAMP
                    || Math.abs(video.capturedAt - correctAt) > 3600;

                if (needsRepair) {
                    await updateVideoCapturedAt(video.id, correctAt);
                }
            } catch {
                // iCloud-only assets or metadata failures — skip silently
            }
        }

        if (needsFullScan) {
            await setPreference(REPAIR_VERSION_KEY, REPAIR_VERSION);
        }
    } catch {
        // DB access failures must not block app startup
    }
}

type ThumbnailMigrationPhase = "pending" | "running" | "done";

/**
 * 保存方式バックフィルの状態。
 *
 * `done` になるまで、サムネイル修復・孤児ファイル掃除・撮影日修復を含む一切の
 * 後続処理を走らせない。掃除系は `storage_mode` で所有ファイルを判定するため、
 * バックフィル前に動くと managed ファイルを孤児と誤認しうる（#86 §5）。
 * 失敗は握り潰さず、再試行できる画面を出して止める。
 */
type StorageMigrationPhase = "pending" | "done" | "failed";

/**
 * ルートレイアウト
 * アプリ起動時にDBマイグレーションとサムネイル修復を実行してから画面を表示する。
 * サムネイル修復はアップデート後の初回起動時のみ走り、専用ロード画面を表示する。
 */
export default function RootLayout() {
    const colorScheme = useColorScheme();
    const { t } = useTranslation();
    const { success, error } = useMigrations(db, migrations);
    const [storagePhase, setStoragePhase] =
        useState<StorageMigrationPhase>("pending");
    const [storageAttempt, setStorageAttempt] = useState(0);
    const [thumbnailPhase, setThumbnailPhase] =
        useState<ThumbnailMigrationPhase>("pending");
    const [thumbnailProgress, setThumbnailProgress] = useState({
        processed: 0,
        total: 0,
    });

    useEffect(() => {
        if (!success) return;

        let cancelled = false;
        setStoragePhase("pending");
        migrateVideoStorage()
            .then(() => {
                if (!cancelled) setStoragePhase("done");
            })
            .catch(() => {
                // 握り潰さない。中途半端な状態で掃除を走らせる方が危険。
                if (!cancelled) setStoragePhase("failed");
            });

        return () => {
            cancelled = true;
        };
    }, [success, storageAttempt]);

    useEffect(() => {
        if (storagePhase !== "done") return;
        seedTechniqueOptions().catch(() => {});
        // bab0b45 removed the in-app language picker but left behind the row it
        // wrote. Nothing reads it, so remove it rather than carry dead state.
        // Idempotent, so it can just run on every launch rather than carrying a
        // version gate.
        deletePreference(STALE_LOCALE_PREFERENCE_KEY).catch(() => {});

        let cancelled = false;
        (async () => {
            // No screen is up yet, so no import can be using these files.
            await clearImportCache();
            try {
                const needed = await isThumbnailMigrationNeeded();
                if (cancelled) return;
                if (!needed) {
                    setThumbnailPhase("done");
                    return;
                }
                setThumbnailPhase("running");
                await runThumbnailMigration((progress) => {
                    if (!cancelled) setThumbnailProgress(progress);
                });
            } catch {
                // Never let migration failure hard-block the app — proceed to UI
            } finally {
                if (!cancelled) setThumbnailPhase("done");
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [storagePhase]);

    useEffect(() => {
        if (thumbnailPhase !== "done") return;
        // Defer background maintenance until after the app is interactive.
        const task = InteractionManager.runAfterInteractions(() => {
            repairInvalidCapturedAt().catch(() => {});
            cleanupOrphanedFiles().catch(() => {});
            getOptionalUpdateInfo()
                .then((update) => {
                    if (!update) return;

                    const fallbackMessage = t("updatePrompt.body", {
                        version: update.latestVersion,
                    });

                    Alert.alert(
                        t("updatePrompt.title"),
                        fallbackMessage,
                        [
                            {
                                text: t("updatePrompt.later"),
                                style: "cancel",
                                onPress: () => {
                                    dismissOptionalUpdatePrompt(
                                        update.latestVersion
                                    ).catch(() => {});
                                },
                            },
                            {
                                text: t("updatePrompt.openAppStore"),
                                onPress: () => {
                                    dismissOptionalUpdatePrompt(
                                        update.latestVersion
                                    ).catch(() => {});
                                    Linking.openURL(update.appStoreUrl).catch(() => {});
                                },
                            },
                        ]
                    );
                })
                .catch(() => {});
        });
        return () => task.cancel();
    }, [t, thumbnailPhase]);

    if (error) {
        return (
            <View style={styles.center}>
                <Text style={styles.errorText}>{t("errors.dbInitFailed")}</Text>
                <Text style={styles.errorDetail}>{error.message}</Text>
            </View>
        );
    }

    if (!success) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={Colors.alpineBlue} />
            </View>
        );
    }

    if (storagePhase === "failed") {
        return (
            <View style={styles.center}>
                <Text style={styles.errorText}>
                    {t("errors.storageMigrationFailed")}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    onPress={() => setStorageAttempt((attempt) => attempt + 1)}
                    style={styles.retryButton}
                >
                    <Text style={styles.retryLabel}>{t("common.retry")}</Text>
                </Pressable>
            </View>
        );
    }

    if (storagePhase === "pending") {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={Colors.alpineBlue} />
            </View>
        );
    }

    if (thumbnailPhase === "running") {
        return (
            <ThumbnailMigrationScreen
                processed={thumbnailProgress.processed}
                total={thumbnailProgress.total}
            />
        );
    }

    if (thumbnailPhase === "pending") {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={Colors.alpineBlue} />
            </View>
        );
    }

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
                <Stack>
                    <Stack.Screen
                        name="(tabs)"
                        options={{
                            headerShown: false,
                            title: t("common.back"),
                        }}
                    />
                    <Stack.Screen
                        name="video-import"
                        options={{
                            presentation: "modal",
                            title: t("import.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                    <Stack.Screen
                        name="video/[id]"
                        options={{
                            title: t("videoDetail.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                    <Stack.Screen
                        name="settings/techniques"
                        options={{
                            title: t("settings.techniques.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                    <Stack.Screen
                        name="settings/favorite-resorts"
                        options={{
                            title: t("settings.favoriteResorts.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                    <Stack.Screen
                        name="settings/tags"
                        options={{
                            title: t("settings.tags.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                    <Stack.Screen
                        name="settings/calendar"
                        options={{
                            title: t("settings.calendar.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                    <Stack.Screen
                        name="settings/duplicate-candidates"
                        options={{
                            title: t("settings.duplicateCandidates.title"),
                            headerStyle: { backgroundColor: Colors.headerBg },
                            headerTintColor: Colors.headerText,
                            headerTitleStyle: { fontWeight: "700" },
                        }}
                    />
                </Stack>
            </ThemeProvider>
        </GestureHandlerRootView>
    );
}

export function ErrorBoundary({
    error,
    retry,
}: {
    error: Error;
    retry: () => Promise<void>;
}) {
    return (
        <ErrorBoundaryScreen
            error={error}
            retry={() => {
                void retry();
            }}
        />
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: Colors.freshSnow,
    },
    errorText: {
        fontSize: 16,
        fontWeight: "700",
        color: Colors.error,
        marginBottom: 8,
    },
    errorDetail: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    retryButton: {
        marginTop: 16,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
        backgroundColor: Colors.alpineBlue,
    },
    retryLabel: {
        fontSize: 15,
        fontWeight: "600",
        color: Colors.headerText,
    },
});
