import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { useCallback, useLayoutEffect, useState } from "react";
import {
    useAnimatedReaction,
    useAnimatedScrollHandler,
    useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

/**
 * Keeps the status bar readable on a screen whose scroll view starts with dark
 * footage under the bar: light while the footage is behind it, automatic after.
 * Pass the returned handler to an `Animated` scroll view.
 *
 * @param footageHeight Height of the footage at the top of the content; 0 for none
 */
export function useFootageStatusBar(footageHeight: number) {
    const insets = useSafeAreaInsets();
    const scrollY = useSharedValue(0);
    const [isFocused, setIsFocused] = useState(false);
    const [isUnderFootage, setIsUnderFootage] = useState(true);

    const onScroll = useAnimatedScrollHandler((event) => {
        scrollY.value = event.contentOffset.y;
    });

    useFocusEffect(
        useCallback(() => {
            setIsFocused(true);
            return () => {
                setIsFocused(false);
                setStatusBarStyle("auto");
            };
        }, [])
    );

    useAnimatedReaction(
        () => scrollY.value < footageHeight - insets.top,
        (isUnder, previous) => {
            if (isUnder !== previous) scheduleOnRN(setIsUnderFootage, isUnder);
        },
        [footageHeight, insets.top]
    );

    useLayoutEffect(() => {
        if (!isFocused) return;
        setStatusBarStyle(footageHeight > 0 && isUnderFootage ? "light" : "auto");
    }, [isFocused, footageHeight, isUnderFootage]);

    return { scrollY, onScroll };
}
