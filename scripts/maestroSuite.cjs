#!/usr/bin/env node
// Flow selection and the run report for .github/workflows/ios-simulator.yml.
//
//   node scripts/maestroSuite.cjs select --suite smoke|full [--flows "03_detail_and_search 05_techniques"]
//       Prints the selected flow files, one per line, in file-name order.
//   node scripts/maestroSuite.cjs report --flows-file F --results R --screens DIR --out DIR [--audit F]
//       Writes report.json and report.md (and the job summary on Actions) and exits 1
//       unless every selected flow passed with all of its screenshots and the layout
//       audit (scripts/uiLayoutAudit.cjs), when it was asked for, found nothing.
//
// A flow joins the smoke suite through `tags: [smoke]` in its Maestro header. A flow
// tagged needs-import works on the video 02_import leaves behind, so asking for it by
// name pulls 02_import in as well. See docs/spec/verification-and-release.md.

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");
const FLOW_DIR = path.join(repoRoot, ".maestro");
const SUITES = ["smoke", "full"];
const IMPORT_FLOW = "02_import";

/** Reads the header (before `---`) and the takeScreenshot names of one flow file. */
function parseFlow(text, file) {
    const lines = text.split(/\r?\n/);
    const separator = lines.findIndex((line) => line.trim() === "---");
    const header = separator === -1 ? [] : lines.slice(0, separator);
    const body = separator === -1 ? lines : lines.slice(separator + 1);

    let title = null;
    const tags = [];
    for (let i = 0; i < header.length; i++) {
        const line = header[i];
        const nameMatch = /^name:\s*(.+?)\s*$/.exec(line);
        if (nameMatch) title = nameMatch[1].replace(/^["']|["']$/g, "");
        const inline = /^tags:\s*\[(.*)\]\s*$/.exec(line);
        if (inline) {
            tags.push(...inline[1].split(",").map((tag) => tag.trim()).filter(Boolean));
            continue;
        }
        if (/^tags:\s*$/.test(line)) {
            for (let j = i + 1; j < header.length; j++) {
                const item = /^\s+-\s*(\S+)\s*$/.exec(header[j]);
                if (!item) break;
                tags.push(item[1]);
            }
        }
    }

    const screenshots = [];
    for (const line of body) {
        const shot = /^\s*-\s*takeScreenshot:\s*["']?([^"'\s#]+)["']?\s*(#.*)?$/.exec(line);
        if (shot) screenshots.push(shot[1]);
    }

    return { name: path.basename(file, ".yaml"), file, title, tags, screenshots };
}

/** Every top-level flow in `dir`, in file-name order. Subflows live in a subdirectory. */
function loadFlows(dir = FLOW_DIR) {
    return fs
        .readdirSync(dir)
        .filter((entry) => entry.endsWith(".yaml"))
        .sort()
        .map((entry) => {
            const file = path.join(dir, entry);
            return parseFlow(fs.readFileSync(file, "utf8"), file);
        });
}

function splitNames(names) {
    return (names ?? "")
        .split(/[\s,]+/)
        .map((name) => name.replace(/\.yaml$/, ""))
        .filter(Boolean);
}

/**
 * The flows a run executes. Explicit names win over the suite; unknown names and
 * unknown suites throw so a typo fails the run before the build starts.
 */
function selectFlows(flows, { suite = "smoke", names = "" } = {}) {
    const requested = splitNames(names);
    if (requested.length > 0) {
        const known = new Set(flows.map((flow) => flow.name));
        const unknown = requested.filter((name) => !known.has(name));
        if (unknown.length > 0) {
            throw new Error(`Unknown flow(s): ${unknown.join(", ")}. Known: ${[...known].join(", ")}`);
        }
        const wanted = new Set(requested);
        if (flows.some((flow) => wanted.has(flow.name) && flow.tags.includes("needs-import"))) {
            wanted.add(IMPORT_FLOW);
        }
        return flows.filter((flow) => wanted.has(flow.name));
    }
    if (!SUITES.includes(suite)) {
        throw new Error(`Unknown suite "${suite}". Use one of: ${SUITES.join(", ")}`);
    }
    const selected = suite === "full" ? flows : flows.filter((flow) => flow.tags.includes("smoke"));
    if (selected.length === 0) throw new Error(`Suite "${suite}" selects no flows`);
    return selected;
}

/** Lines of `name<TAB>status<TAB>seconds` written by the workflow after each flow. */
function parseResults(text) {
    const results = new Map();
    for (const line of (text ?? "").split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [name, status, seconds] = line.split("\t");
        results.set(name, { status, seconds: Number(seconds) || 0 });
    }
    return results;
}

/** Combines the selection, the per-flow results and the screenshots on disk. */
function buildReport({ flows, results, screenshots, audit, meta = {} }) {
    const problems = [];
    if (meta.buildOutcome && meta.buildOutcome !== "success") {
        problems.push(`The simulator build did not succeed (${meta.buildOutcome}).`);
    }
    if (flows.length === 0) problems.push("No flows were selected.");

    const flowReports = flows.map((flow) => {
        const result = results.get(flow.name);
        let status = result ? result.status : "not-run";
        const missingScreenshots =
            status === "passed" ? flow.screenshots.filter((shot) => !screenshots.has(`${shot}.png`)) : [];
        if (status === "passed" && missingScreenshots.length > 0) {
            status = "failed";
            problems.push(`${flow.name} passed but is missing screenshots: ${missingScreenshots.join(", ")}.`);
        } else if (status === "not-run") {
            problems.push(`${flow.name} has no result.`);
        } else if (status !== "passed") {
            problems.push(`${flow.name} ${status}.`);
        }
        return {
            name: flow.name,
            title: flow.title,
            tags: flow.tags,
            status,
            seconds: result ? result.seconds : null,
            expectedScreenshots: flow.screenshots.length,
            missingScreenshots,
        };
    });

    if (audit) {
        problems.push(
            ...audit.problems.map(({ screen, rule, message }) => `UI ${screen}: ${rule}: ${message}`)
        );
    }

    return {
        result: problems.length === 0 ? "passed" : "failed",
        problems,
        ...meta,
        ...(audit ? { auditedScreens: audit.screens.length } : {}),
        flows: flowReports,
    };
}

function renderMarkdown(report) {
    const icon = { passed: "✅", failed: "❌", timeout: "⏱️", "not-run": "⏭️" };
    const lines = [
        `# iOS simulator: ${report.result === "passed" ? "✅ passed" : "❌ failed"}`,
        "",
        `| | |`,
        `| --- | --- |`,
        `| Commit | \`${report.commit ?? "?"}\` (${report.ref ?? "?"}) |`,
        `| Event / suite | ${report.event ?? "?"} / ${report.suite ?? "?"}${report.requestedFlows ? ` (flows: ${report.requestedFlows})` : ""} |`,
        `| Run | ${report.runUrl ?? "?"} (attempt ${report.runAttempt ?? "?"}) |`,
        `| Runner | macOS ${report.macos ?? "?"}, ${report.xcode ?? "Xcode ?"} |`,
        `| Simulator | ${report.device ?? "?"}, ${report.runtime ?? "?"}, ${report.locale ?? "?"}, ${report.timeZone ?? "?"} |`,
        "",
        "| Flow | Status | Seconds | Screenshots |",
        "| --- | --- | --- | --- |",
    ];
    for (const flow of report.flows) {
        const shots =
            flow.missingScreenshots.length > 0
                ? `missing ${flow.missingScreenshots.join(", ")}`
                : `${flow.expectedScreenshots}`;
        lines.push(
            `| ${flow.name}${flow.title ? ` (${flow.title})` : ""} | ${icon[flow.status] ?? ""} ${flow.status} | ${flow.seconds ?? ""} | ${shots} |`,
        );
    }
    if (report.auditedScreens !== undefined) {
        lines.push("", `Layout audit: ${report.auditedScreens} screens in \`ui/\` (light, dark and large text).`);
    }
    if (report.problems.length > 0) {
        lines.push("", "## Problems", "", ...report.problems.map((problem) => `- ${problem}`));
    }
    lines.push(
        "",
        "Screenshots are in `screens/`; a green run still needs them looked at (docs/spec/verification-and-release.md).",
    );
    return `${lines.join("\n")}\n`;
}

/** The audit result; a requested audit that left no file is a problem of its own. */
function readAudit(file) {
    if (!file) return undefined;
    const text = readIfExists(file);
    if (text) return JSON.parse(text);
    return { screens: [], problems: [{ screen: "-", rule: "missing", message: "the layout audit did not run" }] };
}

function metaFromEnv(env = process.env) {
    const runUrl =
        env.GITHUB_RUN_ID && env.GITHUB_REPOSITORY
            ? `${env.GITHUB_SERVER_URL ?? "https://github.com"}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
            : undefined;
    return {
        generatedAt: new Date().toISOString(),
        commit: env.GITHUB_SHA,
        ref: env.GITHUB_REF,
        event: env.GITHUB_EVENT_NAME,
        suite: env.SUITE,
        requestedFlows: env.REQUESTED_FLOWS || undefined,
        runId: env.GITHUB_RUN_ID,
        runAttempt: env.GITHUB_RUN_ATTEMPT,
        runUrl,
        buildOutcome: env.BUILD_OUTCOME || undefined,
        macos: env.MACOS_VERSION,
        xcode: env.XCODE_VERSION,
        device: env.SIM_DEVICE,
        runtime: env.SIM_RUNTIME,
        locale: env.SIM_LOCALE,
        timeZone: env.SIM_TIME_ZONE,
    };
}

function parseArgs(argv) {
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        const match = /^--(.+)$/.exec(argv[i]);
        if (!match) throw new Error(`Unexpected argument: ${argv[i]}`);
        args[match[1]] = argv[i + 1] ?? "";
        i++;
    }
    return args;
}

function readIfExists(file) {
    return file && fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

function main(argv) {
    const [command, ...rest] = argv;
    const args = parseArgs(rest);

    if (command === "select") {
        const selected = selectFlows(loadFlows(args.dir || FLOW_DIR), { suite: args.suite || "smoke", names: args.flows });
        process.stdout.write(`${selected.map((flow) => flow.file).join("\n")}\n`);
        return 0;
    }

    if (command === "report") {
        const flowFiles = readIfExists(args["flows-file"]).split(/\r?\n/).filter(Boolean);
        const flows = flowFiles.map((file) => parseFlow(fs.readFileSync(file, "utf8"), file));
        const screenshots = new Set(
            args.screens && fs.existsSync(args.screens) ? fs.readdirSync(args.screens) : [],
        );
        const report = buildReport({
            flows,
            results: parseResults(readIfExists(args.results)),
            screenshots,
            audit: readAudit(args.audit),
            meta: metaFromEnv(),
        });
        const markdown = renderMarkdown(report);
        fs.mkdirSync(args.out, { recursive: true });
        fs.writeFileSync(path.join(args.out, "report.json"), `${JSON.stringify(report, null, 4)}\n`);
        fs.writeFileSync(path.join(args.out, "report.md"), markdown);
        if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
        process.stdout.write(markdown);
        return report.result === "passed" ? 0 : 1;
    }

    throw new Error(`Unknown command "${command ?? ""}". Use select or report.`);
}

module.exports = { parseFlow, loadFlows, selectFlows, parseResults, buildReport, readAudit, renderMarkdown };

if (require.main === module) {
    try {
        process.exitCode = main(process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 2;
    }
}
