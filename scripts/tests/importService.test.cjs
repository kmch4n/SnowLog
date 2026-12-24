// importVideo (src/services/importService.ts) against the shipped repositories on a
// real SQLite database, with the file system replaced by a recording fake.
//
// What it pins is the failure and ownership table in docs/spec/import-and-resorts.md:
// a failed import leaves no row, no tag links, no managed movie and no poster behind
// (except a poster the thumbnailer may have half-written, which orphan cleanup owns),
// and the files it writes are protected from orphan cleanup until the row exists.
//
// importService.ts cannot be compiled with the repository harness: the file services
// it imports pull in `@/` aliases and Expo native modules. So the repositories and
// pure utils go through the harness, and importService.ts alone is transpiled next
// to them; its relative imports of the repositories and utils then resolve to the
// real emit, while the Expo-backed services, i18n and expo-crypto are stubbed.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const { createRepositoryHarness, repoRoot } = require("./helpers/repositoryHarness.cjs");

const harness = createRepositoryHarness(
    [
        "src/database/repositories/videoRepository.ts",
        "src/database/repositories/tagRepository.ts",
        "src/utils/dateUtils.ts",
        "src/utils/defaultTitle.ts",
        "src/utils/managedVideoPath.ts",
        "src/utils/assetId.ts",
    ],
    { driver: "expo-sqlite" }
);
test.after(() => harness.cleanup());

const servicesDir = path.join(harness.outDir, "services");
fs.mkdirSync(servicesDir, { recursive: true });
const source = fs.readFileSync(path.join(repoRoot, "src", "services", "importService.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
    },
});
fs.writeFileSync(path.join(servicesDir, "importService.js"), outputText);

const { formatDateTime } = harness.load("utils/dateUtils.js");
const { isSyntheticAssetId } = harness.load("utils/assetId.js");

const THUMBNAIL_DIR = "file:///app/thumbnails/";
const MANAGED_DIR = "file:///app/videos/";

/**
 * The file system as importVideo sees it. `files` maps a URI or managed relative
 * path to its origin; `failures` makes the named operation throw (for the given
 * source URI where one applies); `events` records the order of operations.
 */
const fake = {
    reset() {
        this.files = new Map();
        this.protectedUris = new Set();
        this.protectionLog = [];
        this.failures = {};
        this.events = [];
        this.uuids = ["video-1", "video-2", "video-3"];
    },
};

const stubs = {
    "expo-crypto": {
        randomUUID: () => fake.uuids.shift(),
    },
    "../i18n": {
        t: (key) => key,
        getCurrentLocale: () => "ja",
    },
    "./mediaService": { isSyntheticAssetId },
    "./orphanedFileCleanupService": {
        protectFilesFromOrphanedCleanup(uris) {
            for (const uri of uris) fake.protectedUris.add(uri);
            fake.protectionLog.push({ protect: [...uris] });
            return () => {
                for (const uri of uris) fake.protectedUris.delete(uri);
                fake.protectionLog.push({ release: [...uris] });
            };
        },
    },
    "./managedVideoFileService": {
        getManagedVideoFileUri: (videoId, filename) =>
            `${MANAGED_DIR}${videoId}.${(filename ?? "").split(".").pop().toLowerCase()}`,
        async persistManagedVideoFile(sourceUri, videoId, filename) {
            const target = stubs["./managedVideoFileService"].getManagedVideoFileUri(videoId, filename);
            fake.events.push({ copy: sourceUri, to: target, protected: fake.protectedUris.has(target) });
            // A copy that fails part-way can still leave bytes at the destination.
            fake.files.set(`videos/${target.slice(MANAGED_DIR.length)}`, sourceUri);
            if (fake.failures.copy) throw new Error("copy failed");
            return target;
        },
        async deleteManagedPath(relativePath) {
            fake.events.push({ deleteManaged: relativePath });
            fake.files.delete(relativePath);
        },
    },
    "./thumbnailService": {
        getThumbnailDirectoryUri: () => THUMBNAIL_DIR,
        async generateAndSaveThumbnail(videoUri, videoId) {
            const target = `${THUMBNAIL_DIR}${videoId}.jpg`;
            fake.events.push({ thumbnail: videoUri, protected: fake.protectedUris.has(target) });
            if (fake.failures.thumbnail?.includes(videoUri)) throw new Error(`no frame from ${videoUri}`);
            fake.files.set(target, videoUri);
            return `thumbnails/${videoId}.jpg`;
        },
        async deleteThumbnail(stored) {
            fake.events.push({ deleteThumbnail: stored });
            fake.files.delete(`${THUMBNAIL_DIR}${stored.slice("thumbnails/".length)}`);
        },
    },
};

