// diaryEntryRepository against the shipped migrations (see helpers/repositoryHarness.cjs).
//
// upsertDiaryEntry lists the columns its ON CONFLICT clause updates by hand, so a
// column added to diary_entries later is saved on the first write and silently
// dropped on every edit unless the list grows too. The update test therefore builds
// its values from the live table definition: a new column fails it until the
// upsert handles it.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createRepositoryHarness } = require("./helpers/repositoryHarness.cjs");

const harness = createRepositoryHarness(["src/database/repositories/diaryEntryRepository.ts"]);
const {
    upsertDiaryEntry,
    getDiaryEntryByDateKey,
    getAllDiaryEntries,
    getDiaryEntriesInRange,
    getDiaryDateKeysInRange,
    deleteDiaryEntry,
} = harness.load("database/repositories/diaryEntryRepository.js");

test.after(() => harness.cleanup());
test.beforeEach(() => harness.sqlite.exec("DELETE FROM diary_entries"));

/** Columns the caller supplies, i.e. everything but the keys and timestamps. */
const KEYS = new Set(["id", "date_key", "created_at", "updated_at"]);
const editable = harness.sqlite
    .prepare("PRAGMA table_info(diary_entries)")
    .all()
    .filter((column) => !KEYS.has(column.name));
const camel = (name) => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

/** A full entry whose every editable column differs between `variant` 1 and 2. */
function entry(dateKey, variant) {
    const data = { dateKey };
    for (const column of editable) {
        data[camel(column.name)] = column.type === "INTEGER" ? variant * 10 + editable.indexOf(column) : `${column.name}-${variant}`;
    }
    return data;
}

function rawRow(dateKey) {
    return harness.sqlite.prepare("SELECT * FROM diary_entries WHERE date_key = ?").get(dateKey);
}

test("the editable columns are the ones the diary form writes", () => {
    // If this list changes, check upsertDiaryEntry's ON CONFLICT set list and the
    // Web mock before updating the expectation.
    assert.deepEqual(editable.map((column) => column.name), [
        "ski_resort_name",
        "weather",
        "snow_condition",
        "impressions",
        "temperature",
        "companions",
        "fatigue_level",
        "expenses",
        "number_of_runs",
    ]);
});

test("a second upsert for the same day updates every editable column and keeps the row", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 1_700_000_000_000 });
    await upsertDiaryEntry(entry("2026-01-10", 1));
    const first = rawRow("2026-01-10");

    t.mock.timers.setTime(1_700_000_500_000);
    await upsertDiaryEntry(entry("2026-01-10", 2));
    const second = rawRow("2026-01-10");

    for (const column of editable) {
        const expected = entry("2026-01-10", 2)[camel(column.name)];
        assert.equal(second[column.name], expected, `${column.name} is updated`);
    }
    assert.equal(second.id, first.id, "same row");
    assert.equal(second.created_at, 1_700_000_000, "created_at is kept");
    assert.equal(second.updated_at, 1_700_000_500, "updated_at moves");
    assert.equal(harness.sqlite.prepare("SELECT COUNT(*) AS n FROM diary_entries").get().n, 1);
});

test("an update clears the fields sent as null, as DiaryEditModal sends every field", async () => {
    await upsertDiaryEntry(entry("2026-01-10", 1));
    const cleared = { dateKey: "2026-01-10" };
    for (const column of editable) cleared[camel(column.name)] = column.name === "impressions" ? "" : null;
    await upsertDiaryEntry(cleared);

    const row = rawRow("2026-01-10");
    for (const column of editable) {
        if (column.name === "impressions") continue;
        assert.equal(row[column.name], null, `${column.name} is cleared`);
    }
    assert.equal(row.impressions, "");
});

test("a field left out of an update keeps its stored value", async () => {
    // Drizzle drops undefined values from the ON CONFLICT set, so only an explicit
    // null clears a field (docs/spec/data-model.md).
    await upsertDiaryEntry(entry("2026-01-10", 1));
    await upsertDiaryEntry({ dateKey: "2026-01-10", impressions: "edited" });

    const row = rawRow("2026-01-10");
    assert.equal(row.impressions, "edited");
    assert.equal(row.weather, "weather-1");
});

test("lookups by day and by inclusive range", async () => {
    for (const day of ["2026-01-09", "2026-01-10", "2026-01-31", "2026-02-01"]) {
        await upsertDiaryEntry({ dateKey: day, impressions: day });
    }

    assert.equal((await getDiaryEntryByDateKey("2026-01-10")).impressions, "2026-01-10");
    assert.equal(await getDiaryEntryByDateKey("2026-01-11"), null);
    assert.deepEqual(
        (await getDiaryEntriesInRange("2026-01-10", "2026-01-31")).map((row) => row.dateKey).sort(),
        ["2026-01-10", "2026-01-31"]
    );
    assert.deepEqual((await getDiaryDateKeysInRange("2026-01-01", "2026-01-31")).sort(), [
        "2026-01-09",
        "2026-01-10",
        "2026-01-31",
    ]);
    assert.equal((await getAllDiaryEntries()).length, 4);
});

test("delete removes only that day", async () => {
    await upsertDiaryEntry({ dateKey: "2026-01-09", impressions: "a" });
    await upsertDiaryEntry({ dateKey: "2026-01-10", impressions: "b" });

    await deleteDiaryEntry("2026-01-10");

    assert.deepEqual((await getAllDiaryEntries()).map((row) => row.dateKey), ["2026-01-09"]);
});

test("favorite resorts ignore a duplicate add and remove by name", async () => {
    const favorites = createRepositoryHarness(["src/database/repositories/favoriteResortRepository.ts"]);
    test.after(() => favorites.cleanup());
    const { addFavoriteResort, getFavoriteResorts, removeFavoriteResort } = favorites.load(
        "database/repositories/favoriteResortRepository.js"
    );

    await addFavoriteResort("ニセコ");
    await addFavoriteResort("白馬八方尾根スキー場");
    await addFavoriteResort("ニセコ");
    assert.deepEqual((await getFavoriteResorts()).sort(), ["ニセコ", "白馬八方尾根スキー場"]);

    await removeFavoriteResort("ニセコ");
    assert.deepEqual(await getFavoriteResorts(), ["白馬八方尾根スキー場"]);
});
