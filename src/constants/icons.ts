import type { IconName } from "@/components/ui/Icon";

/**
 * Centralized SF Symbol / Material Symbol name catalog used by the Icon
 * wrapper. Keeping definitions in one place prevents drift across surfaces
 * and gives every call site the same iOS / Android / web triplet.
 */
export const IconNames = {
    starFill: { ios: "star.fill", android: "star", web: "star" },
    starOutline: { ios: "star", android: "star_outline", web: "star_outline" },
    photo: { ios: "photo", android: "image", web: "image" },
    checkmark: { ios: "checkmark", android: "check", web: "check" },
    xmark: { ios: "xmark", android: "close", web: "close" },
    chevronLeft: {
        ios: "chevron.left",
        android: "chevron_left",
        web: "chevron_left",
    },
    chevronRight: {
        ios: "chevron.right",
        android: "chevron_right",
        web: "chevron_right",
    },
    trash: { ios: "trash", android: "delete", web: "delete" },
    share: { ios: "square.and.arrow.up", android: "ios_share", web: "ios_share" },
    restore: {
        ios: "square.and.arrow.down",
        android: "file_download",
        web: "file_download",
    },
    warning: {
        ios: "exclamationmark.triangle.fill",
        android: "warning",
        web: "warning",
    },
    plus: { ios: "plus", android: "add", web: "add" },
    more: { ios: "ellipsis", android: "more_horiz", web: "more_horiz" },
    select: { ios: "checkmark.circle", android: "check_circle", web: "check_circle" },
    grid: { ios: "square.grid.2x2", android: "grid_view", web: "grid_view" },
    list: { ios: "list.bullet", android: "list", web: "list" },
    video: { ios: "video", android: "videocam", web: "videocam" },
    videoAdd: { ios: "video.badge.plus", android: "video_call", web: "video_call" },
    chart: { ios: "chart.bar.xaxis", android: "bar_chart", web: "bar_chart" },
    search: { ios: "magnifyingglass", android: "search", web: "search" },
    clearCircle: { ios: "xmark.circle.fill", android: "cancel", web: "cancel" },
    pin: { ios: "mappin.and.ellipse", android: "location_on", web: "location_on" },
    skiing: { ios: "figure.skiing.downhill", android: "downhill_skiing", web: "downhill_skiing" },
    tag: { ios: "tag.fill", android: "sell", web: "sell" },
    calendar: { ios: "calendar", android: "calendar_today", web: "calendar_today" },
    duplicate: { ios: "square.on.square", android: "content_copy", web: "content_copy" },
    diary: { ios: "book.closed.fill", android: "menu_book", web: "menu_book" },
    pencil: { ios: "square.and.pencil", android: "edit", web: "edit" },
    openExternal: { ios: "arrow.up.forward.app", android: "open_in_new", web: "open_in_new" },
    chevronDown: { ios: "chevron.down", android: "expand_more", web: "expand_more" },
    chevronUp: { ios: "chevron.up", android: "expand_less", web: "expand_less" },
    clock: { ios: "clock", android: "schedule", web: "schedule" },
    stack: { ios: "square.stack.3d.up.fill", android: "library_add", web: "library_add" },
    dragHandle: { ios: "line.3.horizontal", android: "drag_handle", web: "drag_handle" },
} as const satisfies Record<string, IconName>;