const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    if (Object.hasOwn(stubs, request)) return stubs[request];
    return originalLoad.call(this, request, ...rest);
};
const { importVideo } = require(path.join(servicesDir, "importService.js"));
Module._load = originalLoad;

function reset() {
    fake.reset();
    harness.sqlite.exec(`
        DROP TRIGGER IF EXISTS fail_video_insert;
        DELETE FROM video_tags; DELETE FROM videos; DELETE FROM tags;
        INSERT INTO tags (id, name, type) VALUES (1, 'powder', 'custom'), (2, 'Kenta', 'skier');
    `);
}
test.beforeEach(reset);

const CAPTURED_MS = Date.UTC(2026, 10, 7, 1, 15, 30);

function photosAsset(extra = {}) {
    return {
        id: "PHOTOS-ID/L0/001",
        filename: "IMG_0001.MOV",
        uri: "ph://PHOTOS-ID",
        localUri: "file:///cache/video-import/IMG_0001.MOV",
        creationTime: CAPTURED_MS,
        duration: 12.6,
        ...extra,
    };
}

function syntheticAsset(extra = {}) {
    return photosAsset({ id: "synthetic:abc", uri: "file:///cache/video-import/clip.mp4", localUri: null, filename: "clip.MP4", ...extra });
}

function metadata(extra = {}) {
    return { title: "First run", skiResortName: "白馬八方尾根スキー場", memo: "memo", techniques: ["カービング"], tagIds: [1, 2], ...extra };
}

const options = { sourceUri: "file:///cache/video-import/IMG_0001.MOV" };

function rows() {
    return harness.sqlite.prepare("SELECT * FROM videos ORDER BY id").all();
}

function links() {
    return harness.sqlite
        .prepare("SELECT video_id, tag_id FROM video_tags ORDER BY tag_id")
        .all()
        .map((row) => [row.video_id, row.tag_id]);
}

function fileKeys() {
    return [...fake.files.keys()].sort();
}

function assertNothingLeft() {
    assert.deepEqual(rows(), [], "no video row");
    assert.deepEqual(links(), [], "no tag links");
    assert.deepEqual(fileKeys(), [], "no managed movie or poster");
    assert.deepEqual([...fake.protectedUris], [], "cleanup protection released");
}

test("a Photos import stores a reference row with its tags and no app-managed copy", async () => {
    const id = await importVideo(photosAsset(), metadata(), options);

    assert.equal(id, "video-1");
    const [row] = rows();
    assert.equal(row.asset_id, "PHOTOS-ID/L0/001");
    assert.equal(row.storage_mode, "reference");
    assert.equal(row.managed_video_path, null);
    assert.equal(row.thumbnail_uri, "thumbnails/video-1.jpg");
    assert.equal(row.captured_at, Math.floor(CAPTURED_MS / 1000));
    assert.equal(row.duration, 13);
    assert.equal(row.title, "First run");
    assert.equal(row.ski_resort_name, "白馬八方尾根スキー場");
    assert.equal(row.techniques, JSON.stringify(["カービング"]));
    assert.equal(row.is_file_available, 1);
    assert.deepEqual(links(), [["video-1", 1], ["video-1", 2]]);

    assert.deepEqual(fake.events, [{ thumbnail: "file:///cache/video-import/IMG_0001.MOV", protected: true }]);
    assert.deepEqual(fileKeys(), [`${THUMBNAIL_DIR}video-1.jpg`]);
    assert.deepEqual([...fake.protectedUris], [], "protection is released once the row exists");
});

test("a synthetic import copies the movie into the app, thumbnails the copy and records copy mode", async () => {
    const id = await importVideo(syntheticAsset(), metadata({ tagIds: [] }), { sourceUri: "file:///cache/video-import/clip.mp4" });

    const [row] = rows();
    assert.equal(row.storage_mode, "copy", "must not fall back to the column default, reference");
    assert.equal(row.managed_video_path, `videos/${id}.mp4`);
    assert.deepEqual(fake.events, [
        { copy: "file:///cache/video-import/clip.mp4", to: `${MANAGED_DIR}${id}.mp4`, protected: true },
        { thumbnail: `${MANAGED_DIR}${id}.mp4`, protected: true },
    ]);
    assert.deepEqual(fake.protectionLog[0], {
        protect: [`${THUMBNAIL_DIR}${id}.jpg`, `${MANAGED_DIR}${id}.mp4`],
    });
    assert.deepEqual(links(), []);
});

