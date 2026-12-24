// The Home grid, the captions on its cards and the dashboard ridgeline: pure
// functions that decide what is shown where.

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

process.env.TZ = "Asia/Tokyo";

const root = path.resolve(__dirname, "..", "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-library-layout-test-"));

test.after(() => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3 }));

execFileSync(
    process.execPath,
    [
        path.join(root, "node_modules", "typescript", "bin", "tsc"),
        "src/utils/libraryRows.ts",
        "src/utils/videoCaption.ts",
        "src/utils/seasonRidge.ts",
        "--outDir", outDir,
        "--rootDir", "src",
        "--target", "ES2020",
        "--module", "commonjs",
        "--skipLibCheck",
    ],
    { cwd: root, stdio: "inherit" }
);

const load = (name) => require(path.join(outDir, "utils", `${name}.js`));
const { buildLibraryRows, buildVideoSections, UNSET_RESORT_SENTINEL } = load("libraryRows");
const { buildVideoCaption, formatMonthDayDigits, hasOwnTitle } = load("videoCaption");
const { buildSeasonRidge, PARTS_PER_MONTH } = load("seasonRidge");
const { buildSeason, formatDateTime } = load("dateUtils");

const at = (year, month, day, hour = 10, minute = 15) =>
    Math.floor(new Date(year, month - 1, day, hour, minute).getTime() / 1000);

let nextId = 0;
function video(resort, capturedAt, overrides = {}) {
    nextId += 1;
    return {
        id: `v${nextId}`,
        skiResortName: resort,
        capturedAt,
        title: null,
        filename: "IMG_0001.MOV",
        techniques: [],
        tags: [],
        ...overrides,
    };
}

function sectionOf(title, count) {
    return { title, videos: Array.from({ length: count }, (_, i) => video(title, 1000 - i)) };
}

const idsIn = (rows) =>
    rows.flatMap((row) => (row.kind === "pair" ? row.videos : row.video ? [row.video] : []))
        .map((v) => v.id);

test("every video appears exactly once, in order, whatever the section sizes", () => {
    for (let first = 1; first <= 5; first++) {
        for (let second = 0; second <= 4; second++) {
            const sections = [sectionOf("A", first), sectionOf("B", second)].filter((s) => s.videos.length);
            const expected = sections.flatMap((s) => s.videos.map((v) => v.id));
            for (const mode of ["grid", "list"]) {
                const rows = buildLibraryRows(sections, mode);
                assert.deepEqual(idsIn(rows), expected, `${first}+${second} ${mode}`);
                assert.equal(new Set(rows.map((row) => row.key)).size, rows.length, "row keys are unique");
            }
        }
    }
});

test("the grid opens with the hero in place of the first header and leaves no holes", () => {
    const kinds = (a, b) =>
        buildLibraryRows([sectionOf("A", a), sectionOf("B", b)], "grid").map((row) => row.kind);
    assert.deepEqual(kinds(3, 2), ["hero", "pair", "header", "pair"]);
    assert.deepEqual(kinds(4, 3), ["hero", "pair", "wide", "header", "wide", "pair"]);
    assert.deepEqual(buildLibraryRows([], "grid"), []);
});

test("the list has a header per section with its count", () => {
    const rows = buildLibraryRows([sectionOf("A", 2), sectionOf("B", 1)], "list");
    assert.deepEqual(rows.map((row) => row.kind), ["header", "item", "item", "header", "item"]);
    assert.deepEqual(rows.filter((row) => row.kind === "header").map((row) => row.count), [2, 1]);
});

test("sections follow the sort order and the unset bucket ends the resort order", () => {
    const videos = [video("B", 400), video(null, 300), video("A", 200), video("B", 100)];
    const titles = (order) => buildVideoSections(videos, order).map((section) => section.title);
    assert.deepEqual(titles("newest"), ["B", UNSET_RESORT_SENTINEL, "A"]);
    assert.deepEqual(titles("oldest"), ["B", "A", UNSET_RESORT_SENTINEL]);
    assert.deepEqual(titles("resort"), ["A", "B", UNSET_RESORT_SENTINEL]);
    assert.deepEqual(buildVideoSections(videos, "oldest")[0].videos.map((v) => v.capturedAt), [100, 400]);
});

test("a caption leads with the user's title, otherwise with the date", () => {
    const capturedAt = at(2026, 11, 7);
    const plain = buildVideoCaption(video("A", capturedAt, { techniques: ["大回り"] }), "ja");
    assert.equal(plain.primary, "2026年11月7日");
    assert.deepEqual(plain.details, ["10:15", "大回り"]);

    const named = buildVideoCaption(video("A", capturedAt, { title: " 検定練習 " }), "ja");
    assert.equal(named.primary, "検定練習");
    assert.deepEqual(named.details, ["2026年11月7日"]);
});

test("the automatic title is not the user's, in either language", () => {
    const capturedAt = at(2026, 11, 7);
    for (const locale of ["ja", "en"]) {
        const automatic = { title: formatDateTime(capturedAt, locale), capturedAt };
        assert.equal(hasOwnTitle(automatic), false, automatic.title);
    }
    assert.equal(hasOwnTitle({ title: "  ", capturedAt }), false);
    assert.equal(hasOwnTitle({ title: "2026年11月7日 朝", capturedAt }), true);
    // The user moved the capture date, so the old automatic title is all there is.
    assert.equal(hasOwnTitle({ title: formatDateTime(capturedAt, "ja"), capturedAt: capturedAt + 86400 }), true);
});

test("the hero's date is digits only, for a face without letters", () => {
    assert.equal(formatMonthDayDigits(at(2026, 1, 9)), "1/9");
    assert.match(formatMonthDayDigits(at(2026, 12, 31)), /^[0-9/]+$/);
});

test("the ridgeline puts each day in its quarter-month and marks the first peak", () => {
    const season = buildSeason(2025); // 1 Oct 2025 – 30 Sep 2026
    const ridge = buildSeasonRidge(
        [
            { dateKey: "2025-10-01", count: 1 },
            { dateKey: "2025-12-07", count: 2 },
            { dateKey: "2025-12-08", count: 3 },
            { dateKey: "2025-12-31", count: 4 },
            { dateKey: "2026-09-30", count: 4 },
            { dateKey: "2024-12-31", count: 99 },
        ],
        season
    );
    assert.equal(ridge.counts.length, 12 * PARTS_PER_MONTH);
    assert.equal(ridge.counts[0], 1);
    assert.deepEqual(ridge.counts.slice(8, 12), [2, 3, 0, 4]);
    assert.equal(ridge.counts[47], 4);
    assert.equal(ridge.max, 4);
    assert.equal(ridge.peakIndex, 11);
    assert.equal(Math.max(...ridge.silhouette), 1);
});

test("a season without videos draws a flat ridgeline without NaN", () => {
    const ridge = buildSeasonRidge([], buildSeason(2025));
    assert.equal(ridge.peakIndex, null);
    assert.ok(ridge.silhouette.every((value) => value === 0));
});
