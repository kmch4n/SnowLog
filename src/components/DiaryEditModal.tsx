import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { Colors } from "@/constants/colors";
import {
    FATIGUE_LEVEL_OPTIONS,
    SNOW_CONDITION_OPTIONS,
    WEATHER_OPTIONS,
} from "@/constants/diaryOptions";
import { IconNames } from "@/constants/icons";
import { MIN_TOUCH, SCREEN_MARGIN, Type } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import { hapticError } from "@/services/hapticsService";
import { formatDate } from "@/utils/dateUtils";
import { DiaryOptionChips } from "./DiaryOptionChips";
import { SkiResortSearch } from "./SkiResortSearch";
import { Button } from "./ui/Button";
import { Group, GroupDivider } from "./ui/Group";
import { Icon } from "./ui/Icon";
import { PressableScale } from "./ui/PressableScale";
import { SheetHeader } from "./ui/SheetHeader";
import type { DiaryEntry } from "@/types";
import type { DiaryEntryInsert } from "@/database/schema";

/** Parse snow_condition JSON string into string array (safe fallback) */
function parseSnowConditions(raw: string | null): string[] {
    if (raw == null) return [];
    try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [raw];
    } catch {
        // Legacy single-value string (e.g. "powder")
        return raw !== "" ? [raw] : [];
    }
}

interface DiaryEditModalProps {
    visible: boolean;
    dateKey: string;
    diary: DiaryEntry | null;
    onSave: (
        data: Omit<DiaryEntryInsert, "id" | "createdAt" | "updatedAt">
    ) => Promise<void>;
    onDelete: () => Promise<void>;
    onClose: () => void;
}

/**
 * Full-screen modal for creating/editing a diary entry.
 * Core fields (weather, snow condition, impressions) are always visible.
 * Optional fields are hidden behind a collapsible section.
 */
