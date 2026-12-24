// The import screen's hooks (useVideoSelection, useBulkVideoImport) with the real
// staging, media and grouping code, against a fake picker, Photos library and file
// system. See helpers/hookHarness.cjs.
//
// Pinned here:
//   - picks are ordered by when the picker was opened, and closing the screen ends them (#105);
//   - no picked movie stays in the cache, whatever became of it (#104);
//   - a lookup that fails on the movie keeps its capture date and location (#102);
//   - closing the GPS confirmation keeps the result for Home (#107).

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness } = require("./helpers/hookHarness.cjs");

const CACHE = "file:///var/mobile/app/Library/Caches/";
const SHOT_AT = Date.UTC(2026, 0, 5, 3, 0, 0);
const HAKUBA = { latitude: 36.6983, longitude: 137.832 };

const movie = (id) => ({
    assetId: id,
    uri: `${CACHE}ImagePicker/${id}.mov`,
    fileName: `${id}.mov`,
    duration: 3000,
});
/** Lets every pending promise settle; nothing under test waits on real time */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Unmounted after each test: a batch left running by a failed one keeps its clock ticking */
const mounted = [];
test.afterEach(() => mounted.splice(0).forEach((hook) => hook.unmount()));

/**
 * `lookup(id)` scripts getAssetInfoAsync. `imported` lists asset IDs that already have a
 * row. Each picker launch waits in `launches` until the test resolves it.
 */
function createWorld({ lookup, access = "all", imported = [] } = {}) {
    const files = new Set(["file:///var/mobile/Media/DCIM/original.mov"]);
    const world = { files, launches: [], alerts: [], rows: [], exits: 0 };
    const t = (key) => key;

    const harness = createHookHarness({
        stubs: {
            "react-native": {
                Alert: { alert: (title) => world.alerts.push(title) },
                Linking: { openSettings: () => {} },
            },
            "expo-router": {
                useRouter: () => ({ back: () => world.exits++, replace: () => {} }),
            },
            "expo-crypto": { randomUUID: () => "uuid" },
            "expo-image-picker": {
                VideoExportPreset: { Passthrough: 0 },
                requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
                launchImageLibraryAsync: () =>
                    new Promise((resolve, reject) => {
                        world.launches.push({
                            cancel: () => resolve({ canceled: true, assets: null }),
                            fail: reject,
                            pick: (...assets) => {
                                assets.forEach((asset) => files.add(asset.uri));
                                resolve({ canceled: false, assets });
                            },
                        });
                    }),
            },
            "expo-media-library": {
                requestPermissionsAsync: async () => ({
                    status: "granted",
                    accessPrivileges: access,
                }),
                getAssetInfoAsync: async (id) =>
                    lookup ? lookup(id) : { id, creationTime: SHOT_AT, localUri: null },
            },
            "expo-media-library/next": {
                Asset: class {
                    async getCreationTime() {
                        return SHOT_AT;
                    }
                    async getLocation() {
                        return HAKUBA;
                    }
                },
            },
            "expo-file-system/legacy": {
                cacheDirectory: CACHE,
                documentDirectory: "file:///var/mobile/app/Documents/",
                getInfoAsync: async () => ({ exists: true }),
                makeDirectoryAsync: async () => {},
                copyAsync: async ({ to }) => void files.add(to),
                moveAsync: async ({ from, to }) => {
                    if (!files.delete(from)) throw new Error(`No such file: ${from}`);
                    files.add(to);
                },
                deleteAsync: async (uri) => {
                    for (const file of [...files]) {
                        if (file === uri || (uri.endsWith("/") && file.startsWith(uri))) files.delete(file);
                    }
                },
            },
            "@/i18n": { t },
            "@/i18n/useTranslation": { useTranslation: () => ({ t, locale: "ja" }) },
            "@/services/hapticsService": {
                hapticError() {},
                hapticSuccess() {},
                hapticWarning() {},
            },
            "@/services/thumbnailService": {
                createPreviewThumbnail: async (uri) => {
                    const preview = `${CACHE}VideoThumbnails/${uri.split("/").pop()}.jpg`;
                    files.add(preview);
                    return preview;
                },
            },
            "@/services/importService": {
                importVideo: async (asset) => {
                    if (asset.id === "broken") throw new Error("import failed");
                    world.rows.push(asset);
                    return `video-${asset.id}`;
                },
            },
            "@/database/repositories/videoRepository": {
                getVideoByAssetId: async (id) => (imported.includes(id) ? { id: "existing" } : null),
                getExistingAssetIds: async (ids) => new Set(ids.filter((id) => imported.includes(id))),
                getUnassignedVideoIdsForCapturedDays: async () => [],
                updateSkiResortForUnassignedVideos: async () => {},
                updateSkiResortForVideos: async () => {},
            },
        },
    });
    const mount = (useHook) => {
        const hook = harness.mount(useHook);
        mounted.push(hook);
        return hook;
    };
    world.mountSingle = () =>
        mount(() => harness.load("hooks/useVideoSelection.ts").useVideoSelection());
    world.mountBulk = () =>
        mount(() => harness.load("hooks/useBulkVideoImport.ts").useBulkVideoImport());
    world.load = harness.load;
    world.cached = () => [...files].filter((file) => file.startsWith(CACHE));
    return world;
}

