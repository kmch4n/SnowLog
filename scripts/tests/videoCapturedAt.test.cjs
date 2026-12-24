// The capture date the user sets on the detail screen (#93) against the startup
// repair, run through the real videoRepository on SQLite built from drizzle/. See
// helpers/repositoryHarness.cjs.
//
// The promise under test: once the user has chosen a date, no repair path may
// put the Photos date back, even one that differs by more than an hour, which is
// exactly what the full scan rewrites.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createRepositoryHarness } = require("./helpers/repositoryHarness.cjs");

const harness = createRepositoryHarness(
    ["src/database/repositories/videoRepository.ts"],
    { driver: "expo-sqlite" }
);
const {
    getVideosWithSuspiciousCapturedAt,
    setUserCapturedAt,
    updateVideoCapturedAt,
} = harness.load("database/repositories/videoRepository.js");

test.after(() => harness.cleanup());

const MIN_VALID = 946684800; // 2000-01-01 UTC, as in src/app/_layout.tsx
const IMPORTED_AT = 1765000000; // an import-time fallback the user corrects

// The rows are inserted without captured_at_manual, as every row written before
// migration 0010 was.
harness.sqlite.exec(`
    INSERT INTO videos
        (id, asset_id, filename, thumbnail_uri, captured_at, created_at, updated_at)
    VALUES
        ('auto','a1','1.mov','thumbnails/1.jpg',${IMPORTED_AT},1,1),
        ('user','a2','2.mov','thumbnails/2.jpg',${IMPORTED_AT},1,1),
        ('broken','a3','3.mov','thumbnails/3.jpg',0,1,1);
`);

function row(id) {
    return harness.sqlite
        .prepare("SELECT captured_at, captured_at_manual, updated_at FROM videos WHERE id = ?")
        .get(id);
}

test("rows written before the migration count as not user-set", () => {
    for (const id of ["auto", "user", "broken"]) {
        assert.equal(row(id).captured_at_manual, 0, id);
    }
});

test("setUserCapturedAt writes the date, marks it and bumps updatedAt", async () => {
    const chosen = IMPORTED_AT - 86400 * 30;
    await setUserCapturedAt("user", chosen);
    const after = row("user");
    assert.equal(after.captured_at, chosen);
    assert.equal(after.captured_at_manual, 1);
    assert.ok(after.updated_at > 1, "updatedAt was not touched");
    // Only the target row changes.
    assert.equal(row("auto").captured_at_manual, 0);
    assert.equal(row("auto").captured_at, IMPORTED_AT);
});

test("the repair write leaves a user-set date alone", async () => {
    const chosen = row("user").captured_at;
    await updateVideoCapturedAt("user", IMPORTED_AT);
    assert.equal(row("user").captured_at, chosen);
    assert.equal(row("user").captured_at_manual, 1);
});

test("the repair write still fixes a date the user did not set", async () => {
    await updateVideoCapturedAt("auto", IMPORTED_AT - 3600 * 5);
    assert.equal(row("auto").captured_at, IMPORTED_AT - 3600 * 5);
    assert.equal(row("auto").captured_at_manual, 0);
});

test("the fast repair path never lists a user-set row", async () => {
    // Even an invalid-looking user date is the user's call.
    await setUserCapturedAt("user", 0);
    const ids = (await getVideosWithSuspiciousCapturedAt(MIN_VALID)).map((v) => v.id);
    assert.deepEqual(ids, ["broken"]);
});

test("a title change is written with the date, only over the title it was computed from", async () => {
    const title = () => harness.sqlite.prepare("SELECT title FROM videos WHERE id = 'auto'").get().title;
    harness.sqlite.exec("UPDATE videos SET title = 'old default' WHERE id = 'auto'");

    await setUserCapturedAt("auto", IMPORTED_AT - 100, { from: "old default", to: "new default" });
    assert.equal(title(), "new default");
    assert.equal(row("auto").captured_at, IMPORTED_AT - 100);

    // The user's title was saved after the change was computed: the date moves, the title stays.
    harness.sqlite.exec("UPDATE videos SET title = 'Powder day' WHERE id = 'auto'");
    await setUserCapturedAt("auto", IMPORTED_AT - 200, { from: "new default", to: "newer default" });
    assert.equal(title(), "Powder day");
    assert.equal(row("auto").captured_at, IMPORTED_AT - 200);

    // Without a title change the title is not touched.
    await setUserCapturedAt("auto", IMPORTED_AT - 300);
    assert.equal(title(), "Powder day");
});
