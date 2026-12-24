const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
    parseFlow,
    loadFlows,
    selectFlows,
    parseResults,
    buildReport,
    readAudit,
    renderMarkdown,
} = require("../maestroSuite.cjs");

const repoRoot = path.resolve(__dirname, "..", "..");
const script = path.join(repoRoot, "scripts", "maestroSuite.cjs");
const names = (flows) => flows.map((flow) => flow.name);

test("the smoke suite is the tab and import flows; full is every flow in order", () => {
    const flows = loadFlows();
    assert.deepEqual(names(selectFlows(flows, { suite: "smoke" })), ["01_tabs", "02_import"]);
    assert.deepEqual(names(selectFlows(flows, { suite: "full" })), names(flows));
    assert.deepEqual(names(flows), [...names(flows)].sort());
    assert.ok(!names(flows).includes("back"), "subflows are not top-level flows");
});

test("every flow reuses the imported video only when tagged needs-import", () => {
    const flows = loadFlows();
    const tagged = names(flows.filter((flow) => flow.tags.includes("needs-import")));
    assert.deepEqual(tagged, ["03_detail_and_search", "04_resort_input", "07_bulk_import", "08_capture_date"]);
});

test("asking for a needs-import flow by name pulls in 02_import before it", () => {
    const flows = loadFlows();
    assert.deepEqual(names(selectFlows(flows, { names: "04_resort_input, 06_tags.yaml" })), [
        "02_import",
        "04_resort_input",
        "06_tags",
    ]);
    assert.deepEqual(names(selectFlows(flows, { suite: "full", names: "05_techniques" })), ["05_techniques"]);
});

test("an unknown flow or suite is rejected", () => {
    const flows = loadFlows();
    assert.throws(() => selectFlows(flows, { names: "07_nothing" }), /Unknown flow\(s\): 07_nothing/);
    assert.throws(() => selectFlows(flows, { suite: "nightly" }), /Unknown suite/);
});

test("the header and screenshots of a flow are parsed", () => {
    const flow = parseFlow(
        [
            "# comment",
            "appId: com.example",
            'name: "Example flow"',
            "tags:",
            "  - smoke",
            "  - extra",
            "---",
            "- launchApp",
            "- takeScreenshot: 01_first",
            '  - takeScreenshot: "02_second" # inside a block',
            "- tapOn: takeScreenshot",
        ].join("\n"),
        "/x/09_example.yaml",
    );
    assert.equal(flow.name, "09_example");
    assert.equal(flow.title, "Example flow");
    assert.deepEqual(flow.tags, ["smoke", "extra"]);
    assert.deepEqual(flow.screenshots, ["01_first", "02_second"]);

    const tabs = loadFlows().find((item) => item.name === "01_tabs");
    assert.deepEqual(tabs.screenshots, ["01_home", "02_dashboard", "03_calendar", "04_search", "05_settings"]);
});

function sampleFlows() {
    return [
        { name: "01_a", title: "A", tags: ["smoke"], screenshots: ["01_x", "02_y"] },
        { name: "02_b", title: "B", tags: [], screenshots: ["10_z"] },
    ];
}

test("a run passes only when every flow passed with all of its screenshots", () => {
    const report = buildReport({
        flows: sampleFlows(),
        results: parseResults("01_a\tpassed\t30\n02_b\tpassed\t45\n"),
        screenshots: new Set(["01_x.png", "02_y.png", "10_z.png", "01_a__end.png"]),
        meta: { buildOutcome: "success", commit: "abc" },
    });
    assert.equal(report.result, "passed");
    assert.deepEqual(report.problems, []);
    assert.equal(report.commit, "abc");
    assert.deepEqual(
        report.flows.map((flow) => [flow.name, flow.status, flow.seconds]),
        [
            ["01_a", "passed", 30],
            ["02_b", "passed", 45],
        ],
    );
});