test("an empty title becomes the localized capture time, and no techniques are stored as null", async () => {
    await importVideo(photosAsset(), metadata({ title: "", techniques: [], tagIds: [] }), options);

    const [row] = rows();
    assert.equal(row.title, formatDateTime(Math.floor(CAPTURED_MS / 1000), "ja"));
    assert.equal(row.techniques, null);
});

test("a poster that cannot come from the managed copy is taken from the staged source", async () => {
    fake.failures.thumbnail = [`${MANAGED_DIR}video-1.mp4`];

    await importVideo(syntheticAsset(), metadata({ tagIds: [] }), { sourceUri: "file:///cache/video-import/clip.mp4" });

    assert.deepEqual(
        fake.events.filter((event) => "thumbnail" in event).map((event) => event.thumbnail),
        [`${MANAGED_DIR}video-1.mp4`, "file:///cache/video-import/clip.mp4"]
    );
    assert.equal(rows().length, 1);
    assert.equal(rows()[0].managed_video_path, "videos/video-1.mp4", "the copy is still the one kept");
});

test("a failed copy removes what it left at the destination and writes nothing else", async () => {
    fake.failures.copy = true;

    await assert.rejects(importVideo(syntheticAsset(), metadata(), options), /copy failed/);

    assert.deepEqual(fake.events.at(-1), { deleteManaged: "videos/video-1.mp4" });
    assert.ok(!fake.events.some((event) => "thumbnail" in event), "no poster after a failed copy");
    assertNothingLeft();
});

test("a synthetic import whose poster fails from both sources deletes the managed copy", async () => {
    fake.failures.thumbnail = [`${MANAGED_DIR}video-1.mp4`, "file:///cache/video-import/clip.mp4"];

    await assert.rejects(
        importVideo(syntheticAsset(), metadata(), { sourceUri: "file:///cache/video-import/clip.mp4" }),
        /no frame from file:\/\/\/cache\/video-import\/clip\.mp4/
    );

    assert.deepEqual(fake.events.at(-1), { deleteManaged: "videos/video-1.mp4" });
    assertNothingLeft();
});

test("a Photos import whose poster fails rethrows without retrying the same source", async () => {
    fake.failures.thumbnail = [options.sourceUri];

    await assert.rejects(importVideo(photosAsset(), metadata(), options), /no frame/);

    assert.equal(fake.events.filter((event) => "thumbnail" in event).length, 1);
    assert.ok(!fake.events.some((event) => "deleteManaged" in event), "a reference import owns no movie");
    assertNothingLeft();
});

test("a rejected row insert deletes the poster and the managed copy", async () => {
    harness.sqlite.exec(`
        CREATE TRIGGER fail_video_insert BEFORE INSERT ON videos
        BEGIN SELECT RAISE(ABORT, 'insert refused'); END;
    `);

    await assert.rejects(
        importVideo(syntheticAsset(), metadata(), { sourceUri: "file:///cache/video-import/clip.mp4" }),
        /insert refused/
    );

    assert.deepEqual(
        fake.events.filter((event) => "deleteThumbnail" in event || "deleteManaged" in event),
        [{ deleteThumbnail: "thumbnails/video-1.jpg" }, { deleteManaged: "videos/video-1.mp4" }]
    );
    assertNothingLeft();
});

test("a failed tag write removes the row it follows, with the poster and the copy", async () => {
    // Tag 99 does not exist, so the link insert fails its foreign key after the
    // video row has already been written.
    await assert.rejects(
        importVideo(syntheticAsset(), metadata({ tagIds: [1, 99] }), { sourceUri: "file:///cache/video-import/clip.mp4" }),
        /FOREIGN KEY/
    );

    assertNothingLeft();
});

test("a failed import does not disturb a video imported earlier", async () => {
    await importVideo(photosAsset(), metadata({ tagIds: [1] }), options);
    fake.failures.thumbnail = [options.sourceUri];

    await assert.rejects(importVideo(photosAsset({ id: "PHOTOS-ID/L0/002" }), metadata(), options), /no frame/);

    assert.deepEqual(rows().map((row) => row.id), ["video-1"]);
    assert.deepEqual(links(), [["video-1", 1]]);
    assert.deepEqual(fileKeys(), [`${THUMBNAIL_DIR}video-1.jpg`]);
});

test("an asset with no usable URI is refused before anything is written", async () => {
    await assert.rejects(
        importVideo(photosAsset({ uri: "", localUri: null }), metadata(), { sourceUri: "" }),
        /errors\.importFailed/
    );

    assert.deepEqual(fake.events, []);
    assert.deepEqual(fake.protectionLog, []);
    assertNothingLeft();
});
