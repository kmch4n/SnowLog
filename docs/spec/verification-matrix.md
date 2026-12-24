# Verification Matrix

Which evidence covers each user journey and invariant, and what nothing covers yet (Issue #96). Use it to pick the check for a change and to state the remaining risk of a pull request. How to run each check is in [Verification and releases](verification-and-release.md).

## Reading the matrix

| Mark | Meaning |
| --- | --- |
| **Sim** | A Maestro flow asserts it on the iOS simulator, against the real app and a real Photos library |
| **Node** | A test under `scripts/tests/` asserts it. Repository tests run the shipped SQL on real SQLite; Photos, files and native code are fakes |
| **XCTest** | A Swift test of `modules/snowlog-media` asserts it on EAS |
| **Web** | The browser smoke renders the route from mock data. Never evidence for Photos, SQLite or native behavior |
| **Shot** | Only visible in a simulator screenshot; someone or an agent has to look at it |
| **Device** | Only a real iPhone can show it, and no automated run does |
| **None** | No evidence. State it as an unverified risk when a change touches it |

A fake counts for the logic around it, not for the service it replaces. "The importer handles an iCloud error" is Node evidence; "an iCloud-only movie downloads" is Device.

## User journeys

| Journey | Evidence | Not covered |
| --- | --- | --- |
| Fresh install, five tabs | Sim `01_tabs` (Japanese), `14_english`; Web | |
| Single import, GPS suggestion | Sim `02_import`; Node `importService`, `importHooks`, `geoUtils` | iCloud-only movie: Device |
| First-frame preview, thumbnails | Shot `12_selected.png` | Codec, HDR and slow-motion variants: Device |
| Bulk import, skip, GPS confirmation | Sim `07_bulk_import`; Node `bulkImportGpsGroups`, `bulkImportProgressUtils` | |
| Stopping a batch | Node `importHooks`. No flow: twelve short movies are imported before a tap on Stop arrives, so a flow races the import | Stopping during an iCloud download: Device |
| Failed import leaves nothing behind | Node `importService`, `importHooks`, `pickScratchFiles` | Full disk: Device |
| Photos access denied | Sim `11_photos_denied` | |
| Limited Photos access, movie outside the selection | Sim `12_photos_limited`; Node `playbackSource`, `assetLookup` | Changing the selection while the app runs: None |
| Title and memo autosave | Sim `03_detail_and_search`; Node `debouncedTask` | |
| Capture date edit: title, Home, Calendar, season | Sim `08_capture_date`; Node `capturedAtEdit`, `defaultTitle`, `videoCapturedAt` | |
| Resort edit | Sim `04_resort_input` | |
| Techniques and tags | Sim `05_techniques`, `06_tags`; Node `techniqueSeeding`, `tagRepository`, `deleteCustomTag` | Reordering techniques by drag: None |
| Favorite, delete, original stays in Photos | Sim `09_favorite_and_delete`; Node `videoDeletionOrder` | Swipe to delete and bulk selection on Home: Node source checks only (`homeSwipeDelete`) |
| Search | Sim `03_detail_and_search`; Node `videoSearch`, `searchRouteParams` | |
| Diary | Sim `10_diary`; Node `diaryEntryRepository` | |
| Dashboard | Sim `08_capture_date` (season); Node `dashboardStats`, `dateUtils` | Chart drawing: Shot |
| Playback, download on request, retry | Sim `03_detail_and_search` (a movie on the device shows no notice); Node `playbackHook`; Shot `21_detail_reopened.png` shows the player | Playback start, audio and iCloud streaming: Device |
| Duplicate candidates, favorite resorts, week start | Node `duplicateDetectionService`, `duplicateSelection`, `calendarUtils`; Web | The screens on iOS: None |

## Invariants

| Invariant | Evidence | Not covered |
| --- | --- | --- |
| Upgrade keeps rows, tags and copies | Node `videoStorageMigration` replays `drizzle/` over a pre-0008 database; `videoStorageBackfill`, `migrationForeignKeys` | Installing a new build over an old one: None |
| Storage backfill runs before cleanup | Reading `src/app/_layout.tsx` | An automated check of the order: None |
| Rows are deleted before files | Node `videoDeletionOrder` | |
| Cleanup spares new and protected files | Node `orphanCleanupRun`, `importService` | |
| Startup repair leaves a user-set date alone | Sim `08_capture_date`; Node `videoCapturedAt` | |
| Missing access is not a missing file | Sim `11_photos_denied`; Node `playbackSource`, `playbackHook` | |
| Data survives a relaunch | Sim `05`, `06`, `08`, `09`, `10` | Force quit in the middle of a write: None |
| Seasons and local dates | Node `dateUtils`, `calendarUtils` in Asia/Tokyo; `dashboardStats` | |
| Locale tables match | Node `i18nKeys`, `i18nPlural`; TypeScript | Layout of long English text: Shot |
| Web shims match | Node `webShimParity`, `webEmptyModules`; Web | |
| Media transfer rules (not wired) | XCTest; Node `videoTransfer*`, `mediaPolicy*`, `snowlogMediaContract` | PhotoKit adapters do not exist yet (Issue #86) |

## Real iPhone only

These need a real iPhone, and most need a real iCloud account. A simulator pass is not evidence for them.

| Scenario | Tracked in |
| --- | --- |
| Downloading and playing an iCloud-only movie, slow or failing network | #86, #70 |
| Wi-Fi to cellular transitions and the bytes used | #86, #70 |
| Whether Photos identifiers survive an iCloud Backup restore | #85 |
| Edited, slow-motion, HDR and long movies | #86 |
| Haptics, performance, VoiceOver on hardware | `docs/verification/` |

## Fixtures

- Movies: `.maestro/media/` (Hakuba with GPS, Zao with GPS, one without), three dates on both sides of a month and in one season. `scripts/make_maestro_media.sh` rebuilds them.
- Flows that need an empty app start with `clearState: true`. Flows tagged `needs-import` build on `02_import`.
- Databases: the repository harness in `scripts/tests/helpers/` builds any schema version from `drizzle/`.
- No fixture is part of the app bundle.

## Keeping it current

Update the row when a flow or test starts or stops covering a journey. A change that touches a **None** or **Device** cell names that cell in its pull request as an unverified risk. Do not replace it with a general request to try the app on an iPhone.
