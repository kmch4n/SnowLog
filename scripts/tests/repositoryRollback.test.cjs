// setTagsForVideo and reorderTechniqueOptions change several rows in one transaction.
// A failure partway must leave everything as it was: a video must not lose the tags
// it had, and the order must not be half applied. Runs on the driver the app ships.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createRepositoryHarness } = require("./helpers/repositoryHarness.cjs");

const harness = createRepositoryHarness(
    [
        "src/database/repositories/tagRepository.ts",
        "src/database/repositories/techniqueOptionRepository.ts",
    ],
    { driver: "expo-sqlite" }
);
const { setTagsForVideo } = harness.load("database/repositories/tagRepository.js");
const { reorderTechniqueOptions } = harness.load(
    "database/repositories/techniqueOptionRepository.js"
);

test.after(() => harness.cleanup());

harness.sqlite.exec(`
    DELETE FROM technique_options;
    INSERT INTO videos
        (id, asset_id, filename, thumbnail_uri, captured_at, created_at, updated_at)
    VALUES ('v1','a1','1.mov','',1,1,1), ('v2','a2','2.mov','',1,1,1);
    INSERT INTO tags (id, name, type) VALUES (1,'one','custom'), (2,'two','custom'), (3,'three','custom');
    INSERT INTO video_tags (video_id, tag_id) VALUES ('v1',1), ('v1',2), ('v2',1);
    INSERT INTO technique_options (id, name, sort_order) VALUES (11,'a',0), (12,'b',1), (13,'c',2);
`);

const links = () =>
    harness.sqlite
        .prepare("SELECT video_id || ':' || tag_id AS link FROM video_tags ORDER BY link")
        .all()
        .map((row) => row.link);
const order = () =>
    harness.sqlite
        .prepare("SELECT id FROM technique_options ORDER BY sort_order")
        .all()
        .map((row) => row.id);

test("a tag that cannot be linked leaves the video's old tags", () => {
    harness.sqlite.exec(`
        CREATE TRIGGER fail_link BEFORE INSERT ON video_tags WHEN NEW.tag_id = 3
        BEGIN SELECT RAISE(ABORT, 'injected'); END;
    `);
    assert.throws(() => setTagsForVideo("v1", [2, 3]));
    assert.deepEqual(links(), ["v1:1", "v1:2", "v2:1"]);
    harness.sqlite.exec("DROP TRIGGER fail_link");
});

test("setting tags replaces them for that video only", () => {
    setTagsForVideo("v1", [3]);
    assert.deepEqual(links(), ["v1:3", "v2:1"]);
    setTagsForVideo("v1", []);
    assert.deepEqual(links(), ["v2:1"]);
});

test("a reorder that fails partway keeps the old order", () => {
    harness.sqlite.exec(`
        CREATE TRIGGER fail_reorder BEFORE UPDATE ON technique_options WHEN OLD.id = 11
        BEGIN SELECT RAISE(ABORT, 'injected'); END;
    `);
    assert.throws(() => reorderTechniqueOptions([13, 12, 11]));
    assert.deepEqual(order(), [11, 12, 13]);
    harness.sqlite.exec("DROP TRIGGER fail_reorder");
    reorderTechniqueOptions([13, 11, 12]);
    assert.deepEqual(order(), [13, 11, 12]);
});
