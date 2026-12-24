import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useCallback, useState } from "react";
import { Alert, Modal, StyleSheet, Text, View } from "react-native";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { SCREEN_MARGIN } from "@/constants/theme";
import { useTranslation } from "@/i18n/useTranslation";
import { earliestEditableCaptureDate, resolveEditedCapturedAt } from "@/utils/capturedAtEdit";
import { formatDateTime, toIntlLocale } from "@/utils/dateUtils";
import { Icon } from "./ui/Icon";
import { PressableScale } from "./ui/PressableScale";
import { SheetHeader } from "./ui/SheetHeader";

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
            <PressableScale
                testID="detail-captured-at-button"
                onPress={open}
                style={styles.button}
                accessibilityRole="button"
                accessibilityLabel={`${t("videoDetail.capturedAt.title")} ${label}`}
                accessibilityHint={t("videoDetail.capturedAt.editHint")}
            >
                <Icon
                    name={IconNames.calendar}
                    size={18}
                    color={Colors.inkSecondary}
                    fallback=""
                />
                <Text style={styles.buttonText}>{label}</Text>
                <Icon
                    name={IconNames.chevronRight}
                    size={14}
                    weight="semibold"
                    color={Colors.inkTertiary}
                    fallback="›"
                />
            </PressableScale>

            <Modal
                visible={isOpen}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={close}
            >
                <View style={styles.sheet}>
                    <SheetHeader
                        title={t("videoDetail.capturedAt.title")}
                        onClose={close}
                        closeTestID="captured-at-cancel"
                        closeLabel={t("common.cancel")}
                        confirm={{
                            label: t("videoDetail.capturedAt.save"),
                            onPress: save,
                            testID: "captured-at-save",
                        }}
                        disabled={isSaving}
                    />

                    <View style={styles.pickerContainer}>
                        <DateTimePicker
                            testID="captured-at-picker"
                            value={draft}
                            mode="datetime"
                            display="inline"
                            locale={toIntlLocale(locale)}
                            minimumDate={earliestEditableCaptureDate()}
                            maximumDate={new Date(latestMs)}
                            accentColor={Colors.accent}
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
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        paddingHorizontal: SCREEN_MARGIN,
        paddingVertical: 10,
    },
    buttonText: {
        flex: 1,
        fontSize: 16,
        color: Colors.ink,
    },
    sheet: {
        flex: 1,
        backgroundColor: Colors.canvas,
    },
    pickerContainer: {
        paddingHorizontal: 12,
        paddingTop: 4,
    },
});
