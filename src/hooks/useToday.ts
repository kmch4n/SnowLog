import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { toDateKey } from "@/utils/dateUtils";

function getTodayKey(): string {
    return toDateKey(Math.floor(Date.now() / 1000));
}

/**
 * The current local day (`YYYY-MM-DD`), refreshed when the screen gains focus and when
 * the app becomes active. iOS can keep the app suspended overnight, so a day read once
 * goes out of date (#111).
 */
export function useToday(): string {
    const [todayKey, setTodayKey] = useState(getTodayKey);

    useFocusEffect(
        useCallback(() => {
            setTodayKey(getTodayKey());
        }, [])
    );

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (state) => {
            if (state === "active") setTodayKey(getTodayKey());
        });
        return () => subscription.remove();
    }, []);

    return todayKey;
}
