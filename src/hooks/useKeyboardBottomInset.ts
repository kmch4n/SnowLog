import { useEffect, useRef, useState } from "react";
import {
    Keyboard,
    LayoutAnimation,
    Platform,
    type KeyboardEvent,
    type View,
} from "react-native";

/**
 * How much of a view the iOS keyboard covers, for use as that view's bottom
 * padding so a row at its bottom stays above the keyboard.
 *
 * The view is measured in window coordinates on every keyboard frame change.
 * `KeyboardAvoidingView` instead only knows its frame relative to its parent
 * and relies on the caller to pass the distance to the window top
 * (`keyboardVerticalOffset`), which left the settings add rows behind the
 * iOS 26 keyboard (#99). Attach `ref` to a view whose size does not depend on
 * the returned padding, such as a `flex: 1` screen container.
 */
export function useKeyboardBottomInset() {
    const ref = useRef<View>(null);
    const insetRef = useRef(0);
    const [inset, setInset] = useState(0);

    useEffect(() => {
        if (Platform.OS !== "ios") {
            return;
        }

        let active = true;

        const apply = (event: KeyboardEvent, next: number) => {
            if (!active || insetRef.current === next) return;
            insetRef.current = next;
            // Move with the keyboard, as KeyboardAvoidingView does.
            const { duration, easing } = event;
            if (duration && easing) {
                LayoutAnimation.configureNext({
                    duration: Math.max(duration, 10),
                    update: {
                        duration: Math.max(duration, 10),
                        type: LayoutAnimation.Types[easing] ?? "keyboard",
                    },
                });
            }
            setInset(next);
        };

        const handleFrameChange = (event: KeyboardEvent) => {
            const keyboardTop = event.endCoordinates.screenY;
            // With Prefer Cross-Fade Transitions, iOS reports the keyboard at
            // y = 0; KeyboardAvoidingView adds no padding then, and neither do we.
            if (keyboardTop <= 0) {
                apply(event, 0);
                return;
            }
            const view = ref.current;
            if (!view) return;
            view.measureInWindow((_x, y, _width, height) => {
                apply(event, Math.max(0, Math.round(y + height - keyboardTop)));
            });
        };

        const handleHide = (event: KeyboardEvent) => apply(event, 0);

        const subscriptions = [
            Keyboard.addListener("keyboardWillChangeFrame", handleFrameChange),
            Keyboard.addListener("keyboardWillHide", handleHide),
        ];

        return () => {
            active = false;
            subscriptions.forEach((subscription) => subscription.remove());
        };
    }, []);

    return { ref, inset };
}
