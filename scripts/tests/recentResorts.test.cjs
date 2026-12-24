// getRecentSkiResortNames on SQLite built from drizzle/ (#108). It used to read the latest
// 15 videos and take the names from them, so one long day hid every other resort.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createRepositoryHarness } = require("./helpers/repositoryHarness.cjs");

const harness = createRepositoryHarness(["src/database/repositories/videoRepository.ts"], {
    driver: "expo-sqlite",
});
const { getRecentSkiResortNames } = harness.load("database/repositories/videoRepository.js");

test.after(() => harness.cleanup());

const insert = harness.sqlite.prepare(`
    INSERT INTO videos
        (id, asset_id, filename, thumbnail_uri, ski_resort_name, captured_at, created_at, updated_at)
    VALUES (?, ?, 'a.mov', '', ?, ?, 1, 1)
`);
let count = 0;
const add = (resort, capturedAt) => insert.run(`v${++count}`, `a${count}`, resort, capturedAt);

test("one day with many videos does not hide the other resorts", async () => {
    for (let i = 0; i < 40; i++) add("Naeba", 1000 + i);
    add("Nozawa", 900);
    add("Hakuba", 800);
    add("Zao", 700);
    // An older visit must not move a resort down, and unusable names are skipped.
    add("Nozawa", 100);
    add(null, 2000);
    add("  ", 2001);
    assert.deepEqual(await getRecentSkiResortNames(3), ["Naeba", "Nozawa", "Hakuba"]);
    assert.deepEqual(await getRecentSkiResortNames(10), ["Naeba", "Nozawa", "Hakuba", "Zao"]);
});
