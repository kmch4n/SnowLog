// usePlaybackSource, for each outcome the detail screen can show.
//
// Pinned here: a failed lookup never marks a video as missing (#103), and a movie that is
// only in iCloud reaches the player, which downloads on its own, only on request (#86).

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness } = require("./helpers/hookHarness.cjs");

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const FOUND = { uri: "ph://A", width: 1920, height: 1080, duration: 3 };

/** `lookup()` scripts getAssetInfoAsync; `options` records how it was called */
async function open({ lookup, access = "all", row = {}, resolveManagedPath }) {
    const writes = [];
    const options = [];
    let refreshes = 0;
    const harness = createHookHarness({
        stubs: {
            "expo-media-library": {
                requestPermissionsAsync: async () =>
                    access === "none"
                        ? { status: "denied" }
                        : { status: "granted", accessPrivileges: access },
                getAssetInfoAsync: async (_id, option) => {
                    options.push(option);
                    return lookup();
                },
            },
            "expo-media-library/next": {},
            "@/database/repositories/videoRepository": {
                updateFileAvailability: async (_id, available) => writes.push(available),
            },
            "@/services/managedVideoFileService": { resolveManagedPath },
        },
    });
    const { usePlaybackSource } = harness.load("hooks/usePlaybackSource.ts");
    const video = {
        id: "v", assetId: "A", isFileAvailable: 1, storageMode: "reference", managedVideoPath: null, ...row,
    };
    const hook = harness.mount(() => usePlaybackSource(video, () => refreshes++));
    await settle();
    return { hook, writes, options, refreshes: () => refreshes };
}

test("a movie on the device plays", async () => {
    const { hook, writes, options } = await open({ lookup: () => ({ ...FOUND, localUri: "file:///a.mov" }) });
    assert.equal(hook.current.status, "ready");
    assert.equal(hook.current.videoUri, "ph://A");
    assert.equal(hook.current.assetInfoMeta.width, 1920);
    assert.deepEqual(writes, []);
    assert.deepEqual(options, [{ shouldDownloadFromNetwork: false }]);
});

test("a movie that is only in iCloud waits for the user", async () => {
    const { hook, writes } = await open({ lookup: () => FOUND });
    assert.equal(hook.current.status, "needsDownload");
    assert.equal(hook.current.videoUri, null);
    assert.deepEqual(writes, []);
    hook.current.load();
    assert.equal(hook.current.status, "ready");
    assert.equal(hook.current.videoUri, "ph://A");
});

test("a row marked missing is repaired when the asset is found", async () => {
    for (const localUri of ["file:///a.mov", undefined]) {
        const { writes, refreshes } = await open({
            lookup: () => ({ ...FOUND, localUri }),
            row: { isFileAvailable: 0 },
        });
        assert.deepEqual(writes, [true]);
        assert.equal(refreshes(), 1);
    }
});

test("a failed lookup writes nothing and can be tried again", async () => {
    const { hook, writes } = await open({
        lookup: () => {
            throw new Error("Export session failed");
        },
    });
    assert.equal(hook.current.status, "failed");
    assert.deepEqual(writes, []);
    hook.current.load();
    assert.equal(hook.current.videoUri, "ph://A");
    hook.current.reportPlayerError();
    assert.equal(hook.current.status, "failed");
    assert.equal(hook.current.videoUri, null);
    assert.deepEqual(writes, []);
});

test("an asset that is gone is marked missing, but only with full access", async () => {
    const gone = await open({ lookup: () => null });
    assert.equal(gone.hook.current.status, "missing");
    assert.deepEqual(gone.writes, [false]);
    for (const access of ["limited", "none"]) {
        const blocked = await open({ lookup: () => null, access });
        assert.equal(blocked.hook.current.status, "notAccessible");
        assert.deepEqual(blocked.writes, []);
    }
});

test("a managed copy never asks Photos", async () => {
    const row = { storageMode: "copy", managedVideoPath: "videos/v.mov" };
    const kept = await open({ row, resolveManagedPath: async () => "file:///doc/v.mov" });
    assert.equal(kept.hook.current.videoUri, "file:///doc/v.mov");
    assert.deepEqual(kept.options, []);
    const lost = await open({ row, resolveManagedPath: async () => null });
    assert.equal(lost.hook.current.status, "missing");

    let fails = true;
    const flaky = await open({
        row,
        resolveManagedPath: async () => {
            if (fails) throw new Error("disk");
            return "file:///doc/v.mov";
        },
    });
    assert.equal(flaky.hook.current.status, "failed");
    fails = false;
    flaky.hook.current.load();
    void flaky.hook.current;
    await settle();
    assert.equal(flaky.hook.current.videoUri, "file:///doc/v.mov");
    assert.deepEqual(flaky.writes, []);
});
