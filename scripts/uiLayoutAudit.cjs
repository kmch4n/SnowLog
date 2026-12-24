#!/usr/bin/env node
// Finds broken layouts in the screens that scripts/uiGallery.sh opened.
//
//   node scripts/uiLayoutAudit.cjs DIR [--out FILE]
//       Reads every <variant>/<screen>.json below DIR (`maestro hierarchy` output),
//       prints the problems, writes them to FILE as JSON and exits 1 if there are any.
//
// The hierarchy lists accessible elements with their on-screen bounds, so it can show
// that something is off the screen, collapsed, too small to tap, drawn over something
// else, or missing. It cannot show clipped text or colours: look at the screenshots.

"use strict";

const fs = require("node:fs");
const path = require("node:path");

/**
 * Smallest side of a control. Controls below 44 pt widen their touch area with
 * hitSlop, which bounds do not include; nothing in the app may look smaller than this.
 */
const MIN_CONTROL = 36;
/** Elements a rendered screen has at the very least (its title and one more). */
const MIN_ELEMENTS = 2;
/** Overlap thinner than this is rounding or a hairline. */
const OVERLAP_TOLERANCE = 4;
/** Share of the smaller element that must be covered. */
const OVERLAP_SHARE = 0.15;

const STATUS_BAR_HEIGHT = 60;
const SCROLL_INDICATOR = /スクロールバー|scroll bar/i;
const TAB_BAR = /^(タブバー|Tab Bar)$/;
/** UIKit's dimming behind the bars; drawn past the edges by design. */
const SYSTEM_DECORATION = /^AdditionalDimmingOverlay$/;
/**
 * Label or id that only the named gallery screen has. Without it a screenshot of
 * something else, such as a system prompt over Home, would pass as a sound screen.
 */
const SCREEN_MARKERS = {
    "01_home": /^video-card$/,
    "02_dashboard": /^ダッシュボード$/,
    "03_calendar": /^\d+年\s?\d+月, /,
    "04_search": /^search-input$/,
    "05_settings": /^滑走種別, /,
    "06_detail": /^detail-title-input$/,
    "07_import": /^import-pick-video$/,
    "08_techniques": /^滑走種別の管理$/,
    "09_tags": /^タグの管理$/,
    "10_favorite_resorts": /^resort-search-input$/,
    "11_calendar_settings": /^カレンダー設定$/,
    "12_duplicates": /^重複の候補$/,
};
const ERROR_TEXT = /問題が発生しました|Something went wrong/;

