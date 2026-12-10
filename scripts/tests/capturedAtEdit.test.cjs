// resolveEditedCapturedAt (src/utils/capturedAtEdit.ts): what Save on the detail
// screen's capture-date editor writes (#93). The lower bound is local midnight, so
// the clock is pinned to Asia/Tokyo before any Date is built.

process.env.TZ = "Asia/Tokyo";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-captured-at-edit-"));
test.after(() => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3 }));
execFileSync(
    process.execPath,
    [
        path.join(root, "node_modules", "typescript", "bin", "tsc"),
        "src/utils/capturedAtEdit.ts",
        "--outDir", outDir, "--rootDir", "src", "--target", "ES2020", "--module", "commonjs", "--skipLibCheck",
    ],
    { cwd: root, stdio: "inherit" }
);
const { earliestEditableCaptureDate, resolveEditedCapturedAt } = require(
    path.join(outDir, "utils", "capturedAtEdit.js")
);

/** A Date for a Tokyo wall-clock time. */
const jst = (iso) => new Date(`${iso}+09:00`);
const seconds = (date) => Math.floor(date.getTime() / 1000);

const CURRENT = seconds(jst("2026-01-11T08:00:30"));
const OPENED_AT_MS = jst("2026-12-10T12:00:00").getTime();

test("the earliest date is local midnight of 2000-01-01", () => {
    assert.equal(earliestEditableCaptureDate().getTime(), jst("2000-01-01T00:00:00").getTime());
});

test("a new date is written in whole seconds", () => {
    const picked = new Date(jst("2026-01-12T09:15:30").getTime() + 750);
    assert.deepEqual(resolveEditedCapturedAt(picked, CURRENT, OPENED_AT_MS), {
        kind: "changed",
        capturedAt: seconds(jst("2026-01-12T09:15:30")),
    });
});

test("saving the stored value writes nothing", () => {
    // The picker starts at the stored value; sub-second noise is not a change.
    const picked = new Date(CURRENT * 1000 + 400);
    assert.deepEqual(resolveEditedCapturedAt(picked, CURRENT, OPENED_AT_MS), { kind: "unchanged" });
});

test("the range is inclusive at both ends", () => {
    assert.equal(
        resolveEditedCapturedAt(jst("2000-01-01T00:00:00"), CURRENT, OPENED_AT_MS).kind,
        "changed"
    );
    assert.equal(
        resolveEditedCapturedAt(new Date(OPENED_AT_MS), CURRENT, OPENED_AT_MS).kind,
        "changed"
    );
});

test("dates outside the range are refused", () => {
    // One second before local midnight of 2000-01-01.
    assert.deepEqual(
        resolveEditedCapturedAt(jst("1999-12-31T23:59:59"), CURRENT, OPENED_AT_MS),
        { kind: "outOfRange" }
    );
    assert.deepEqual(
        resolveEditedCapturedAt(new Date(OPENED_AT_MS + 1000), CURRENT, OPENED_AT_MS),
        { kind: "outOfRange" }
    );
    assert.deepEqual(
        resolveEditedCapturedAt(new Date(Number.NaN), CURRENT, OPENED_AT_MS),
        { kind: "outOfRange" }
    );
});

test("an out-of-range stored value can be kept but not re-chosen", () => {
    // A row whose stored date is already in the future opens clamped; Save
    // without touching the picker must not be refused.
    const futureStored = seconds(new Date(OPENED_AT_MS + 86400 * 1000));
    assert.deepEqual(
        resolveEditedCapturedAt(new Date(futureStored * 1000), futureStored, OPENED_AT_MS),
        { kind: "unchanged" }
    );
});
