# Source Module Catalog

> **Baseline:** `c96517d`, reviewed 2026-12-09
> **Status:** Repository source index, not a second functional specification

This index enumerates the source-level implementation ownership across the Expo application, Swift media groundwork, Astro website, Remotion film and root utilities. It complements [Architecture](architecture.md), [Feature traceability](traceability.md), and [Verification](verification-and-release.md): those chapters define **behavior and invariants**, while this catalog answers **where to inspect a specific concern**.

Entries are short navigation descriptions, not invented call-graph or product-availability claims. An exported helper can be unreferenced by the shipping app. The relevant feature specification defines whether the code is *active*, *infrastructure only*, or *proposed*. Platform `.web.ts(x)` companions are listed separately because they may diverge from native implementation.

## Coverage and repository boundaries

The tracked baseline contains **154 application TS/TSX/JS source files under `src/`** (including the Web mock), **10 native Swift source/test files**, **16 Astro site source files**, **30 Remotion source/test files**, and **9 root helper scripts**. The Node test directory holds **54 direct test files plus one shared helper**. Static assets, data files, schema SQL snapshots, dependency locks and historical docs are outside this source-file inventory, but remain part of the repository.

The bundled resort data set is `src/constants/skiResorts.json` (378 rows at the reviewed baseline). The schema migration history lives in `drizzle/`; only the editable schema in `src/database/schema.ts` should be authored by hand. Native packaging metadata is in `modules/snowlog-media/expo-module.config.json` and the CocoaPods specs. See [Data model](data-model.md) before changing migrations.

## Expo Router screens

| Source file | Contract and responsibility |
| --- | --- |
| `src/app/_layout.tsx` | Native root initialization and stack; enforces migration barriers before rendering. |
| `src/app/_layout.web.tsx` | Browser entrypoint without native SQLite startup; hosts Web alerts. |
| `src/app/(tabs)/_layout.tsx` | Five-tab navigation through native platform tabs. |
| `src/app/(tabs)/index/_layout.tsx` | Home tab's nested navigation header. |
| `src/app/(tabs)/index/index.tsx` | Home resort sections, sort, favorites, selection, deletion and import entry. |
| `src/app/(tabs)/dashboard/_layout.tsx` | Dashboard nested navigation header. |
| `src/app/(tabs)/dashboard/index.tsx` | Season picker, charts, latest videos and search drill-down. |
| `src/app/(tabs)/calendar/_layout.tsx` | Calendar nested navigation header. |
| `src/app/(tabs)/calendar/index.tsx` | Month/week views, day selection, diary panel and gesture transitions. |
| `src/app/(tabs)/search/_layout.tsx` | Search nested navigation header. |
| `src/app/(tabs)/search/index.tsx` | Search filter state, routed filters and result list. |
| `src/app/(tabs)/settings/_layout.tsx` | Settings nested navigation header. |
| `src/app/(tabs)/settings/index.tsx` | Settings menu, maintenance cleanup confirmation and backup guidance. |
| `src/app/settings/calendar.tsx` | Week start selector persisted as a preference. |
| `src/app/settings/duplicate-candidates.tsx` | Duplicate groups, item selection and confirmed deletion. |
| `src/app/settings/favorite-resorts.tsx` | Manage saved resort suggestions. |
| `src/app/settings/tags.tsx` | Manage custom tags. |
| `src/app/settings/techniques.tsx` | Add, reorder and remove selectable technique names. |
| `src/app/video-import.tsx` | Native import screen: form fields, navigation blocking and layout over the import hooks. |
| `src/app/video-import.web.tsx` | Explicitly unsupported browser importer. |
| `src/app/video/[id].tsx` | Native playback, metadata editing and deletion. |
| `src/app/video/[id].web.tsx` | Simplified Web preview of a video record. |

## Shared screens and components

