import type {
    NativeStackHeaderItem,
    NativeStackHeaderItemMenuAction,
    NativeStackHeaderItemMenuSubmenu,
    NativeStackNavigationOptions,
} from "@react-navigation/native-stack";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";

import { Colors } from "@/constants/colors";
import { IconNames } from "@/constants/icons";
import { MIN_TOUCH } from "@/constants/theme";
import { Icon, type IconName } from "./Icon";

export interface HeaderMenuAction {
    label: string;
    icon?: IconName;
    isOn?: boolean;
    destructive?: boolean;
    onPress: () => void;
}

/** Actions separated by a divider, with an optional caption. */
export interface HeaderMenuSection {
    title?: string;
    actions: HeaderMenuAction[];
}

export type HeaderAction = {
    key: string;
    label: string;
    icon: IconName;
    fallback: string;
    /** Icon colour; the bar's own tint when omitted */
    color?: string;
    testID?: string;
} & (
    | { kind: "button"; onPress: () => void }
    | { kind: "menu"; cancelLabel: string; sections: HeaderMenuSection[] }
);

function toNativeSubmenu(section: HeaderMenuSection): NativeStackHeaderItemMenuSubmenu {
    return {
        type: "submenu",
        label: section.title ?? "",
        inline: true,
        items: section.actions.map(
            (action): NativeStackHeaderItemMenuAction => ({
                type: "action",
                label: action.label,
                icon: action.icon ? { type: "sfSymbol", name: action.icon.ios } : undefined,
                state: action.isOn ? "on" : "off",
                destructive: action.destructive,
                onPress: action.onPress,
            })
        ),
    };
}

function toNativeItem(action: HeaderAction): NativeStackHeaderItem {
    if (action.kind === "menu") {
        return {
            type: "menu",
            label: "",
            icon: { type: "sfSymbol", name: action.icon.ios },
            accessibilityLabel: action.label,
            tintColor: action.color,
            identifier: action.key,
            menu: { multiselectable: true, items: action.sections.map(toNativeSubmenu) },
        };
    }
    // A button with a testID is a custom view: UIBarButtonItem exposes no
    // accessibility identifier, and the simulator flows find buttons by it.
    if (action.testID) {
        return { type: "custom", element: <HeaderButton action={action} /> };
    }
    return {
        type: "button",
        label: "",
        icon: { type: "sfSymbol", name: action.icon.ios },
        accessibilityLabel: action.label,
        tintColor: action.color,
        identifier: action.key,
        onPress: action.onPress,
    };
}

/** Menus have no equivalent outside iOS; every choice goes into one alert. */
function openAlertMenu(action: Extract<HeaderAction, { kind: "menu" }>): void {
    Alert.alert(action.label, undefined, [
        ...action.sections.flatMap((section) =>
            section.actions.map((item) => ({
                text: item.isOn ? `✓ ${item.label}` : item.label,
                style: item.destructive ? ("destructive" as const) : ("default" as const),
                onPress: item.onPress,
            }))
        ),
        { text: action.cancelLabel, style: "cancel" as const },
    ]);
}

function HeaderButton({ action }: { action: HeaderAction }) {
    return (
        <Pressable
            testID={action.testID}
            onPress={action.kind === "menu" ? () => openAlertMenu(action) : action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            hitSlop={4}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
            <Icon
                name={action.icon}
                size={20}
                weight="medium"
                color={action.color ?? Colors.ink}
                fallback={action.fallback}
            />
        </Pressable>
    );
}

/** Navigation options for the trailing bar buttons: native items on iOS, plain buttons elsewhere. */
export function headerActionOptions(actions: HeaderAction[]): NativeStackNavigationOptions {
    if (Platform.OS === "ios") {
        return { unstable_headerRightItems: () => actions.map(toNativeItem) };
    }
    return {
        headerRight: () => (
            <View style={styles.row}>
                {actions.map((action) => (
                    <HeaderButton key={action.key} action={action} />
                ))}
            </View>
        ),
    };
}

/** A close button at the leading edge of a modal's bar. */
export function headerCloseOptions(label: string, onPress: () => void): NativeStackNavigationOptions {
    const action: HeaderAction = {
        kind: "button",
        key: "close",
        label,
        icon: IconNames.xmark,
        fallback: "×",
        onPress,
    };
    if (Platform.OS === "ios") {
        return { unstable_headerLeftItems: () => [toNativeItem(action)] };
    }
    return { headerLeft: () => <HeaderButton action={action} /> };
}

/** Removes every leading bar button, so the screen cannot be left from the bar. */
export function headerWithoutLeading(): NativeStackNavigationOptions {
    if (Platform.OS === "ios") return { unstable_headerLeftItems: () => [] };
    return { headerLeft: () => null };
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        paddingRight: 8,
    },
    button: {
        // iOS 26 draws a 44 pt glass capsule around the view; 36 keeps it circular
        width: Platform.OS === "ios" ? 36 : MIN_TOUCH,
        height: Platform.OS === "ios" ? 36 : MIN_TOUCH,
        alignItems: "center",
        justifyContent: "center",
    },
    buttonPressed: {
        opacity: 0.5,
    },
});