test("a slow pick does not replace the one the user made after it", async () => {
    const world = createWorld();
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    void screen.current.pick();
    await settle();

    world.launches[1].pick(movie("second"));
    await settle();
    assert.equal(screen.current.asset.assetId, "second");
    assert.equal(screen.current.isAwaitingPick, true, "the first download is still running");

    const before = world.cached();
    world.launches[0].pick(movie("first"));
    await settle();
    assert.equal(screen.current.asset.assetId, "second");
    assert.ok(screen.current.stagedUri);
    assert.equal(screen.current.isAwaitingPick, false);
    assert.deepEqual(world.cached(), before, "the dropped movie is deleted");
});

test("a later pick replaces an earlier one that arrived first", async () => {
    const world = createWorld();
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    void screen.current.pick();
    await settle();
    world.launches[0].pick(movie("first"));
    await settle();
    world.launches[1].pick(movie("second"));
    await settle();
    assert.equal(screen.current.asset.assetId, "second");
    assert.equal(screen.current.isLoadingMeta, false);
});

test("opening the picker again and cancelling keeps the earlier pick", async () => {
    const world = createWorld();
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    void screen.current.pick();
    await settle();
    world.launches[1].cancel();
    await settle();
    world.launches[0].pick(movie("first"));
    await settle();
    assert.equal(screen.current.asset.assetId, "first");
});

test("choosing an imported movie keeps the current pick", async () => {
    const world = createWorld({ imported: ["known"] });
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    world.launches[0].pick(movie("first"));
    await settle();
    void screen.current.pick();
    await settle();
    const before = world.cached();
    world.launches[1].pick(movie("known"));
    await settle();
    assert.deepEqual(world.alerts, ["import.alreadyImported.title"]);
    assert.equal(screen.current.asset.assetId, "first");
    assert.deepEqual(world.cached(), before);
});

test("a result after the screen closed leaves no file and no alert", async () => {
    for (const finish of [
        (launch) => launch.pick(movie("late")),
        (launch) => launch.fail(new Error("download failed")),
    ]) {
        const world = createWorld({ imported: ["late"] });
        const screen = world.mountSingle();
        void screen.current.pick();
        await settle();
        screen.unmount();
        finish(world.launches[0]);
        await settle();
        assert.deepEqual(world.cached(), []);
        assert.deepEqual(world.alerts, []);
    }
});

test("closing the screen after a pick leaves no file", async () => {
    const world = createWorld();
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    world.launches[0].pick(movie("first"));
    await settle();
    assert.equal(world.cached().length, 2, "the staged movie and its preview");
    screen.unmount();
    await settle();
    assert.deepEqual(world.cached(), []);
});

test("a lookup that fails on the movie keeps its date and location", async () => {
    const world = createWorld({
        lookup: () => {
            throw new Error("Export session failed");
        },
    });
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    world.launches[0].pick(movie("slow"));
    await settle();
    assert.equal(screen.current.capturedAtMs, SHOT_AT);
    assert.ok(screen.current.gpsSuggestions.length > 0);

    const bulk = world.mountBulk();
    void bulk.current.pickBulk();
    await settle();
    world.launches[1].pick(movie("slow"));
    await settle();
    assert.equal(world.rows[0].creationTime, SHOT_AT);
    assert.equal(bulk.current.phase, "gps-confirm");
});

test("a library URI without a scheme does not stop the import", async () => {
    const world = createWorld({
        lookup: () => ({ creationTime: SHOT_AT, localUri: "/var/mobile/slowMoVideo-7.mov" }),
    });
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    world.launches[0].pick(movie("slow"));
    await settle();
    assert.ok(screen.current.stagedUri);
    assert.deepEqual(world.alerts, []);
});

