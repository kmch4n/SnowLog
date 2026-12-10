import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useCallback, useState } from "react";
import { Alert, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Colors } from "@/constants/colors";
import { useTranslation } from "@/i18n/useTranslation";
import { earliestEditableCaptureDate, resolveEditedCapturedAt } from "@/utils/capturedAtEdit";
import { formatDateTime, toIntlLocale } from "@/utils/dateUtils";
import { GlassSurface } from "./ui/GlassSurface";

interface CapturedAtEditorProps {
    /** Stored capture date, Unix seconds */
    capturedAt: number;
    /** Writes the new value; a rejection keeps the old value and shows an alert */
    onSave: (capturedAt: number) => Promise<void>;
}

/**
 * The capture date and time on the video detail screen, and the modal that
 * changes it (#93). Nothing is written until Save; Cancel discards the pick.
 */
export function CapturedAtEditor({ capturedAt, onSave }: CapturedAtEditorProps) {
    const { t, locale } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [draft, setDraft] = useState(() => new Date(capturedAt * 1000));
    // The picker's upper bound is fixed when the editor opens, so a slow edit
    // around midnight cannot move it under the user's finger.
    const [latestMs, setLatestMs] = useState(() => Date.now());
    const [isSaving, setIsSaving] = useState(false);

    const open = useCallback(() => {
        setDraft(new Date(capturedAt * 1000));
        setLatestMs(Date.now());
        setIsOpen(true);
    }, [capturedAt]);

    const close = useCallback(() => {
        if (!isSaving) setIsOpen(false);
    }, [isSaving]);

    const handleChange = useCallback((_event: DateTimePickerEvent, value?: Date) => {
        if (value) setDraft(value);
    }, []);

    const save = useCallback(async () => {
        const result = resolveEditedCapturedAt(draft, capturedAt, latestMs);
        if (result.kind === "unchanged") {
            setIsOpen(false);
            return;
        }
        if (result.kind === "outOfRange") {
            Alert.alert(
                t("videoDetail.capturedAt.outOfRange.title"),
                t("videoDetail.capturedAt.outOfRange.body")
            );
            return;
        }
        setIsSaving(true);
        try {
            await onSave(result.capturedAt);
            setIsOpen(false);
        } catch {
            Alert.alert(
                t("videoDetail.capturedAt.saveFailed.title"),
                t("videoDetail.capturedAt.saveFailed.body")
            );
        } finally {
            setIsSaving(false);
        }
    }, [draft, capturedAt, latestMs, onSave, t]);

    const label = formatDateTime(capturedAt, locale);

    return (
        <>
            <TouchableOpacity
                testID="detail-captured-at-button"
                onPress={open}
                hitSlop={8}
                style={styles.button}
                accessibilityRole="button"
                accessibilityLabel={`${t("videoDetail.capturedAt.title")} ${label}`}
                accessibilityHint={t("videoDetail.capturedAt.editHint")}
            >
                <Text style={styles.buttonText}>{label}</Text>
            </TouchableOpacity>

            <Modal
                visible={isOpen}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={close}
            >
                <View style={styles.sheet}>
                    <GlassSurface variant="panel" style={styles.header}>
                        <TouchableOpacity
                            testID="captured-at-cancel"
                            onPress={close}
                            hitSlop={8}
                            disabled={isSaving}
                            accessibilityRole="button"
                        >
                            <Text style={styles.headerAction}>{t("common.cancel")}</Text>
                        </TouchableOpacity>
                        <Text style={styles.headerTitle}>{t("videoDetail.capturedAt.title")}</Text>
                        <TouchableOpacity
                            testID="captured-at-save"
                            onPress={save}
                            hitSlop={8}
                            disabled={isSaving}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: isSaving }}
                        >
                            <Text style={[styles.headerAction, styles.headerActionPrimary]}>
                                {t("videoDetail.capturedAt.save")}
                            </Text>
                        </TouchableOpacity>
                    </GlassSurface>

                    <View style={styles.pickerContainer}>
                        <DateTimePicker
                            testID="captured-at-picker"
                            value={draft}
                            mode="datetime"
                            display="inline"
                            locale={toIntlLocale(locale)}
                            minimumDate={earliestEditableCaptureDate()}
                            maximumDate={new Date(latestMs)}
                            themeVariant="light"
                            accentColor={Colors.alpineBlue}
                            onChange={handleChange}
                        />
                    </View>
                </View>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    button: {
        alignSelf: "flex-start",
        marginBottom: 4,
    },
    buttonText: {
        fontSize: 14,
        fontWeight: "600",
        color: Colors.alpineBlue,
    },
    sheet: {
        flex: 1,
        backgroundColor: Colors.glacierWhite,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: Colors.border,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: "700",
        color: Colors.textPrimary,
    },
    headerAction: {
        fontSize: 16,
        color: Colors.alpineBlue,
    },
    headerActionPrimary: {
        fontWeight: "700",
    },
    pickerContainer: {
        paddingHorizontal: 12,
        paddingTop: 12,
    },
});