| Source file | Contract and responsibility |
| --- | --- |
| `src/components/BulkActionToolbar.tsx` | Floating glass capsule for the selection: cancel, count, favorite, delete. |
| `src/components/BulkImportPreparing.tsx` | Batch preparing view, shown after a delay, with the stop request. |
| `src/components/BulkImportProgress.tsx` | Batch import phase, progress and stop-request presentation. |
| `src/components/CapturedAtEditor.tsx` | Detail-screen capture date button and the date-and-time picker modal; writes only on Save. |
| `src/components/CalendarDayCell.tsx` | Day cell filled with the day's first frame; rings for selection and today, a bar for a diary entry. |
| `src/components/CalendarMonthGrid.tsx` | Month grid, weekday alignment and selected date. |
| `src/components/CalendarWeekStrip.tsx` | Week strip of selectable local dates. |
| `src/components/DiaryCard.tsx` | Persisted day's diary summary. |
| `src/components/DiaryEditModal.tsx` | Diary form state, optional attributes, autosave-on-close and deletion. |
| `src/components/DiaryOptionChips.tsx` | Single/multiple choice chips for diary metadata. |
| `src/components/ErrorBoundaryScreen.tsx` | Recoverable application failure UI. |
| `src/components/FilterBar.tsx` | Text, resort, tag and date filters with input debounce. |
| `src/components/GpsConfirmationDialog.tsx` | Confirm grouped resort assignments after batch import. |
| `src/components/RootStack.tsx` | Root navigator: screen registry, presentation and shared header options. |
| `src/components/SkiResortSearch.tsx` | Resort search, suggestions, favorites and free text. |
| `src/components/TagChip.tsx` | Styled tag display and optional remove action. |
| `src/components/TagSelector.tsx` | Tag selection and custom-tag creation for a video. |
| `src/components/TechniqueSelector.tsx` | Technique choices plus selected historical names. |
| `src/components/ThumbnailMigrationScreen.tsx` | Blocking progress UI while poster files are repaired. |
| `src/components/VideoCardCompact.tsx` | Video row with first frame, context menu, selection mark and trailing swipe delete. |
| `src/components/WebAlertHost.tsx` | Browser-compatible alert queue and confirm dialog. |
| `src/components/dashboard/ActivityHeatmap.tsx` | Daily density chart with date drill-down. |
| `src/components/dashboard/RankedBars.tsx` | Ranked rows with a figure, its unit and a comparison bar. |
| `src/components/dashboard/SeasonRidgeline.tsx` | Season silhouette: videos per quarter-month, the peak in alpenglow, ski days per month. |
| `src/components/dashboard/SeasonSummary.tsx` | Ski days, videos, resorts and footage totals of the season. |
| `src/components/library/LibraryHero.tsx` | Home's leading video, edge to edge under the bar; stands in for its section header. |
| `src/components/library/VideoCardFrame.tsx` | Press, selection, context menu and VoiceOver label shared by the hero and the tiles. |
| `src/components/library/VideoTile.tsx` | Grid tile, square in a pair or wide on its own. |
| `src/components/ui/GlassSurface.tsx` | Native Liquid Glass with safe opaque fallback. |
| `src/components/ui/GlassSurface.web.tsx` | Browser's opaque glass substitute. |
| `src/components/ui/Icon.tsx` | SF/Material symbols with mandatory text fallback. |
| `src/components/ui/PressableScale.tsx` | Animated press-in scale feedback. |
| `src/components/ui/AddRow.tsx` | Input and Add button docked above the keyboard on the management screens. |
| `src/components/ui/Button.tsx` | Capsule button: primary, soft, danger, dangerSoft, with a busy state. |
| `src/components/ui/Chip.tsx` | Capsule that toggles or picks a value. |
| `src/components/ui/EmptyState.tsx` | Symbol, message and action for a screen without content. |
| `src/components/ui/Group.tsx` | Inset rounded group with its title outside, and its row divider. |
| `src/components/ui/headerActions.tsx` | Navigation-bar buttons and menus: native bar items on iOS, plain buttons elsewhere. |
| `src/components/ui/Scrim.tsx` | Gradient that keeps text on footage legible. |
| `src/components/ui/SegmentedSwitch.tsx` | Two-way switch in Home's navigation bar. |
| `src/components/ui/SelectionMark.tsx` | Check mark over a selectable first frame. |
| `src/components/ui/SettingsRow.tsx` | Settings row with a coloured symbol tile. |
| `src/components/ui/SheetHeader.tsx` | Title row of a page sheet with close and confirm. |
| `src/components/ui/Thumbnail.tsx` | First frame with its missing-image placeholder. |