test("a movie outside a limited selection is refused and deleted", async () => {
    const world = createWorld({ access: "limited", lookup: () => null });
    const screen = world.mountSingle();
    void screen.current.pick();
    await settle();
    world.launches[0].pick(movie("outside"));
    await settle();
    assert.deepEqual(world.alerts, ["import.outsideSelection.title"]);
    assert.equal(screen.current.asset, null);
    assert.deepEqual(world.cached(), []);
});

test("a finished batch leaves no movie in the cache and keeps the originals", async () => {
    const world = createWorld({ imported: ["known"] });
    const bulk = world.mountBulk();
    void bulk.current.pickBulk();
    await settle();
    world.launches[0].pick(movie("one"), movie("known"), movie("broken"));
    await settle();
    assert.deepEqual(world.rows.map((row) => row.id), ["one"]);
    assert.equal(world.exits, 1);
    assert.deepEqual(world.cached(), []);
    assert.ok(world.files.has("file:///var/mobile/Media/DCIM/original.mov"));
});

test("a batch stopped while the picker downloads imports and keeps nothing", async () => {
    const world = createWorld();
    const bulk = world.mountBulk();
    void bulk.current.pickBulk();
    await settle();
    bulk.current.requestStop();
    world.launches[0].pick(movie("one"), movie("two"));
    await settle();
    assert.deepEqual(world.rows, []);
    assert.deepEqual(world.cached(), []);
    assert.equal(bulk.current.phase, "idle");
});

test("a batch stopped halfway finishes the current movie and imports no more", async () => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const world = createWorld({
        lookup: async (id) => {
            if (id === "two") await gate;
            return { id, creationTime: SHOT_AT, location: HAKUBA };
        },
    });
    const bulk = world.mountBulk();
    void bulk.current.pickBulk();
    await settle();
    world.launches[0].pick(movie("one"), movie("two"), movie("three"));
    await settle();
    bulk.current.requestStop();
    release();
    await settle();
    assert.deepEqual(world.rows.map((row) => row.id), ["one", "two"]);
    assert.deepEqual(world.cached(), [], "the movie that was not imported is deleted too");
    const { consumePendingBulkImportSummary } = world.load("services/bulkImportSummaryService.ts");
    assert.equal(consumePendingBulkImportSummary().successCount, 2);
});

test("closing the GPS confirmation keeps the result for Home", async () => {
    const world = createWorld({
        imported: ["known"],
        lookup: (id) => ({ id, creationTime: SHOT_AT, location: HAKUBA }),
    });
    const bulk = world.mountBulk();
    void bulk.current.pickBulk();
    await settle();
    world.launches[0].pick(movie("one"), movie("known"), movie("broken"));
    await settle();
    assert.equal(bulk.current.phase, "gps-confirm");
    bulk.unmount();
    const { consumePendingBulkImportSummary } = world.load("services/bulkImportSummaryService.ts");
    assert.deepEqual(consumePendingBulkImportSummary(), {
        successCount: 1,
        skippedCount: 1,
        errorCount: 1,
        notAccessibleCount: 0,
    });
});

test("startup removes leftovers of an interrupted import and nothing else", async () => {
    const world = createWorld();
    const kept = `${CACHE}com.apple.other/data`;
    for (const folder of ["video-import", "ImagePicker", "MediaLibrary"]) {
        world.files.add(`${CACHE}${folder}/left.mov`);
    }
    world.files.add(kept);
    await world.load("services/importStaging.ts").clearImportCache();
    assert.deepEqual(world.cached(), [kept]);
});

test("only files inside the directory count as inside", () => {
    const { isInsideDirectory } = createWorld().load("utils/cachePath.ts");
    assert.equal(isInsideDirectory(`${CACHE}ImagePicker/a.mov`, CACHE), true);
    assert.equal(isInsideDirectory("file:///private/var/mobile/app/Library/Caches/a.mov", CACHE), true);
    assert.equal(isInsideDirectory(CACHE, CACHE), false);
    assert.equal(isInsideDirectory(`${CACHE}../Documents/videos/a.mov`, CACHE), false);
    assert.equal(isInsideDirectory(`${CACHE}%2E%2E/Documents/a.mov`, CACHE), false);
    assert.equal(isInsideDirectory("file:///var/mobile/app/Library/Caches2/a.mov", CACHE), false);
    assert.equal(isInsideDirectory("ph://ABC", CACHE), false);
    assert.equal(isInsideDirectory("file:///a.mov", null), false);
});
