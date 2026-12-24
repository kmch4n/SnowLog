// "See more" under the recent videos (#115). It opened Search without a filter, and
// Search kept the one from an earlier tap on a resort bar.

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness, findElements } = require("./helpers/hookHarness.cjs");

test("see more opens Search with the dates of the displayed season", () => {
    const pushed = [];
    const season = { startYear: 2025, label: "2025-26", dateFrom: 1000, dateTo: 2000 };
    const names = (...list) => Object.fromEntries(list.map((name) => [name, name]));
    const harness = createHookHarness({
        stubs: {
            "react-native": {
                ...names("ActivityIndicator", "ScrollView", "Text", "TouchableOpacity", "View"),
                StyleSheet: { create: (styles) => styles },
            },
            "expo-router": { useRouter: () => ({ push: (href) => pushed.push(href) }) },
            "@/i18n/useTranslation": { useTranslation: () => ({ t: String, locale: "ja" }) },
            "@/hooks/useDashboard": {
                useDashboard: () => ({
                    stats: {
                        summary: { totalVideoCount: 1 },
                        resortRanking: [],
                        techniqueDistribution: [],
                        monthlyTrend: [],
                        heatmapDays: [],
                        recentVideos: [{ id: "v1" }],
                    },
                    statsSeasonStartYear: 2025,
                    season,
                    availableSeasons: [season],
                }),
            },
            "@/components/VideoCardCompact": names("VideoCardCompact"),
            "@/components/dashboard/ActivityHeatmap": names("ActivityHeatmap"),
            "@/components/dashboard/DashboardSection": names("DashboardSection"),
            "@/components/dashboard/HorizontalBarChart": names("HorizontalBarChart"),
            "@/components/dashboard/MonthlyBarChart": names("MonthlyBarChart"),
            "@/components/dashboard/SummaryCards": names("SummaryCards"),
        },
    });
    const DashboardScreen = harness.load("app/(tabs)/dashboard/index.tsx").default;
    const screen = harness.mount(() => DashboardScreen({}));
    const [section] = findElements(
        screen.current,
        (node) => node.props.title === "dashboard.recentVideos"
    );
    section.props.rightAction.onPress();

    const { parseSearchRouteParams } = harness.load("utils/searchRouteParams.ts");
    const filter = parseSearchRouteParams(pushed[0].params ?? {});
    assert.ok(filter, "Search was opened without a filter");
    assert.deepEqual([filter.dateFrom, filter.dateTo], [1000, 2000]);
    assert.equal(filter.skiResortName, undefined);
});
