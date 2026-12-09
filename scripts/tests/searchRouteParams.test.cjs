// searchRouteParams carries a filter from the dashboard to the Search tab through
// Expo Router params, which are strings (or string arrays). What the dashboard
// builds must come back as the same filter on the other side.
//
// The module only has a type import through the `@/` alias, so it is transpiled
// on its own (the type import is erased) instead of needing a temporary tsconfig.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const root = path.resolve(__dirname, "..", "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-search-route-params-"));
test.after(() => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 3 }));

const source = fs.readFileSync(path.join(root, "src", "utils", "searchRouteParams.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
fs.writeFileSync(path.join(outDir, "searchRouteParams.js"), outputText);
const { buildSearchHref, buildSearchRouteParams, parseSearchRouteParams } = require(
    path.join(outDir, "searchRouteParams.js")
);

const roundTrip = (filter) => parseSearchRouteParams(buildSearchRouteParams(filter));

test("a full filter survives the trip through route params", () => {
    const filter = {
        skiResortName: "白馬八方尾根スキー場",
        dateFrom: 1_764_514_800,
        dateTo: 1_767_193_199,
        searchText: "Run_100%",
        tagIds: [3, 1, 12],
        favoritesOnly: true,
    };
    assert.deepEqual(roundTrip(filter), filter);
});

test("zero and false are values, not absent", () => {
    assert.deepEqual(roundTrip({ dateFrom: 0 }), {
        skiResortName: undefined,
        dateFrom: 0,
        dateTo: undefined,
        searchText: undefined,
        tagIds: undefined,
        favoritesOnly: undefined,
    });
    assert.equal(roundTrip({ favoritesOnly: false }).favoritesOnly, false);
});

test("an empty filter produces no search, and an empty tag list is not sent", () => {
    assert.equal(roundTrip({}), null);
    assert.equal(roundTrip({ tagIds: [] }), null);
    assert.equal(buildSearchRouteParams({ tagIds: [] }).tagIds, undefined);
});

test("every navigation carries a fresh request key so the same filter re-runs", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 1000 });
    const first = buildSearchHref({ skiResortName: "ニセコ" });
    t.mock.timers.setTime(2000);
    const second = buildSearchHref({ skiResortName: "ニセコ" });

    assert.equal(first.pathname, "/search");
    assert.notEqual(first.params.requestKey, second.params.requestKey);
    assert.equal(parseSearchRouteParams({ requestKey: "123" }), null, "the key alone is not a filter");
});

test("array params use their first value and junk numbers are dropped", () => {
    assert.deepEqual(
        parseSearchRouteParams({
            skiResortName: ["ニセコ", "蔵王"],
            dateFrom: "abc",
            tagIds: "4, x, 7",
            favoritesOnly: ["true", "false"],
        }),
        {
            skiResortName: "ニセコ",
            dateFrom: undefined,
            dateTo: undefined,
            searchText: undefined,
            tagIds: [4, 7],
            favoritesOnly: true,
        }
    );
});
