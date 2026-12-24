// Choosing a missing original again (#85): the comparison that decides whether the
// user is asked to confirm, and the write, run through the real videoRepository on
// SQLite built from drizzle/.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createRepositoryHarness } = require("./helpers/repositoryHarness.cjs");

const harness = createRepositoryHarness(
    ["src/database/repositories/videoRepository.ts", "src/utils/relinkMatch.ts"],
    { driver: "expo-sqlite" }
);
const { relinkVideoAsset } = harness.load("database/repositories/videoRepository.js");
const { compareWithRecord } = harness.load("utils/relinkMatch.js");

test.after(() => harness.cleanup());

const AT = 1765000000;
const record = { duration: 12, capturedAt: AT, capturedAtManual: 0 };

test("rounding between Photos and the record is not a difference", () => {
    assert.equal(compareWithRecord(record, { duration: 11.52, creationTime: AT * 1000 + 999 }), "match");
});

test("another length or another capture date asks the user", () => {
    assert.equal(compareWithRecord(record, { duration: 14, creationTime: AT * 1000 }), "differs");
    assert.equal(compareWithRecord(record, { duration: 12, creationTime: (AT + 60) * 1000 }), "differs");
    assert.equal(compareWithRecord(record, { duration: 12, creationTime: (AT - 60) * 1000 }), "differs");
});

test("a date the user edited is not compared, the length still is", () => {
    const edited = { ...record, capturedAtManual: 1 };
    assert.equal(compareWithRecord(edited, { duration: 12, creationTime: 0 }), "match");
    assert.equal(compareWithRecord(edited, { duration: 30, creationTime: 0 }), "differs");
});

test("a length unknown at import is not compared", () => {
    const unknown = { ...record, duration: 0 };
    assert.equal(compareWithRecord(unknown, { duration: 30, creationTime: AT * 1000 }), "match");
});

harness.sqlite.exec(`
    INSERT INTO videos
        (id, asset_id, filename, thumbnail_uri, captured_at, created_at, updated_at,
         title, memo, is_file_available, storage_mode, managed_video_path)
    VALUES
        ('lost','old','1.mov','thumbnails/1.jpg',${AT},1,1,'Run','deep snow',0,'reference',NULL),
        ('other','taken','2.mov','thumbnails/2.jpg',${AT},1,1,'Other','',1,'reference',NULL),
        ('copy','copied','3.mov','thumbnails/3.jpg',${AT},1,1,'Copy','',0,'copy','videos/copy.mov');
`);
const row = (id) => ({ ...harness.sqlite.prepare("SELECT * FROM videos WHERE id = ?").get(id) });

test("an asset another record uses is refused and changes nothing", async () => {
    const before = row("lost");
    await assert.rejects(relinkVideoAsset("lost", "old", "taken"));
    assert.deepEqual(row("lost"), before);
});

test("a copy is never turned into a reference", async () => {
    const before = row("copy");
    assert.equal(await relinkVideoAsset("copy", "copied", "new"), false);
    assert.deepEqual(row("copy"), before);
});

test("relinking changes the asset and availability and keeps the record", async () => {
    const before = row("lost");
    assert.equal(await relinkVideoAsset("lost", "old", "new"), true);
    const after = row("lost");
    assert.ok(after.updated_at > before.updated_at);
    assert.deepEqual(after, {
        ...before,
        asset_id: "new",
        is_file_available: 1,
        updated_at: after.updated_at,
    });
});

test("a result for an asset the row no longer references is dropped", async () => {
    assert.equal(await relinkVideoAsset("lost", "old", "newer"), false);
    assert.equal(row("lost").asset_id, "new");
});
