// The diary editor when the database refuses (#113), and the card of an entry that holds
// only optional fields (#114).

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness, findElements, textOf } = require("./helpers/hookHarness.cjs");

const EMPTY = {
    id: "1", dateKey: "2026-12-20", skiResortName: null, weather: null, snowCondition: null,
    impressions: "", temperature: null, companions: null, fatigueLevel: null, expenses: null,
    numberOfRuns: null, createdAt: 0, updatedAt: 0,
};
const alerts = [];
const harness = createHookHarness({
    stubs: {
        "react-native": {
            Alert: { alert: (title, _body, buttons) => alerts.push({ title, buttons }) },
            KeyboardAvoidingView: "KeyboardAvoidingView",
            Modal: "Modal",
            Platform: { OS: "ios" },
            ScrollView: "ScrollView",
            StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
            Text: "Text",
            TextInput: "TextInput",
            TouchableOpacity: "TouchableOpacity",
            View: "View",
        },
        "react-native-reanimated": {
            __esModule: true,
            default: { View: "Animated.View" },
            FadeIn: { duration: () => null },
            FadeOut: { duration: () => null },
        },
        "@/i18n/useTranslation": { useTranslation: () => ({ t: String, locale: "ja" }) },
        "@/services/hapticsService": { hapticError: () => {} },
        "@/utils/dateUtils": { formatDate: String },
        "@/components/DiaryOptionChips": { DiaryOptionChips: "DiaryOptionChips" },
        "@/components/SkiResortSearch": { SkiResortSearch: "SkiResortSearch" },
        "@/components/ui/GlassSurface": { GlassSurface: "GlassSurface" },
        "@/components/ui/Icon": { Icon: "Icon" },
    },
});
const fail = async () => {
    throw new Error("database or disk is full");
};

function mountEditor(props) {
    alerts.length = 0;
    const { DiaryEditModal } = harness.load("components/DiaryEditModal.tsx");
    let closed = 0;
    const stable = {
        visible: true,
        dateKey: "2026-12-20",
        diary: null,
        onSave: async () => {},
        onDelete: async () => {},
        onClose: () => closed++,
        ...props,
    };
    const editor = harness.mount(() => DiaryEditModal(stable));
    return {
        write: (text) =>
            findElements(editor.current, (node) => node.type === "TextInput")[0].props.onChangeText(text),
        close: () => editor.current.props.onRequestClose(),
        closed: () => closed,
    };
}
const press = (alert, text) => alert.buttons.find((button) => button.text === text).onPress();
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test("a saved diary closes the editor", async () => {
    const saved = [];
    const editor = mountEditor({ onSave: async (entry) => saved.push(entry.impressions) });
    editor.write("powder");
    await editor.close();
    assert.deepEqual(saved, ["powder"]);
    assert.equal(editor.closed(), 1);
    assert.equal(alerts.length, 0);
});

test("a failed save keeps the editor open and offers a way out", async () => {
    const editor = mountEditor({ onSave: fail });
    editor.write("powder");
    await editor.close();
    assert.equal(editor.closed(), 0);
    assert.equal(alerts[0].title, "diary.saveFailed.title");
    press(alerts[0], "diary.saveFailed.discard");
    assert.equal(editor.closed(), 1);
});

test("a failed delete says so and keeps the editor open", async () => {
    const editor = mountEditor({ diary: EMPTY, onDelete: fail });
    await editor.close();
    press(alerts[0], "common.delete");
    await settle();
    assert.equal(alerts[1].title, "diary.deleteFailed.title");
    assert.equal(editor.closed(), 0);
});

test("the card shows something for every single-field diary", () => {
    const { DiaryCard } = harness.load("components/DiaryCard.tsx");
    const fields = {
        skiResortName: "苗場スキー場", weather: "sunny", snowCondition: '["powder"]', impressions: "fun",
        temperature: 0, companions: "friends", fatigueLevel: 1, expenses: 0, numberOfRuns: 14,
    };
    for (const [field, value] of Object.entries(fields)) {
        const card = harness.mount(() => DiaryCard({ diary: { ...EMPTY, [field]: value }, onPress() {} }));
        assert.notEqual(textOf(card.current).trim(), "", field);
    }
});