## Feature hooks

| Source file | Contract and responsibility |
| --- | --- |
| `src/hooks/useAppPreference.ts` | Read and update a string preference through focus-aware state. |
| `src/hooks/useBulkVideoImport.ts` | Batch import phases, per-item sequence, stop, progress, GPS confirmation and summary handoff. |
| `src/hooks/useAutosavedText.ts` | Debounced title/memo persistence, flush, status and seed semantics. |
| `src/hooks/useCalendarEnhanced.ts` | Calendar month/week state, day info and data refresh. |
| `src/hooks/useDashboard.ts` | Season selection, stats fetch and recent video enrichment. |
| `src/hooks/useDiaryEntry.ts` | Read, upsert and delete one diary by local date key. |
| `src/hooks/useFootageStatusBar.ts` | Light status bar while footage is behind it, automatic after scrolling past. |
| `src/hooks/useHeaderOptions.ts` | Navigation-bar options per platform and appearance. |
| `src/hooks/useKeyboardBottomInset.ts` | iOS keyboard overlap of a view, measured in window coordinates, as bottom padding. |
| `src/hooks/usePlaybackSource.ts` | Resolve reference/copy movie URI and availability/permission state. |
| `src/hooks/useSelectionMode.ts` | Selected-video set and transition into/out of bulk selection. |
| `src/hooks/useSingleVideoSave.ts` | Single import Save, same-day resort prompt and return. |
| `src/hooks/useSkiResortSuggestions.ts` | Suggestions from date context, recents and stored resorts. |
| `src/hooks/useToday.ts` | Current local day key, refreshed on focus and when the app becomes active. |
| `src/hooks/useVideoDetail.ts` | One video row, tags and metadata mutation, including the user-set capture date. |
| `src/hooks/useVideoLabel.ts` | VoiceOver label of a video card. |
| `src/hooks/useVideoSelection.ts` | Single pick: permission, picker, duplicate check, metadata, GPS suggestions, staging and preview. |
| `src/hooks/useVideos.ts` | Filtered library refresh, batched tags and stable list updates. |

## SQLite database and repositories

| Source file | Contract and responsibility |
| --- | --- |
| `src/database/index.ts` | Native SQLite singleton, change listeners, foreign keys and WAL. |
| `src/database/index.web.ts` | Side-effect-free Web DB placeholder for route evaluation. |
| `src/database/schema.ts` | Canonical Drizzle tables, columns, constraints and inferable types. |
| `src/database/repositories/appPreferenceRepository.ts` | Key/value preference read, upsert and delete. |
| `src/database/repositories/appPreferenceRepository.web.ts` | Web preference substitute. |
| `src/database/repositories/dashboardRepository.ts` | Season rows, recent videos and earliest capture lookup. |
| `src/database/repositories/dashboardRepository.web.ts` | Web dashboard substitute. |
| `src/database/repositories/diaryEntryRepository.ts` | Diary per-day CRUD and range/presence queries. |
| `src/database/repositories/diaryEntryRepository.web.ts` | Web diary substitute. |
| `src/database/repositories/favoriteResortRepository.ts` | Saved resort-name persistence. |
| `src/database/repositories/favoriteResortRepository.web.ts` | Web resort preference substitute. |
| `src/database/repositories/tagRepository.ts` | Tags, many-to-many associations and transactional deletion. |
| `src/database/repositories/tagRepository.web.ts` | Web tag and association substitute. |
| `src/database/repositories/techniqueOptionRepository.ts` | Choice insertion, deletion and atomic reordering. |
| `src/database/repositories/techniqueOptionRepository.web.ts` | Web technique choice substitute. |
| `src/database/repositories/videoRepository.ts` | Library CRUD, search, date filters and favorite changes. |
| `src/database/repositories/videoRepository.web.ts` | Web video CRUD and filtering substitute. |
| `src/database/repositories/videoStorageRepository.ts` | Atomic legacy ownership backfill with version marker. |
| `src/database/repositories/videoStorageRepository.web.ts` | Web storage migration substitute. |
| `src/database/repositories/videoTransferJobRepository.ts` | Durable transfer-job persistence/atomic commit groundwork. |
| `src/database/repositories/videoTransferJobRepository.web.ts` | Web transfer-job substitute; not a live queue. |

