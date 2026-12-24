// useCalendarEnhanced across midnight (#111). iOS can suspend the app overnight, so the
// hook stays mounted while the clock moves on. The displayed week used to be an offset
// from a "today" that was read once.

process.env.TZ = "Asia/Tokyo";

const assert = require("node:assert/strict");
const test = require("node:test");

const { createHookHarness } = require("./helpers/hookHarness.cjs");

const SUNDAY = new Date(2026, 11, 20, 22, 0, 0);
const MONDAY = new Date(2026, 11, 21, 8, 0, 0);

function mountCalendar(context) {
    context.mock.timers.enable({ apis: ["Date"], now: SUNDAY });
    const focusEffects = new Set();
    const appStateListeners = new Set();
    const harness = createHookHarness({
        stubs: {
            "expo-router": {
                useFocusEffect: (effect) => {
                    focusEffects.add(effect);
                    harness.react.useEffect(() => effect(), [effect]);
                },
            },
            "react-native": {
                AppState: {
                    addEventListener: (_event, listener) => {
                        appStateListeners.add(listener);
                        return { remove: () => appStateListeners.delete(listener) };
                    },
                },
            },
            "@/i18n/useTranslation": { useTranslation: () => ({ t: String, locale: "ja" }) },
            "@/hooks/useAppPreference": { useAppPreference: () => ["monday", () => {}] },
            "@/hooks/useVideos": { useVideos: () => ({ videos: [], isLoading: false }) },
            "@/database/repositories/diaryEntryRepository": {
                getDiaryDateKeysInRange: async () => [],
            },
        },
    });
    const calendar = harness.mount(() =>
        harness.load("hooks/useCalendarEnhanced.ts").useCalendarEnhanced()
    );
    return {
        calendar,
        week: () => calendar.current.weekDates.map((date) => `${date.getMonth() + 1}/${date.getDate()}`),
        toMonday: () => context.mock.timers.setTime(MONDAY.getTime()),
        focus: () => focusEffects.forEach((effect) => effect()),
        activate: () => appStateListeners.forEach((listener) => listener("active")),
        appStateListeners,
    };
}

test("the next week follows the displayed one after midnight", (context) => {
    const { calendar, week, toMonday } = mountCalendar(context);
    calendar.current.toggleViewMode();
    assert.equal(week()[0], "12/14");
    toMonday();
    calendar.current.nextWeek();
    assert.equal(week()[0], "12/21");
    calendar.current.prevWeek();
    assert.equal(week()[0], "12/14");
});

test("switching to the week view shows the selected day after midnight", (context) => {
    const { calendar, week, toMonday } = mountCalendar(context);
    toMonday();
    calendar.current.setSelectedDay(21);
    calendar.current.toggleViewMode();
    assert.ok(week().includes("12/21"), week().join(" "));
});

test("today moves on when the tab gains focus or the app becomes active", (context) => {
    for (const event of ["focus", "activate"]) {
        const world = mountCalendar(context);
        assert.equal(world.calendar.current.todayKey, "2026-12-20");
        world.toMonday();
        world[event]();
        assert.equal(world.calendar.current.todayKey, "2026-12-21", event);
        world.calendar.unmount();
        assert.equal(world.appStateListeners.size, 0);
        context.mock.timers.reset();
    }
});
