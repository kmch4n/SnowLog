// followCaptureDate (src/utils/defaultTitle.ts): which titles move with an edited
// capture date (#93). A wrong "yes" overwrites text the user typed, so most cases
// are titles that must stay.

process.env.TZ = "Asia/Tokyo";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-default-title-"));
test.after(() => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3 }));
execFileSync(
    process.execPath,
    [
        path.join(root, "node_modules", "typescript", "bin", "tsc"),
        "src/utils/defaultTitle.ts",
        "--outDir", outDir, "--rootDir", "src", "--target", "ES2020", "--module", "commonjs", "--skipLibCheck",
    ],
    { cwd: root, stdio: "inherit" }
);
const { buildDefaultTitle, followCaptureDate } = require(path.join(outDir, "utils", "defaultTitle.js"));

const seconds = (iso) => Math.floor(new Date(`${iso}+09:00`).getTime() / 1000);
const OLD = seconds("2026-11-07T10:15:20");
const NEW = seconds("2026-01-11T14:30:00");

test("a default title moves to the new date in the language it was written in", () => {
    for (const locale of ["ja", "en"]) {
        const from = buildDefaultTitle(OLD, locale);
        assert.deepEqual(followCaptureDate(from, OLD, NEW), { from, to: buildDefaultTitle(NEW, locale) });
    }
    assert.match(buildDefaultTitle(NEW, "ja"), /2026年1月11日/);
    assert.match(buildDefaultTitle(NEW, "en"), /January 11, 2026/);
});

test("the space before AM/PM does not matter, and `from` stays the stored text", () => {
    const title = buildDefaultTitle(OLD, "en");
    for (const space of [" ", "\u202f"]) {
        const stored = title.replace(/\s(?=[AP]M$)/u, space);
        assert.match(stored, /[AP]M$/);
        const change = followCaptureDate(stored, OLD, NEW);
        assert.equal(change?.from, stored);
        assert.equal(change?.to, buildDefaultTitle(NEW, "en"));
    }
});

test("titles the user wrote stay", () => {
    const base = buildDefaultTitle(OLD, "ja");
    for (const title of [
        null,
        "",
        "Powder day",
        `${base} コブ`,
        `朝 ${base}`,
        // A full-width space is something only the user types
        base.replace(" ", "\u3000"),
        // The default title of some other moment
        buildDefaultTitle(OLD + 60, "ja"),
        buildDefaultTitle(NEW, "ja"),
        // What the same moment reads as in another time zone
        buildDefaultTitle(OLD - 9 * 3600, "ja"),
    ]) {
        assert.equal(followCaptureDate(title, OLD, NEW), null, String(title));
    }
});

test("a change of seconds only leaves the title alone", () => {
    assert.equal(followCaptureDate(buildDefaultTitle(OLD, "ja"), OLD, OLD + 5), null);
});
