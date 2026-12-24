// The resort field, driven through its own props as a form uses it.
//
// Pinned here: a name shown with the check mark is reported without leaving the field
// (#106), and typing shows suggestions again after a pick (#112).

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness, findElements, textOf } = require("./helpers/hookHarness.cjs");

const NAEBA = "苗場スキー場";
const NOZAWA = "野沢温泉スキー場";

function mountField(initialValue = null) {
    const harness = createHookHarness({
        stubs: {
            "react-native": {
                ScrollView: "ScrollView",
                StyleSheet: { create: (styles) => styles },
                Text: "Text",
                TextInput: "TextInput",
                TouchableOpacity: "TouchableOpacity",
                View: "View",
            },
            "expo-router": { useFocusEffect: () => {} },
            "@/i18n/useTranslation": { useTranslation: () => ({ t: String }) },
            "@/database/repositories/favoriteResortRepository": { getFavoriteResorts: async () => [] },
            "@/components/ui/Icon": { Icon: "Icon" },
        },
    });
    const { SkiResortSearch } = harness.load("components/SkiResortSearch.tsx");
    const reported = [];
    let setValue;
    const form = harness.mount(() => {
        const [value, set] = harness.react.useState(initialValue);
        setValue = set;
        return {
            value,
            tree: SkiResortSearch({
                value,
                onSelect: (name) => {
                    reported.push(name);
                    set(name);
                },
            }),
        };
    });
    const input = () => findElements(form.current.tree, (node) => node.type === "TextInput")[0].props;
    const buttons = () => findElements(form.current.tree, (node) => node.type === "TouchableOpacity");
    return {
        reported,
        value: () => form.current.value,
        text: () => input().value,
        focus: () => input().onFocus(),
        blur: async () => {
            input().onBlur();
            await new Promise((resolve) => setTimeout(resolve, 220));
        },
        type: (text) => input().onChangeText(text),
        press: (name) => buttons().find((node) => textOf(node).includes(name)).props.onPress(),
        clear: () =>
            buttons().find((node) => node.props.accessibilityLabel === "a11y.clearResort").props.onPress(),
        offers: (name) => buttons().some((node) => textOf(node).includes(name)),
        setFromParent: (name) => setValue(name),
    };
}

test("a typed catalog name is the value before the field loses focus", () => {
    const field = mountField();
    field.focus();
    field.type("苗場");
    assert.equal(field.value(), null);
    field.type(NAEBA);
    assert.equal(field.value(), NAEBA);
    assert.deepEqual(field.reported, [NAEBA]);
});

test("typing past a name returns to the earlier value and keeps the text", async () => {
    const field = mountField(NOZAWA);
    field.focus();
    field.type(NAEBA);
    field.type(`${NAEBA}の`);
    assert.equal(field.value(), NOZAWA);
    assert.equal(field.text(), `${NAEBA}の`);
    await field.blur();
    assert.equal(field.text(), NOZAWA);
});

test("suggestions come back when typing after a pick", () => {
    const field = mountField();
    field.focus();
    field.type("苗場");
    field.press(NAEBA);
    assert.equal(field.value(), NAEBA);
    assert.equal(field.offers(NAEBA), false, "the list closes after a pick");
    field.clear();
    assert.equal(field.value(), null);
    field.type("野沢");
    assert.equal(field.offers(NOZAWA), true);
    field.press(NOZAWA);
    assert.equal(field.value(), NOZAWA);
});

test("text that matches nothing goes back to the value on blur", async () => {
    const field = mountField(NAEBA);
    field.focus();
    field.type("苗");
    assert.equal(field.value(), NAEBA);
    await field.blur();
    assert.equal(field.text(), NAEBA);
    assert.deepEqual(field.reported, []);
});

test("emptying the field clears the value for good", async () => {
    const field = mountField(NAEBA);
    field.focus();
    field.type("");
    assert.equal(field.value(), null);
    field.type("野");
    await field.blur();
    assert.equal(field.value(), null);
    assert.equal(field.text(), "");
});

test("a value set by the parent replaces the text", async () => {
    const field = mountField(NAEBA);
    field.focus();
    field.type("野");
    field.setFromParent(null);
    assert.equal(field.text(), "");
    await field.blur();
    assert.equal(field.value(), null);
});
