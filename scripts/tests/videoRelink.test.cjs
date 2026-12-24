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

// The hook around them, with a fake picker and Photos library.
const { createHookHarness } = require("./helpers/hookHarness.cjs");

const CACHED = "file:///cache/ImagePicker/picked.mov";

async function relink({ lookup, access = "all", owner = null, answer, picked = {} }) {
    const world = { alerts: [], writes: [], deleted: [], refreshes: 0 };
    const hooks = createHookHarness({
        stubs: {
            "react-native": {
                Alert: {
                    alert: (title, _body, buttons) => {
                        world.alerts.push(title);
                        buttons?.[answer === "confirm" ? 1 : 0].onPress?.();
                    },
                },
            },
            "expo-image-picker": {
                VideoExportPreset: { Passthrough: 0 },
                launchImageLibraryAsync: async () => ({
                    canceled: false,
                    assets: [{ assetId: "new", uri: CACHED, duration: 12000, ...picked }],
                }),
            },
            "expo-media-library": {
                requestPermissionsAsync: async () => ({ status: "granted", accessPrivileges: access }),
                getAssetInfoAsync: async () => lookup(),
            },
            "expo-media-library/next": {
                Asset: class {
                    getCreationTime = async () => AT * 1000;
                    getLocation = async () => null;
                },
            },
            "expo-crypto": { randomUUID: () => "uuid" },
            "expo-file-system/legacy": {
                cacheDirectory: "file:///cache/",
                deleteAsync: async (uri) => world.deleted.push(uri),
            },
            "@/i18n": { t: String },
            "@/i18n/useTranslation": { useTranslation: () => ({ t: String }) },
            "@/services/thumbnailService": { thumbnailFileExists: async () => true },
            "@/database/repositories/videoRepository": {
                getVideoByAssetId: async () => owner,
                relinkVideoAsset: async (...args) => world.writes.push(args) > 0,
            },
        },
    });
    const video = {
        id: "lost", assetId: "old", isFileAvailable: 0, storageMode: "reference", thumbnailUri: "", ...record,
    };
    const hook = hooks.mount(() =>
        hooks.load("hooks/useVideoRelink.ts").useVideoRelink(video, () => world.refreshes++)
    );
    assert.equal(hook.current.canRelink, true);
    await hook.current.relink();
    assert.deepEqual(world.deleted, [CACHED], "the picker's copy is deleted in every outcome");
    return world;
}
const same = () => ({ duration: 12, creationTime: AT * 1000 });

test("the same movie is linked without a question", async () => {
    const world = await relink({ lookup: same });
    assert.deepEqual(world.writes, [["lost", "old", "new"]]);
    assert.deepEqual([world.alerts, world.refreshes], [[], 1]);
});

test("a different movie is linked only after the user confirms", async () => {
    const lookup = () => ({ duration: 40, creationTime: AT * 1000 });
    const refused = await relink({ lookup, answer: "cancel" });
    assert.deepEqual(refused.writes, []);
    const confirmed = await relink({ lookup, answer: "confirm" });
    assert.deepEqual(confirmed.alerts, ["videoDetail.relink.differs.title"]);
    assert.equal(confirmed.writes.length, 1);
});

test("a movie that cannot be linked is refused with its reason", async () => {
    const cases = [
        [{ lookup: same, owner: { id: "other" } }, "alreadyUsed"],
        [{ lookup: () => null, access: "limited" }, "outsideSelection"],
        [{ lookup: () => null }, "failed"],
        [{ lookup: same, picked: { assetId: null } }, "failed"],
    ];
    for (const [options, reason] of cases) {
        const world = await relink(options);
        assert.deepEqual(world.alerts, [`videoDetail.relink.${reason}.title`]);
        assert.deepEqual(world.writes, []);
    }
});

test("a movie whose lookup fails is compared by what the picker and Photos report", async () => {
    const lookup = () => {
        throw new Error("Export session failed");
    };
    const world = await relink({ lookup });
    assert.deepEqual([world.alerts, world.writes.length], [[], 1]);
});
