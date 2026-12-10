// buildBulkImportGpsGroups (src/utils/bulkImportGpsGroups.ts): how a batch import's
// GPS detections become the groups GpsConfirmationDialog offers.
//
// The same-day rule is the one that can mislabel videos: a group may fill other
// unassigned videos of a local day only when that day produced a single detected
// resort. Days are local (Asia/Tokyo here), so the clock is pinned before any Date.

process.env.TZ = "Asia/Tokyo";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-bulk-gps-groups-"));
test.after(() => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3 }));
execFileSync(
    process.execPath,
    [
        path.join(root, "node_modules", "typescript", "bin", "tsc"),
        "src/utils/bulkImportGpsGroups.ts",
        "--outDir", outDir, "--rootDir", "src", "--target", "ES2020", "--module", "commonjs", "--skipLibCheck",
    ],
    { cwd: root, stdio: "inherit" }
);
const { buildBulkImportGpsGroups } = require(path.join(outDir, "utils", "bulkImportGpsGroups.js"));

/** Unix seconds for a Tokyo wall-clock time. */
const jst = (iso) => Math.floor(new Date(`${iso}+09:00`).getTime() / 1000);

function success(videoId, resort, distance, capturedAt) {
    return {
        assetId: `asset-${videoId}`,
        filename: `${videoId}.mov`,
        status: "success",
        videoId,
        capturedAt,
        detectedResort: resort,
        detectedResortDistance: distance,
    };
}

/** A lookup fake that records its calls and returns one id per eligible time. */
function recordingLookup() {
    const calls = [];
    const lookup = async (capturedAtValues, excludeVideoIds) => {
        calls.push({ capturedAtValues: [...capturedAtValues], excludeVideoIds: [...excludeVideoIds] });
        return capturedAtValues.map((value) => `same-day-${value}`);
    };
    return { calls, lookup };
}

test("only successful items with a detected resort are grouped, all confirmed by default", async () => {
    const { lookup } = recordingLookup();
    const groups = await buildBulkImportGpsGroups(
        [
            success("v1", "白馬八方尾根スキー場", 2.3, jst("2026-01-10T10:00")),
            { ...success("v2", "白馬八方尾根スキー場", 1.0, jst("2026-01-10T11:00")), status: "error" },
            { assetId: "a3", filename: "3.mov", status: "skipped" },
            { ...success("v4", undefined, undefined, jst("2026-01-10T12:00")) },
            { ...success(undefined, "ニセコ", 1.0, jst("2026-01-10T12:00")) },
        ],
        lookup
    );

    assert.deepEqual(groups, [
        {
            resortName: "白馬八方尾根スキー場",
            distanceKm: 2.3,
            videoIds: ["v1"],
            sameDayUnassignedVideoIds: [`same-day-${jst("2026-01-10T10:00")}`],
            confirmed: true,
        },
    ]);
});

test("a group shows its nearest distance, not the first item's", async () => {
    const { lookup } = recordingLookup();
    const [group] = await buildBulkImportGpsGroups(
        [
            success("v1", "蔵王", 4.8, jst("2026-01-10T10:00")),
            success("v2", "蔵王", 1.2, jst("2026-01-10T11:00")),
            success("v3", "蔵王", 3.0, jst("2026-01-10T12:00")),
        ],
        lookup
    );

    assert.equal(group.distanceKm, 1.2);
    assert.deepEqual(group.videoIds, ["v1", "v2", "v3"]);
});

test("a day with two detected resorts fills no unassigned videos; single-resort days still do", async () => {
    const { calls, lookup } = recordingLookup();
    const groups = await buildBulkImportGpsGroups(
        [
            success("v1", "白馬八方尾根スキー場", 2.0, jst("2026-01-10T10:00")),
            success("v2", "Hakuba47", 2.5, jst("2026-01-10T14:00")),
            // 08:00 in Tokyo is still Jan 10 in UTC, the day with two resorts.
            success("v3", "白馬八方尾根スキー場", 2.0, jst("2026-01-11T08:00")),
        ],
        lookup
    );

    assert.deepEqual(
        calls.map((call) => call.capturedAtValues),
        [[jst("2026-01-11T08:00")], []],
        "Jan 10 had two resorts, so only Jan 11 is eligible"
    );
    assert.deepEqual(groups.map((group) => group.resortName), ["白馬八方尾根スキー場", "Hakuba47"]);
    assert.deepEqual(groups[1].sameDayUnassignedVideoIds, []);
});

test("days are local: two resorts at 00:30 and 23:30 Tokyo share a day although UTC splits it", async () => {
    const { calls, lookup } = recordingLookup();
    await buildBulkImportGpsGroups(
        [
            success("v1", "白馬八方尾根スキー場", 2.0, jst("2026-01-10T00:30")),
            success("v2", "Hakuba47", 2.5, jst("2026-01-10T23:30")),
        ],
        lookup
    );

    assert.deepEqual(calls.map((call) => call.capturedAtValues), [[], []]);
});

test("the lookup excludes every video detected in this batch, across groups", async () => {
    const { calls, lookup } = recordingLookup();
    await buildBulkImportGpsGroups(
        [
            success("v1", "白馬八方尾根スキー場", 2.0, jst("2026-01-10T10:00")),
            success("v2", "蔵王", 1.0, jst("2026-01-11T10:00")),
            { ...success("v3", "蔵王", 1.0, jst("2026-01-12T10:00")), capturedAt: undefined },
        ],
        lookup
    );

    for (const call of calls) assert.deepEqual(call.excludeVideoIds, ["v1", "v2", "v3"]);
    assert.deepEqual(calls[1].capturedAtValues, [jst("2026-01-11T10:00")], "no time, no same-day lookup for v3");
});

test("no detections, no groups and no lookups", async () => {
    const { calls, lookup } = recordingLookup();
    assert.deepEqual(await buildBulkImportGpsGroups([], lookup), []);
    assert.equal(calls.length, 0);
});
