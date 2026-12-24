// The layout audit must catch each kind of broken layout and stay quiet on a sound
// screen. The hierarchies have the shape `maestro hierarchy` prints for the simulator.

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { SCREEN_MARKERS, auditHierarchy, auditDirectory } = require("../uiLayoutAudit.cjs");

const script = path.resolve(__dirname, "..", "uiLayoutAudit.cjs");

function node(label, [left, top, right, bottom], { id = "", children = [] } = {}) {
    return {
        attributes: {
            accessibilityText: label,
            text: "",
            hintText: "",
            "resource-id": id,
            bounds: `[${left},${top}][${right},${bottom}]`,
        },
        children,
    };
}

/** A screen with a navigation bar, a tab bar, a status bar and the given content. */
function screenWith(...content) {
    return node("", [0, 0, 0, 0], {
        children: [
            node("SnowLog", [0, 0, 402, 874], {
                children: [
                    node("", [0, 62, 402, 116], {
                        id: "ホーム",
                        children: [node("ホーム", [177, 73, 225, 94])],
                    }),
                    ...content,
                    node("垂直スクロールバー, 2ページ", [369, 100, 399, 791]),
                    node("タブバー", [0, 791, 402, 874], {
                        children: [node("設定", [303, 795, 377, 849])],
                    }),
                ],
            }),
            node("9:41", [56, 22, 91, 42]),
        ],
    });
}

const rules = (root) => auditHierarchy(root).map((problem) => problem.rule);

test("a sound screen has no problems, including content under the bars", () => {
    const root = screenWith(
        node("2026年11月7日", [0, 0, 402, 474], { id: "video-card" }),
        node("山形蔵王温泉スキー場", [20, 490, 382, 514]),
        node("2026年11月3日", [16, 700, 195, 860], { id: "video-card" })
    );
    assert.deepEqual(auditHierarchy(root), []);
});

test("text drawn over other text is reported once", () => {
    const root = screenWith(
        node("動画数", [20, 300, 120, 330]),
        node("滑走日数", [60, 305, 160, 335])
    );
    const problems = auditHierarchy(root);
    assert.deepEqual(problems.map((problem) => problem.rule), ["overlap"]);
    assert.match(problems[0].message, /動画数.*滑走日数/);
});

test("touching neighbours and a parent around its child do not overlap", () => {
    const root = screenWith(
        node("今月", [16, 200, 68, 236]),
        node("先月", [68, 200, 120, 236]),
        node("17件", [16, 274, 386, 289], { children: [node("17件", [16, 274, 386, 289])] })
    );
    assert.deepEqual(rules(root), []);
});

test("an element past the screen edge is reported unless it scrolls sideways", () => {
    const wide = node("ニセコマウンテンリゾート", [20, 300, 470, 330]);
    assert.deepEqual(rules(screenWith(wide)), ["off-screen"]);
    assert.deepEqual(rules(screenWith(node("", [0, 300, 900, 330], { children: [wide] }))), []);
});

test("collapsed text, a small control and an error screen are reported", () => {
    assert.deepEqual(rules(screenWith(node("メモ", [20, 300, 20, 330]))), ["collapsed"]);
    assert.deepEqual(rules(screenWith(node("追加", [327, 400, 360, 420], { id: "tag-add-button" }))), [
        "small-control",
    ]);
    assert.deepEqual(rules(screenWith(node("問題が発生しました", [20, 300, 380, 330]))), ["error-screen"]);
});

test("a prompt or another screen in place of the intended one is reported", () => {
    const home = screenWith(node("2026年11月7日", [0, 0, 402, 474], { id: "video-card" }));
    assert.deepEqual(auditHierarchy(home, SCREEN_MARKERS["01_home"]), []);
    // Its name on the tab bar does not make it the Settings screen
    for (const name of Object.keys(SCREEN_MARKERS).filter((key) => key !== "01_home")) {
        assert.deepEqual(auditHierarchy(home, SCREEN_MARKERS[name]).map((p) => p.rule), ["wrong-screen"], name);
    }
});

test("every gallery screen has a marker", () => {
    const gallery = fs.readFileSync(path.resolve(__dirname, "..", "uiGallery.sh"), "utf8");
    const names = [...gallery.matchAll(/^ {4}"(\d\d_\w+) \//gm)].map((match) => match[1]);
    assert.equal(names.length, 12);
    assert.deepEqual(names, Object.keys(SCREEN_MARKERS));
});

test("UIKit's dimming behind the bars is not an element of the screen", () => {
    assert.deepEqual(rules(screenWith(
        node("", [-120, -166, 522, 166], { id: "AdditionalDimmingOverlay" }),
        node("動画数", [20, 300, 120, 330])
    )), []);
});

test("a screen that rendered nothing is reported", () => {
    const root = node("", [0, 0, 0, 0], { children: [node("SnowLog", [0, 0, 402, 874])] });
    assert.deepEqual(rules(root), ["empty"]);
    assert.deepEqual(rules({ attributes: {}, children: [] }), ["empty"]);
});

test("the command audits every variant and fails on problems, no screens and bad files", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-ui-audit-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const run = () => spawnSync(process.execPath, [script, dir, "--out", path.join(dir, "result.txt")], { encoding: "utf8" });

    assert.equal(run().status, 1, "an empty gallery is not a pass");

    fs.mkdirSync(path.join(dir, "light"));
    const file = path.join(dir, "light", "01_home.json");
    fs.writeFileSync(file, JSON.stringify(screenWith(node("動画", [20, 300, 380, 530], { id: "video-card" }))));
    const passed = run();
    assert.equal(passed.status, 0, passed.stdout);
    assert.deepEqual(auditDirectory(dir).screens, ["light/01_home"]);

    fs.writeFileSync(file, "not json");
    const failed = run();
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /light\/01_home: unreadable/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "result.txt"), "utf8")).problems.length, 1);
});