test("a passed flow missing a screenshot, a failure, a timeout and a missing result all fail the run", () => {
    const flows = [...sampleFlows(), { name: "03_c", title: null, tags: [], screenshots: [] }, { name: "04_d", title: null, tags: [], screenshots: [] }];
    const report = buildReport({
        flows,
        results: parseResults("01_a\tpassed\t30\n02_b\tfailed\t12\n03_c\ttimeout\t900\n"),
        screenshots: new Set(["01_x.png"]),
        meta: { buildOutcome: "success" },
    });
    assert.equal(report.result, "failed");
    assert.deepEqual(
        report.flows.map((flow) => flow.status),
        ["failed", "failed", "timeout", "not-run"],
    );
    assert.deepEqual(report.flows[0].missingScreenshots, ["02_y"]);
    assert.deepEqual(report.flows[1].missingScreenshots, [], "a failed flow is not also blamed for its screenshots");
    assert.equal(report.problems.length, 4);
    assert.match(renderMarkdown(report), /missing 02_y/);
});

test("a failed build fails the run even before any flow result exists", () => {
    const report = buildReport({
        flows: sampleFlows(),
        results: parseResults(""),
        screenshots: new Set(),
        meta: { buildOutcome: "failure" },
    });
    assert.equal(report.result, "failed");
    assert.match(report.problems[0], /build did not succeed \(failure\)/);
});

test("the CLI writes report.json and report.md and exits 1 on a failed run", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "snowlog-maestro-suite-"));
    const flowsFile = path.join(dir, "flows.txt");
    fs.writeFileSync(
        flowsFile,
        execFileSync(process.execPath, [script, "select", "--suite", "smoke"], { encoding: "utf8" }),
    );
    fs.writeFileSync(path.join(dir, "results.tsv"), "01_tabs\tpassed\t200\n02_import\tfailed\t180\n");
    const screens = path.join(dir, "screens");
    fs.mkdirSync(screens);
    for (const shot of ["01_home", "02_dashboard", "03_calendar", "04_search", "05_settings"]) {
        fs.writeFileSync(path.join(screens, `${shot}.png`), "");
    }
    const env = { ...process.env, GITHUB_SHA: "deadbeef", SUITE: "smoke", BUILD_OUTCOME: "success" };
    delete env.GITHUB_STEP_SUMMARY;
    const run = spawnSync(
        process.execPath,
        [script, "report", "--flows-file", flowsFile, "--results", path.join(dir, "results.tsv"), "--screens", screens, "--out", dir],
        { encoding: "utf8", env },
    );
    assert.equal(run.status, 1, run.stderr);
    const report = JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8"));
    assert.equal(report.commit, "deadbeef");
    assert.deepEqual(
        report.flows.map((flow) => [flow.name, flow.status]),
        [
            ["01_tabs", "passed"],
            ["02_import", "failed"],
        ],
    );
    assert.match(fs.readFileSync(path.join(dir, "report.md"), "utf8"), /❌ failed/);
});

test("the CLI rejects an unknown flow with a non-zero exit", () => {
    const run = spawnSync(process.execPath, [script, "select", "--flows", "nope"], { encoding: "utf8" });
    assert.equal(run.status, 2);
    assert.match(run.stderr, /Unknown flow/);
});

test("layout problems fail a run whose flows all passed", () => {
    const flow = parseFlow("appId: a\nname: A\n---\n- launchApp\n", "01_a.yaml");
    const passed = { flows: [flow], results: parseResults("01_a\tpassed\t1"), screenshots: new Set() };

    const clean = buildReport({ ...passed, audit: { screens: ["light/01_home"], problems: [] } });
    assert.equal(clean.result, "passed");
    assert.match(renderMarkdown(clean), /Layout audit: 1 screens/);

    const broken = buildReport({
        ...passed,
        audit: {
            screens: ["light/01_home"],
            problems: [{ screen: "light/01_home", rule: "overlap", message: '"a" and "b" overlap' }],
        },
    });
    assert.equal(broken.result, "failed");
    assert.match(renderMarkdown(broken), /UI light\/01_home: overlap: "a" and "b" overlap/);

    assert.equal(buildReport({ ...passed, audit: readAudit("/nonexistent/ui-audit.json") }).result, "failed");
    assert.equal(readAudit(""), undefined);
});