function parseBounds(text) {
    const match = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(text ?? "");
    if (!match) return null;
    const [left, top, right, bottom] = match.slice(1).map(Number);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function labelOf(attributes) {
    return attributes.accessibilityText || attributes.text || attributes.hintText || "";
}

/** Labelled or identified elements of the app, without indicators and the status bar. */
function collectElements(root) {
    const elements = [];
    let screen = null;

    function visit(node, ancestors, zone) {
        const attributes = node.attributes ?? {};
        const bounds = parseBounds(attributes.bounds);
        const label = labelOf(attributes);
        const id = attributes["resource-id"] || "";
        if (!screen && bounds && bounds.width > 0 && bounds.height > 0) screen = bounds;

        if (SCROLL_INDICATOR.test(label) || SYSTEM_DECORATION.test(id)) return;
        let nextZone = zone;
        if (TAB_BAR.test(label)) nextZone = "tabBar";
        // UINavigationBar: full width, directly below the status bar, named after the title.
        else if (
            zone === "content" && id && !label && bounds && screen
            && bounds.width >= screen.width && bounds.top <= 64 && bounds.height <= 120
        ) nextZone = "navBar";

        let chain = ancestors;
        const isScreen = bounds && screen
            && bounds.width >= screen.width && bounds.height >= screen.height;
        const isStatusBar = bounds && bounds.bottom <= STATUS_BAR_HEIGHT && bounds.height < 30;
        if ((label || id) && bounds && !isScreen && !isStatusBar) {
            const element = { label, id, bounds, zone: nextZone, ancestors };
            elements.push(element);
            chain = [...ancestors, element];
        }
        const widerThanScreen = bounds && screen && bounds.width > screen.width + 1;
        for (const child of node.children ?? []) {
            const before = elements.length;
            visit(child, chain, nextZone);
            // Content of a horizontal scroller runs off the screen by design.
            if (widerThanScreen) for (const e of elements.slice(before)) e.scrollsSideways = true;
        }
    }

    visit(root, [], "content");
    return { elements, screen };
}

function describe(element) {
    const name = element.label.replace(/\s+/g, " ").slice(0, 40) || element.id;
    const { left, top, right, bottom } = element.bounds;
    return `"${name}" [${left},${top}][${right},${bottom}]`;
}

function overlapArea(a, b) {
    const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (width <= OVERLAP_TOLERANCE || height <= OVERLAP_TOLERANCE) return 0;
    return width * height;
}

/**
 * @param marker what the screen must contain to be the intended one
 * @returns {{ rule: string, message: string }[]}
 */
function auditHierarchy(root, marker) {
    const { elements, screen } = collectElements(root);
    if (!screen) return [{ rule: "empty", message: "the hierarchy has no screen" }];

    const problems = [];
    const add = (rule, message) => problems.push({ rule, message });
    const content = elements.filter((element) => element.zone === "content");

    if (marker && !elements.some((e) => e.zone !== "tabBar" && (marker.test(e.label) || marker.test(e.id)))) {
        add("wrong-screen", `nothing matches ${marker}, so this is another screen or a prompt`);
        return problems;
    }

    if (elements.filter((element) => element.zone !== "tabBar").length < MIN_ELEMENTS) {
        add("empty", "the screen shows almost nothing");
    }
    for (const element of elements) {
        if (ERROR_TEXT.test(element.label)) add("error-screen", `error text: ${describe(element)}`);
    }

    for (const element of elements) {
        const { bounds } = element;
        if (element.label && (bounds.width <= 1 || bounds.height <= 1)) {
            add("collapsed", `${describe(element)} has no size`);
            continue;
        }
        if (
            !element.scrollsSideways
            && (bounds.left < screen.left - 1 || bounds.right > screen.right + 1)
        ) {
            add("off-screen", `${describe(element)} runs past the screen edge`);
        }
    }

    // testIDs mark controls. One cut by the top or bottom edge while scrolling is fine.
    for (const element of content) {
        const { bounds } = element;
        if (!element.id || bounds.top <= screen.top || bounds.bottom >= screen.bottom) continue;
        if (bounds.width < MIN_CONTROL || bounds.height < MIN_CONTROL) {
            add("small-control", `${describe(element)} (${element.id}) is under ${MIN_CONTROL} pt`);
        }
    }

    const leaves = content.filter(
        (element) => element.label && !content.some((other) => other.ancestors.includes(element))
    );
    for (let i = 0; i < leaves.length; i++) {
        for (let j = i + 1; j < leaves.length; j++) {
            const [a, b] = [leaves[i], leaves[j]];
            const smaller = Math.min(
                a.bounds.width * a.bounds.height,
                b.bounds.width * b.bounds.height
            );
            if (overlapArea(a.bounds, b.bounds) > smaller * OVERLAP_SHARE) {
                add("overlap", `${describe(a)} and ${describe(b)} overlap`);
            }
        }
    }
    return problems;
}

/** Audits every hierarchy below `dir`. A gallery without any hierarchy is itself a problem. */
function auditDirectory(dir) {
    const files = fs.existsSync(dir)
        ? fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".json")).sort()
        : [];
    const problems = [];
    const screens = files.map((file) => file.replace(/\\/g, "/").replace(/\.json$/, ""));
    if (files.length === 0) problems.push({ screen: "-", rule: "empty", message: "no screens were captured" });
    files.forEach((file, index) => {
        let found;
        try {
            const marker = SCREEN_MARKERS[path.posix.basename(screens[index])];
            found = auditHierarchy(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")), marker);
        } catch (error) {
            found = [{ rule: "unreadable", message: error.message }];
        }
        problems.push(...found.map((problem) => ({ screen: screens[index], ...problem })));
    });
    return { screens, problems };
}

module.exports = { SCREEN_MARKERS, auditHierarchy, auditDirectory, collectElements, parseBounds };

if (require.main === module) {
    const [dir, flag, out] = process.argv.slice(2);
    if (!dir || (flag && (flag !== "--out" || !out))) {
        console.error("Usage: uiLayoutAudit.cjs DIR [--out FILE]");
        process.exit(2);
    }
    const result = auditDirectory(dir);
    if (out) fs.writeFileSync(out, `${JSON.stringify(result, null, 4)}\n`);
    for (const { screen, rule, message } of result.problems) console.log(`${screen}: ${rule}: ${message}`);
    console.log(`uiLayoutAudit: ${result.screens.length} screens, ${result.problems.length} problems`);
    process.exitCode = result.problems.length === 0 ? 0 : 1;
}
