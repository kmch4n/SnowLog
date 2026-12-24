// Every text and background pair the UI uses keeps WCAG AA contrast in both
// appearances. A token changed for looks in one of them must not cost legibility.

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-palette-test-"));

test.after(() => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3 }));

execFileSync(
    process.execPath,
    [
        path.join(root, "node_modules", "typescript", "bin", "tsc"),
        "src/constants/palette.ts",
        "--outDir", outDir,
        "--target", "ES2020",
        "--module", "commonjs",
    ],
    { cwd: root, stdio: "inherit" }
);

const { DARK_PALETTE, LIGHT_PALETTE } = require(path.join(outDir, "palette.js"));

function luminance(hex) {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
}

/** Text at normal sizes: 4.5:1 */
const TEXT_PAIRS = [
    ...["canvas", "surface", "fill"].flatMap((bg) => [
        ["ink", bg],
        ["inkSecondary", bg],
        ["inkTertiary", bg],
    ]),
    ["ink", "fillStrong"],
    ["ink", "accentSoft"],
    ["inkSecondary", "accentSoft"],
    ["accent", "canvas"],
    ["accent", "surface"],
    ["accent", "accentSoft"],
    ["onAccent", "accent"],
    ["onAccent", "danger"],
    ["danger", "canvas"],
    ["danger", "surface"],
    ["danger", "dangerSoft"],
    ["danger", "accentSoft"],
    ["success", "surface"],
    ["techniqueText", "techniqueBg"],
    ["skierText", "skierBg"],
    ["customText", "customBg"],
];

/** Large bold figures, icons and marks: 3:1 */
const GRAPHIC_PAIRS = [
    ["alpenglow", "canvas"],
    ["gold", "surface"],
    ["gold", "fill"],
    ["accent", "fill"],
];

for (const [name, palette] of [["light", LIGHT_PALETTE], ["dark", DARK_PALETTE]]) {
    test(`${name}: every token is a six-digit hex colour`, () => {
        for (const [token, value] of Object.entries(palette)) {
            assert.match(value, /^#[0-9A-F]{6}$/, token);
        }
    });

    test(`${name}: text and marks keep enough contrast`, () => {
        const failures = [];
        for (const [pairs, minimum] of [[TEXT_PAIRS, 4.5], [GRAPHIC_PAIRS, 3]]) {
            for (const [foreground, background] of pairs) {
                const ratio = contrast(palette[foreground], palette[background]);
                if (ratio < minimum) {
                    failures.push(`${foreground} on ${background}: ${ratio.toFixed(2)} < ${minimum}`);
                }
            }
        }
        assert.deepEqual(failures, []);
    });

    test(`${name}: the heatmap steps get steadily further from the empty cell`, () => {
        const steps = [palette.heat1, palette.heat2, palette.accent];
        const ratios = steps.map((step) => contrast(step, palette.fill));
        assert.ok(ratios[0] > 1.15, `the first step is visible (${ratios[0].toFixed(2)})`);
        assert.deepEqual(ratios, [...ratios].sort((a, b) => a - b));
    });
}

test("both appearances define the same tokens", () => {
    assert.deepEqual(Object.keys(DARK_PALETTE).sort(), Object.keys(LIGHT_PALETTE).sort());
});
