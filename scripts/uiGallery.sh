#!/usr/bin/env bash
# Opens every screen on a booted simulator in light, dark and large text, and saves
# a screenshot and the element hierarchy of each for scripts/uiLayoutAudit.cjs.
#
#   scripts/uiGallery.sh UDID OUT_DIR DEBUG_DIR
#
# Runs in .github/workflows/ios-simulator.yml after the flows, because it works on the
# videos they imported and then fills the app's database with copies of them: a library
# of three videos hides most layout mistakes. Needs Maestro on PATH.
set -euo pipefail

udid=$1
out=$2
debug=$3
app=com.kmch4n.snowlog
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out" "$debug"

# Allow snowlog:// links without the "Open in SnowLog?" prompt. Written through the
# simulator's own `defaults`, because its preferences daemon ignores a file changed from
# outside while it runs. The flow then answers the prompt if it appears all the same.
xcrun simctl spawn "$udid" defaults write com.apple.launchservices.schemeapproval \
    "com.apple.CoreSimulator.CoreSimulatorBridge-->snowlog" -string "$app"
xcrun simctl openurl "$udid" "snowlog:///settings"
maestro --device "$udid" test "$here/../.maestro/gallery/approve_links.yaml" \
    --debug-output "$debug/gallery_approve_links" < /dev/null

database="$(xcrun simctl get_app_container "$udid" "$app" data)/Documents/SQLite/snowlog.db"
xcrun simctl terminate "$udid" "$app" 2>/dev/null || true
sleep 2
video=$(sqlite3 "$database" "SELECT id FROM videos WHERE id NOT LIKE 'gallery-%' ORDER BY captured_at DESC LIMIT 1;")
[ -n "$video" ] || { echo "no imported video to work on" >&2; exit 1; }
sqlite3 "$database" < "$here/uiGalleryFixture.sql"
sqlite3 "$database" "SELECT count(*) || ' videos in the gallery library' FROM videos;"

# name and route, in the order of the tabs and then the pushed screens
screens=(
    "01_home /"
    "02_dashboard /dashboard"
    "03_calendar /calendar"
    "04_search /search"
    "05_settings /settings"
    "06_detail /video/$video"
    "07_import /video-import"
    "08_techniques /settings/techniques"
    "09_tags /settings/tags"
    "10_favorite_resorts /settings/favorite-resorts"
    "11_calendar_settings /settings/calendar"
    "12_duplicates /settings/duplicate-candidates"
)

shoot() { # variant with_hierarchy
    mkdir -p "$out/$1"
    for entry in "${screens[@]}"; do
        read -r name route <<< "$entry"
        # A cold start per screen keeps one screen's state out of the next.
        xcrun simctl terminate "$udid" "$app" 2>/dev/null || true
        xcrun simctl launch "$udid" "$app" > /dev/null
        sleep 4
        [ "$route" = "/" ] || xcrun simctl openurl "$udid" "snowlog://$route"
        sleep 4
        xcrun simctl io "$udid" screenshot "$out/$1/$name.png" > /dev/null 2>&1
        [ "$2" = no ] || maestro --device "$udid" hierarchy < /dev/null > "$out/$1/$name.json"
    done
}

# States a link cannot open: menus, selection, scrolled content, the diary sheet.
drive() { # variant
    xcrun simctl terminate "$udid" "$app" 2>/dev/null || true
    touch "$debug/started_$1"
    maestro --device "$udid" test "$here/../.maestro/gallery/states.yaml" \
        --debug-output "$debug/gallery_$1" < /dev/null || status=1
    # Where takeScreenshot writes depends on the Maestro version.
    find "$debug/gallery_$1" "$here/../.maestro" "$HOME/.maestro/tests" \
        -name "state_*.png" -newer "$debug/started_$1" -exec cp {} "$out/$1/" \; 2>/dev/null || true
}

status=0
xcrun simctl ui "$udid" appearance light
shoot light yes
drive light

# Dark mode moves nothing, so screenshots are enough.
xcrun simctl ui "$udid" appearance dark
shoot dark no
drive dark
xcrun simctl ui "$udid" appearance light

xcrun simctl ui "$udid" content_size extra-extra-extra-large
shoot large yes
xcrun simctl ui "$udid" content_size large

exit "$status"