## Resource and domain services

| Source file | Contract and responsibility |
| --- | --- |
| `src/services/bulkImportSummaryService.ts` | Volatile handoff of batch results to the Home screen. |
| `src/services/duplicateDetectionService.ts` | Pairwise movie similarity and connected-group computation. |
| `src/services/hapticsService.ts` | Error-tolerant haptic feedback boundary. |
| `src/services/hapticsService.web.ts` | No-op/compatible haptic behavior on Web. |
| `src/services/importService.ts` | Current movie import, owned file staging, DB insertion and rollback. |
| `src/services/importStaging.ts` | Import cache directory, supported source URIs and staged copies. |
| `src/services/importService.web.ts` | Browser import service unsupported substitute. |
| `src/services/managedVideoFileService.ts` | Managed movie directory, copy, relative-path resolution and delete. |
| `src/services/managedVideoFileService.web.ts` | Web managed-file substitute. |
| `src/services/mediaMutationCoordinator.ts` | Pure serial operation queue and cancellation groundwork, not universal runtime wiring. |
| `src/services/mediaPolicyService.ts` | Storage/network priority persistence primitives, not exposed by current UI. |
| `src/services/mediaPolicyService.web.ts` | Web priority persistence substitute. |
| `src/services/mediaService.ts` | Expo Photos permissions, asset lookup and download retry. |
| `src/services/mediaService.web.ts` | Browser Photos substitute. |
| `src/services/orphanCleanupRun.ts` | Pure orphan enumeration, protection and reread-before-delete protocol. |
| `src/services/orphanedFileCleanupService.ts` | Native file cleanup adapter and five-minute grace. |
| `src/services/orphanedFileCleanupService.web.ts` | Web cleanup substitute. |
| `src/services/storageMigrationService.ts` | Mandatory storage-mode backfill barrier at boot. |
| `src/services/storageMigrationService.web.ts` | Web storage migration substitute. |
| `src/services/thumbnailMigrationService.ts` | Legacy poster normalization and missing thumbnail recovery. |
| `src/services/thumbnailMigrationService.web.ts` | Web thumbnail migration substitute. |
| `src/services/thumbnailService.ts` | JPEG generation, path resolution and safe removal. |
| `src/services/thumbnailService.web.ts` | Web thumbnail substitute. |
| `src/services/updateCheckService.ts` | Optional App Store Lookup API version prompt. |
| `src/services/videoDeletionOrder.ts` | Pure DB-first record and owned-file deletion ordering. |
| `src/services/videoDeletionService.ts` | Connect deletion protocol to real DB and file adapters. |
| `src/services/videoStorageBackfill.ts` | Pure legacy reference/copy path backfill plan. |
| `src/services/videoTransferJob.ts` | Pure incomplete-transfer state machine and payload validation. |
| `src/services/videoTransferRecovery.ts` | Pure crash-reconciliation plan, currently not called on startup. |
| `src/services/videoTransferRunner.ts` | Pure injected verified-file promotion and DB-commit protocol. |