export function DiaryEditModal({
    visible,
    dateKey,
    diary,
    onSave,
    onDelete,
    onClose,
}: DiaryEditModalProps) {
    const { t, locale } = useTranslation();
    // --- Core fields ---
    const [weather, setWeather] = useState<string | null>(null);
    const [snowConditions, setSnowConditions] = useState<string[]>([]);
    const [skiResortName, setSkiResortName] = useState<string | null>(null);
    const [impressions, setImpressions] = useState("");

    // --- Optional fields ---
    const [temperature, setTemperature] = useState("");
    const [companions, setCompanions] = useState("");
    const [fatigueLevel, setFatigueLevel] = useState<number | null>(null);
    const [expenses, setExpenses] = useState("");
    const [numberOfRuns, setNumberOfRuns] = useState("");
    const [showOptional, setShowOptional] = useState(false);

    const isEditing = diary != null;

    // Populate form when diary changes or modal opens
    useEffect(() => {
        if (!visible) return;
        if (diary) {
            setWeather(diary.weather);
            setSnowConditions(parseSnowConditions(diary.snowCondition));
            setSkiResortName(diary.skiResortName);
            setImpressions(diary.impressions);
            setTemperature(
                diary.temperature != null ? String(diary.temperature) : ""
            );
            setCompanions(diary.companions ?? "");
            setFatigueLevel(diary.fatigueLevel);
            setExpenses(diary.expenses != null ? String(diary.expenses) : "");
            setNumberOfRuns(
                diary.numberOfRuns != null ? String(diary.numberOfRuns) : ""
            );
            // Show optional section if any optional field has data
            setShowOptional(
                diary.temperature != null ||
                    (diary.companions ?? "") !== "" ||
                    diary.fatigueLevel != null ||
                    diary.expenses != null ||
                    diary.numberOfRuns != null
            );
        } else {
            setWeather(null);
            setSnowConditions([]);
            setSkiResortName(null);
            setImpressions("");
            setTemperature("");
            setCompanions("");
            setFatigueLevel(null);
            setExpenses("");
            setNumberOfRuns("");
            setShowOptional(false);
        }
    }, [visible, diary]);

    const handleTemperatureChange = (text: string) => {
        if (/^-?\d*$/.test(text)) {
            setTemperature(text);
        }
    };

    const parseIntOrNull = (text: string): number | null => {
        const n = parseInt(text, 10);
        return Number.isNaN(n) ? null : n;
    };

    const hasContent =
        weather != null ||
        snowConditions.length > 0 ||
        (skiResortName ?? "") !== "" ||
        impressions.trim() !== "" ||
        temperature !== "" ||
        companions.trim() !== "" ||
        fatigueLevel != null ||
        expenses !== "" ||
        numberOfRuns !== "";

    const deleteAndClose = useCallback(async () => {
        try {
            await onDelete();
        } catch {
            hapticError();
            Alert.alert(t("diary.deleteFailed.title"), t("diary.deleteFailed.body"));
            return;
        }
        onClose();
    }, [onDelete, onClose, t]);

    // Auto-save on close: save if any field has content, confirm delete if editing an empty entry
    const handleClose = useCallback(async () => {
        if (hasContent) {
            try {
                await onSave({
                    dateKey,
                    skiResortName: skiResortName || null,
                    weather: weather || null,
                    snowCondition: snowConditions.length > 0 ? JSON.stringify(snowConditions) : null,
                    impressions: impressions.trim(),
                    temperature: parseIntOrNull(temperature),
                    companions: companions.trim() || null,
                    fatigueLevel,
                    expenses: parseIntOrNull(expenses),
                    numberOfRuns: parseIntOrNull(numberOfRuns),
                });
            } catch {
                // Stay open, so the text survives; × was the only way out (#113)
                hapticError();
                Alert.alert(t("diary.saveFailed.title"), t("diary.saveFailed.body"), [
                    { text: t("diary.saveFailed.keepEditing"), style: "cancel" },
                    { text: t("diary.saveFailed.discard"), style: "destructive", onPress: onClose },
                ]);
                return;
            }
            onClose();
        } else if (isEditing) {
            // Existing entry was cleared — confirm deletion
            Alert.alert(t("diary.deleteConfirm.title"), t("diary.deleteAllOnClose"), [
                { text: t("common.cancel"), style: "cancel" },
                {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: () => void deleteAndClose(),
                },
            ]);
        } else {
            onClose();
        }
    }, [
        hasContent,
        isEditing,
        dateKey,
        skiResortName,
        weather,
        snowConditions,
        impressions,
        temperature,
        companions,
        fatigueLevel,
        expenses,
        numberOfRuns,
        onSave,
        deleteAndClose,
        onClose,
        t,
    ]);

    const handleDelete = useCallback(() => {
        Alert.alert(t("diary.deleteConfirm.title"), t("diary.deleteConfirm.body"), [
            { text: t("common.cancel"), style: "cancel" },
            {
                text: t("common.delete"),
                style: "destructive",
                onPress: () => void deleteAndClose(),
            },
        ]);
    }, [deleteAndClose, t]);

    // Convert dateKey "YYYY-MM-DD" to displayable date
    const displayDate = (() => {
        const parts = dateKey.split("-");
        if (parts.length === 3) {
            const ts = new Date(
                Number(parts[0]),
                Number(parts[1]) - 1,
                Number(parts[2])
            ).getTime() / 1000;
            return formatDate(ts, locale);
        }
        return dateKey;
    })();

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={handleClose}
        >
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <SheetHeader title={displayDate} onClose={handleClose} />

                <ScrollView
                    style={styles.flex}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    <Group title={t("diary.weatherLabel")}>
                        <DiaryOptionChips
                            options={WEATHER_OPTIONS}
                            selected={weather}
                            onChange={setWeather}
                            showIcon
                            labelPrefix="diary.weather"
                        />
                    </Group>

                    {/* Multi-select */}
                    <Group title={t("diary.snowConditionLabel")}>
                        <DiaryOptionChips
                            options={SNOW_CONDITION_OPTIONS}
                            selected={snowConditions}
                            onChange={setSnowConditions}
                            multiple
                            labelPrefix="diary.snow"
                        />
                    </Group>

                    <Group title={t("diary.skiResortLabel")}>
                        <SkiResortSearch value={skiResortName} onSelect={setSkiResortName} />
                    </Group>

                    <Group title={t("diary.impressionsLabel")} flush>
                        <TextInput
                            style={styles.impressionsInput}
                            value={impressions}
                            onChangeText={setImpressions}
                            placeholder={t("diary.impressionsPlaceholder")}
                            placeholderTextColor={Colors.inkTertiary}
                            multiline
                            numberOfLines={4}
                            textAlignVertical="top"
                        />
                    </Group>

                    {/* Optional section toggle */}
                    <PressableScale
                        style={styles.optionalToggle}
                        onPress={() => setShowOptional((v) => !v)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: showOptional }}
                    >
                        <Text style={styles.optionalToggleText}>
                            {showOptional
                                ? t("diary.optionalSectionExpanded")
                                : t("diary.optionalSectionCollapsed")}
                        </Text>
                        <Icon
                            name={showOptional ? IconNames.chevronUp : IconNames.chevronDown}
                            size={14}
                            weight="semibold"
                            color={Colors.accent}
                            fallback=""
                        />
                    </PressableScale>

                    {showOptional && (
                        <Animated.View
                            entering={FadeIn.duration(200)}
                            exiting={FadeOut.duration(150)}
                        >
                            <Group flush>
                                <DiaryField label={t("diary.temperatureLabel")}>
                                    <TextInput
                                        style={styles.fieldInput}
                                        value={temperature}
                                        onChangeText={handleTemperatureChange}
                                        placeholder={t("diary.temperaturePlaceholder")}
                                        placeholderTextColor={Colors.inkTertiary}
                                        accessibilityLabel={t("diary.temperatureLabel")}
                                        keyboardType="numbers-and-punctuation"
                                    />
                                    <Text style={styles.unit}>{t("diary.temperatureUnit")}</Text>
                                </DiaryField>
                                <GroupDivider />
                                <DiaryField label={t("diary.companionsLabel")}>
                                    <TextInput
                                        style={styles.fieldInput}
                                        value={companions}
                                        onChangeText={setCompanions}
                                        placeholder={t("diary.companionsPlaceholder")}
                                        placeholderTextColor={Colors.inkTertiary}
                                        accessibilityLabel={t("diary.companionsLabel")}
                                    />
                                </DiaryField>
                                <GroupDivider />
                                <DiaryField label={t("diary.expensesLabel")}>
                                    <TextInput
                                        style={styles.fieldInput}
                                        value={expenses}
                                        onChangeText={setExpenses}
                                        placeholder={t("diary.expensesPlaceholder")}
                                        placeholderTextColor={Colors.inkTertiary}
                                        accessibilityLabel={t("diary.expensesLabel")}
                                        keyboardType="number-pad"
                                    />
                                    <Text style={styles.unit}>{t("diary.expensesUnit")}</Text>
                                </DiaryField>
                                <GroupDivider />
                                <DiaryField label={t("diary.runsLabel")}>
                                    <TextInput
                                        style={styles.fieldInput}
                                        value={numberOfRuns}
                                        onChangeText={setNumberOfRuns}
                                        placeholder={t("diary.runsPlaceholder")}
                                        placeholderTextColor={Colors.inkTertiary}
                                        accessibilityLabel={t("diary.runsLabel")}
                                        keyboardType="number-pad"
                                    />
                                    <Text style={styles.unit}>{t("diary.runsUnit")}</Text>
                                </DiaryField>
                            </Group>
                            <Group title={t("diary.fatigueLabel")}>
                                <DiaryOptionChips
                                    options={FATIGUE_LEVEL_OPTIONS}
                                    selected={fatigueLevel}
                                    onChange={setFatigueLevel}
                                    labelPrefix="diary.fatigue"
                                />
                            </Group>
                        </Animated.View>
                    )}

                    {isEditing && (
                        <Button
                            label={t("diary.deleteEntry")}
                            variant="dangerSoft"
                            onPress={handleDelete}
                            style={styles.deleteButton}
                        />
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </Modal>
    );
}

/** One labelled value in the optional group. */
function DiaryField({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <View style={styles.field}>
            <Text style={styles.fieldLabel}>{label}</Text>
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    scrollContent: {
        paddingTop: 8,
        paddingBottom: 40,
    },
    impressionsInput: {
        minHeight: 132,
        padding: SCREEN_MARGIN,
        fontSize: 16,
        lineHeight: 24,
        color: Colors.ink,
    },
    field: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 52,
        paddingHorizontal: SCREEN_MARGIN,
    },
    fieldLabel: {
        fontSize: 16,
        color: Colors.ink,
    },
    fieldInput: {
        flex: 1,
        minHeight: 52,
        paddingVertical: 10,
        textAlign: "right",
        fontSize: 16,
        color: Colors.ink,
    },
    unit: {
        fontSize: 16,
        color: Colors.inkSecondary,
    },
    optionalToggle: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: MIN_TOUCH,
        paddingHorizontal: SCREEN_MARGIN + 4,
        marginBottom: 12,
    },
    optionalToggleText: {
        ...Type.callout,
        color: Colors.accent,
    },
    deleteButton: {
        marginHorizontal: SCREEN_MARGIN,
    },
});
