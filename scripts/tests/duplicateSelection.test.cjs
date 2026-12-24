// Which duplicate candidates are marked for deletion (#110). The choice used to live in
// each group's card and fell back to "keep the newest" on every reload, which marked
// the video the user had chosen to keep.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness } = require("./helpers/hookHarness.cjs");

const { chooseMarkedVideoIds, getMarkedVideoIds } = createHookHarness({ stubs: {} }).load(
    "utils/duplicateSelection.ts"
);
const marked = (ids, choices) => [...getMarkedVideoIds(ids, choices)];

test("an untouched group keeps the newest video", () => {
    assert.deepEqual(marked(["new", "mid", "old"], new Map()), ["mid", "old"]);
});

test("a choice survives a rebuilt group and choices in other groups", () => {
    let choices = chooseMarkedVideoIds(["a-new", "a-old"], new Set(["a-new"]), new Map());
    choices = chooseMarkedVideoIds(["b-new", "b-old"], new Set(["b-new"]), choices);
    assert.deepEqual(marked(["a-new", "a-old"], choices), ["a-new"]);
    assert.deepEqual(marked(["b-new", "b-old"], choices), ["b-new"]);
});

test("deleting one of three does not mark a kept video", () => {
    // The user keeps "new" and "old" and deletes "mid"; the rest becomes a new group.
    const choices = chooseMarkedVideoIds(["new", "mid", "old"], new Set(["mid"]), new Map());
    assert.deepEqual(marked(["new", "old"], choices), []);
});

test("a video that joins a touched group is kept", () => {
    const choices = chooseMarkedVideoIds(["new", "old"], new Set(["new"]), new Map());
    assert.deepEqual(marked(["latest", "new", "old"], choices), ["new"]);
});