## Pure utilities and boundary rules

| Source file | Contract and responsibility |
| --- | --- |
| `src/utils/assetId.ts` | Synthetic Photos identity prefix recognition and creation rules. |
| `src/utils/bulkImportGpsGroups.ts` | Groups batch results by detected resort; same-day assignment only for single-resort days. |
| `src/utils/bulkImportProgressUtils.ts` | Batch completion counts, phase labels and ETA/progress helpers. |
| `src/utils/cachePath.ts` | Whether a file URI is inside a directory; limits what an import may move or delete. |
| `src/utils/calendarUtils.ts` | Local calendar grid/week math and day aggregation. |
| `src/utils/dashboardStats.ts` | Twelve-month season analytics aggregation. |
| `src/utils/defaultTitle.ts` | Title of an unnamed import (capture date and time), its recognition, and whether it moves with an edited capture date. |
| `src/utils/capturedAtEdit.ts` | Capture-date edit range (local 2000-01-01 to the editor's opening) and the unchanged check. |
| `src/utils/dateUtils.ts` | Local dates, display formats and October–September seasons. |
| `src/utils/debouncedTask.ts` | Cancelable, flushable scheduled async work. |
| `src/utils/diarySummary.ts` | Filled optional fields of a diary entry, for the card. |
| `src/utils/duplicateSelection.ts` | Which duplicate candidates are marked for deletion, by video. |
| `src/utils/geoUtils.ts` | Haversine distance and nearby resort ranking. |
| `src/utils/libraryRows.ts` | Home sections and their grid or list rows; every video exactly once. |
| `src/utils/managedVideoPath.ts` | Safe copy filenames, relative path generation and ownership validation. |
| `src/utils/mediaPolicy.ts` | Pure eligibility/intent/consent acquisition decisions. |
| `src/utils/parseTechniques.ts` | Defensive parsing of serialized technique names. |
| `src/utils/photosErrors.ts` | Distinguish Photos-origin errors for download retry. |
| `src/utils/pickScratchFiles.ts` | Temporary files of the current single pick (staged copy, preview JPEG), deleted together. |
| `src/utils/playbackSource.ts` | Pure playback resolution and availability mutation decisions. |
| `src/utils/searchRouteParams.ts` | Validate and encode dashboard-to-search filter routes. |
| `src/utils/seasonRidge.ts` | Quarter-month counts, silhouette and peak for the dashboard ridgeline. |
| `src/utils/techniqueSeeding.ts` | Reconcile new default choices with prior user deletions. |
| `src/utils/thumbnailPath.ts` | Safe owned-JPEG path constraints. |
| `src/utils/versionUtils.ts` | Comparable app version parsing and ordering. |
| `src/utils/videoCaption.ts` | Card caption: the user's title or the date, never a filename or an automatic title. |
| `src/utils/videoListEquality.ts` | Avoid unnecessary screen refreshes when normalized lists match. |
| `src/utils/videoStorageMode.ts` | Strict reference/copy value validation and normalization. |
| `src/utils/webAlertQueue.ts` | Browser alert queue transitions and resolution. |
| `src/utils/webDragClickGuard.ts` | Suppress click-through after mouse drag. |

## Constants, locale, types and Web mock

| Source file | Contract and responsibility |
| --- | --- |
| `src/constants/colors.ts` | Semantic colour tokens: `DynamicColorIOS` on iOS, CSS variables on Web. The only colours screens may use (ESLint). |
| `src/constants/diaryOptions.ts` | Weather/snow/fatigue option registry. |
| `src/constants/icons.ts` | Central SF/Material symbol names. |
| `src/constants/motion.ts` | Spring and pressed-scale design tokens. |
| `src/constants/navigationTheme.ts` | React Navigation theme for each appearance. |
| `src/constants/palette.ts` | Light and dark colour values behind the tokens; contrast is tested. |
| `src/constants/techniques.ts` | Default technique labels for first boot. |
| `src/constants/theme.ts` | Type scale, numeral face, corner radii, margins and touch size. |
| `src/i18n/index.ts` | Initialize device-derived Japanese/English locale and translator. |
| `src/i18n/locales/en.ts` | English user-visible string resource. |
| `src/i18n/locales/ja.ts` | Japanese user-visible string resource and type reference. |
| `src/i18n/types.ts` | Supported language union. |
| `src/i18n/useTranslation.ts` | React access to fixed device locale and translator. |
| `src/types/dashboard.ts` | Dashboard aggregate/season result contracts. |
| `src/types/index.ts` | Video, tag, diary, filter and import domain interfaces. |
| `src/types/media.ts` | Native/media adapter and transfer contract types. |
| `src/mocks/emptyModule.js` | Platform alias for unsupported native exports. |
| `src/mocks/webMockStore.ts` | Shared ephemeral browser simulation data. |

## Native media subsystem

| Source file | Contract and responsibility |
| --- | --- |
| `modules/snowlog-media/ios/Core/Sources/ChunkedFileCopier.swift` | Cancellable staged movie copy in bounded chunks. |
| `modules/snowlog-media/ios/Core/Sources/MediaFailureCode.swift` | Typed failure identifiers for native and JS parity. |
| `modules/snowlog-media/ios/Core/Sources/MediaRequest.swift` | Request token ownership, cancellation and callback finality. |
| `modules/snowlog-media/ios/Core/Sources/NetworkPathGate.swift` | Observable network-path eligibility gate. |
| `modules/snowlog-media/ios/Core/Sources/NetworkPathState.swift` | Native network-path value and Wi-Fi decision primitives. |
| `modules/snowlog-media/ios/Core/Sources/NoProgressWatchdog.swift` | Detect stalled acquisition by progress, not elapsed wall time alone. |
| `modules/snowlog-media/ios/Core/Sources/PreparationRules.swift` | Prepared-file validation, extensions and disk reserve checks. |
| `modules/snowlog-media/ios/Core/Sources/SnowLogMediaCore.swift` | Swift core aggregation entrypoint. |
| `modules/snowlog-media/ios/Core/Tests/SnowLogMediaCoreTests.swift` | XCTest of native media core rules. |
| `modules/snowlog-media/ios/Module/SnowLogMediaModule.swift` | Expo module boundary; only contract constant exposed at baseline. |

## Astro promotional website

| Source file | Contract and responsibility |
| --- | --- |
| `pr/web/src/components/AppHero.astro` | Hero, primary links and PV playback element. |
| `pr/web/src/components/FaqSection.astro` | Marketing FAQ presentation. |
| `pr/web/src/components/FeatureGrid.astro` | Feature cards. |
| `pr/web/src/components/HomeDocument.astro` | Full landing document, SEO and JSON-LD. |
| `pr/web/src/components/OfflinePrivacySection.astro` | Local-first and privacy narrative. |
| `pr/web/src/components/PrivacyDocument.astro` | Privacy policy and metadata. |
| `pr/web/src/components/ProblemSection.astro` | Product problem statement. |
| `pr/web/src/components/ScreenshotShowcase.astro` | Screen captures and descriptions. |
| `pr/web/src/components/SiteFooter.astro` | Reusable links and footer. |
| `pr/web/src/components/SnowBackground.astro` | Brand background treatment. |
| `pr/web/src/components/StatStrip.astro` | Marketing metric strip. |
| `pr/web/src/content.ts` | Japanese home and privacy copy data. |
| `pr/web/src/i18n.ts` | Typed content structure and canonical product links. |
| `pr/web/src/pages/index.astro` | Landing route. |
| `pr/web/src/pages/privacy.astro` | Privacy policy route. |
| `pr/web/src/styles/global.css` | Responsive site styling and visual tokens. |

## Remotion promotional film

| Source file | Contract and responsibility |
| --- | --- |
| `pr/pv/src/Root.tsx` | Register main and individual compositions with measured metadata. |
| `pr/pv/src/SnowLogPv.tsx` | Main timeline composition, scene audio, transitions and BGM. |
| `pr/pv/src/components/Caption.tsx` | Narration-driven on-screen captions. |
| `pr/pv/src/components/DeviceFrame.tsx` | Masked iPhone/screen device frame. |
| `pr/pv/src/components/ScreenScene.tsx` | Reusable screen-driven scene composition. |
| `pr/pv/src/components/SnowParticles.tsx` | Atmospheric particle overlay. |
| `pr/pv/src/components/transitions/SceneTransition.tsx` | Transition dispatcher/contract. |
| `pr/pv/src/components/transitions/SnowWipe.tsx` | Snow-cover transition. |
| `pr/pv/src/components/transitions/WhipPan.tsx` | Camera whip-pan transition. |
| `pr/pv/src/index.ts` | Remotion bundle entrypoint. |
| `pr/pv/src/scenes/S00Title.tsx` | Opening logo/title scene. |
| `pr/pv/src/scenes/S01Hook.tsx` | Hook/problem introduction. |
| `pr/pv/src/scenes/S02Grid.tsx` | Growing footage grid. |
| `pr/pv/src/scenes/S03Logo.tsx` | Product reveal. |
| `pr/pv/src/scenes/S04Import.tsx` | Import feature presentation. |
| `pr/pv/src/scenes/S05Record.tsx` | Tags and technique recording presentation. |
| `pr/pv/src/scenes/S06Calendar.tsx` | Calendar and diary presentation. |
| `pr/pv/src/scenes/S07Dashboard.tsx` | Season analytics presentation. |
| `pr/pv/src/scenes/S08Privacy.tsx` | Privacy/local-first presentation. |
| `pr/pv/src/scenes/S09Cta.tsx` | Closing call to action. |
| `pr/pv/src/script.ts` | Single source for spoken lines, captions and scene constraints. |
| `pr/pv/src/theme/colors.ts` | Film palette. |
| `pr/pv/src/theme/springs.ts` | Film spring motion presets. |
| `pr/pv/src/theme/typography.ts` | Film type styles. |
| `pr/pv/src/tiles.ts` | Visual tile model. |
| `pr/pv/src/timeline.ts` | Dynamic narration measurements and frame allocation. |
| `pr/pv/src/scenes.test.ts` | Scene registration/composition tests. |
| `pr/pv/src/script.test.ts` | Content script contract tests. |
| `pr/pv/src/tiles.test.ts` | Tile behavior tests. |
| `pr/pv/src/timeline.test.ts` | Frame allocation and timing tests. |

## Repository scripts

| Source file | Contract and responsibility |
| --- | --- |
| `scripts/ios-sim.sh` | Dispatches or follows an iOS simulator workflow run from Ubuntu, waits for it, downloads its evidence and prints the report. |
| `scripts/maestroSuite.cjs` | Selects the Maestro flows for a simulator suite and writes the run report (`report.json`, `report.md`). |
| `scripts/make_maestro_media.sh` | Rebuilds the simulator sample movies in `.maestro/media/` with capture date and location metadata. |
| `scripts/patchImageUtilsCache.js` | Expo image cache patch run after dependency installation. |
| `scripts/release-testflight.sh` | Guarded EAS production build and TestFlight submission. |
| `scripts/reset-project.js` | Expo starter cleanup tool; not part of normal runtime. |
| `scripts/uiGallery.sh` | Opens every screen on a booted simulator in light, dark and large text; saves screenshots and hierarchies. |
| `scripts/uiGalleryFixture.sql` | Copies of the imported videos that fill the simulator's library for the gallery. |
| `scripts/uiLayoutAudit.cjs` | Reports overlapping, off-screen, collapsed, undersized or missing elements in the gallery's hierarchies. |
| `scripts/update_ski_resorts.py` | Resort data maintenance/update script. |
| `scripts/webSmoke.cjs` | Browser execution and route-marker smoke verification. |
| `scripts/write_quicktime_metadata.py` | Writes iPhone-style QuickTime `moov/meta` keys (location, creation date) into a movie. |

## Node test suite

The root test runner discovers every top-level `scripts/tests/*.test.cjs` file. The helpers in `scripts/tests/helpers/` are not entrypoints: `repositoryHarness.cjs` runs repositories on SQLite, and `hookHarness.cjs` runs hooks and components without a renderer. The suite is organized by file, not by one universal mock model.

| Test area | Files and representative assertions |
| --- | --- |
| Persistence and migrations | `appPreferenceRepository.test.cjs`, `deleteCustomTag.test.cjs`, `diaryEntryRepository.test.cjs` (also favorite resorts), `tagRepository.test.cjs`, `syncTransactions.test.cjs`, `migrationForeignKeys.test.cjs`, `repositoryHarnessDriver.test.cjs`, `repositoryHarnessMigrations.test.cjs` |
| Video storage, import and deletion | `importService.test.cjs` (import row, files and failure cleanup on real SQLite), `importHooks.test.cjs` (pick order, leftovers, failed lookups, closed confirmation), `pickScratchFiles.test.cjs`, `assetId.test.cjs`, `assetLookup.test.cjs`, `bulkImportGpsGroups.test.cjs`, `bulkImportProgressUtils.test.cjs`, `managedVideoPath.test.cjs`, `thumbnailPath.test.cjs`, `videoDeletionOrder.test.cjs`, `orphanCleanupRun.test.cjs`, `videoStorageBackfill.test.cjs`, `videoStorageMigration.test.cjs`, `videoStorageMode.test.cjs` |
| Transfer/network groundwork | `mediaMutationCoordinator.test.cjs`, `mediaPolicy.test.cjs`, `mediaPolicyService.test.cjs`, `snowlogMediaContract.test.cjs`, `videoTransferJob.test.cjs`, `videoTransferJobRepository.test.cjs`, `videoTransferRecovery.test.cjs`, `videoTransferRunner.test.cjs`, `photosErrors.test.cjs`, `playbackSource.test.cjs` |
| User features and dates | `calendarToday.test.cjs` (calendar across midnight), `calendarUtils.test.cjs`, `dashboardLinks.test.cjs`, `dashboardStats.test.cjs`, `dateUtils.test.cjs`, `debouncedTask.test.cjs`, `defaultTitle.test.cjs`, `diaryEditor.test.cjs` (failed saves, card summary), `duplicateDetectionService.test.cjs`, `duplicateSelection.test.cjs`, `geoUtils.test.cjs`, `homeSwipeDelete.test.cjs`, `capturedAtEdit.test.cjs`, `videoCapturedAt.test.cjs` (user-set date versus startup repair on real SQLite), `parseTechniques.test.cjs`, `recentResorts.test.cjs`, `searchRouteParams.test.cjs`, `skiResortSearch.test.cjs`, `techniqueSeeding.test.cjs`, `videoDetailKeyboardAccessory.test.cjs`, `videoListEquality.test.cjs`, `videoSearch.test.cjs`, `versionUtils.test.cjs` |
| Web and localization | `i18nKeys.test.cjs`, `i18nPlural.test.cjs`, `webAlertQueue.test.cjs`, `webEmptyModules.test.cjs`, `webShimParity.test.cjs` |
| Verification tooling | `maestroSuite.test.cjs` (simulator flow selection and run report) |

For test names and exact assertions, consult the files and [Verification and releases](verification-and-release.md). A unit test for a pure transfer primitive does **not** imply the native player or import screen currently uses it.
