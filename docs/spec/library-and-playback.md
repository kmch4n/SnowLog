# Library, Playback, File Ownership, and Deletion

## Overview: one video record, two possible sources

Each library item is a row in `videos`, whose `storage_mode` determines who owns the **movie bytes**. The app always owns the SQLite metadata and any saved JPEG thumbnail. The Photos identity (`asset_id`) is a separate property, not proof of where the movie currently resides.

| Storage mode | Movie source | Stored movie bytes | Permissions and lifecycle |
| --- | --- | --- | --- |
| `reference` | Photos asset identified by `assetId` | No persistent full-movie copy in the SnowLog Documents directory | May need Photos permission and iCloud acquisition during playback |
| `copy` | Validated relative `managedVideoPath` under `Documents/videos/` | Yes | Resolve independently of Photos; never silently fall back to Photos when missing |

A synthetic identity (`synthetic:` prefix) is generated when the importer receives no Photos ID. **The active importer** creates a managed copy for that case. Older records are backfilled on startup. Do not later use `isSyntheticAssetId` in place of `storageMode` when deciding playback source, ownership or deletion.

## Library presentation and navigation

`src/app/(tabs)/index/index.tsx` uses `useVideos` for the full library and the favorites-only view. Rows are divided into resort sections; a sentinel denotes videos without a resort. Sorting is persisted as `home_sort_order`:

- `newest`: newest capture dates first, including section ordering.
- `oldest`: oldest dates first; resort sections and their video arrays are reordered.
- `resort`: resort-name based grouping/ordering rather than recency ordering of sections.

The route renders `VideoCardCompact` items, navigates to `/video/[id]` on tap and `/video-import` from its floating action. Long-press enters `useSelectionMode` and initializes the selected set; tapping selected videos toggles membership, and deselecting the last item exits. An explicit toolbar supports bulk favorite changes or bulk deletion. Swipe deletion requires user confirmation. Both deletion paths use the **same** cleanup service.

`useVideos` loads on focus, reads matching rows, fetches tags in one batch, decodes technique names, and normalizes storage mode. It uses `areVideoListsEqual` to avoid replacing an unchanged list. Async results from a no-longer-active filter are discarded.

## Detail and metadata editing

`src/app/video/[id].tsx` uses `useVideoDetail` and `usePlaybackSource` separately. The metadata route supports user title, capture date and time, memo, resort name, techniques, tags and favorite changes, together with deletion. The displayed duration is derived from persisted metadata or resolved asset information. The screen can offer to open Photos only when the media identity supports that action.

- Title and memo use `useAutosavedText`: after **1000 ms** without input, a write is scheduled. Pending writes are **flushed** on unmount; seeding fetched text does not schedule a write. A saved indicator persists briefly (2000 ms). Persistence failure returns to idle while keeping entered text.
- `useVideoDetail.updateVideoMeta` writes selected fields and `updatedAt`. Technique selections are serialized to JSON text; tags are replaced transactionally through `setTagsForVideo`.
- The detail hook refreshes the row without showing the initial loading state on each save. The player-source hook depends only on playback identity/storage fields, avoiding video player reset when text is autosaved.
- A deleted technique option can remain attached as a historical value, displayed by `TechniqueSelector` until the user removes it.

### Capture-date editing

The capture date and time (`capturedAt`) is editable on the detail screen (Issue #93). It is the only user path that changes `capturedAt`; startup repair is a separate maintenance operation ([Startup and maintenance](startup-and-maintenance.md#capture-date-repair)).

- The date and time appear as a button (`detail-captured-at-button`) under the title, in the app locale. The duration and resolution stay on the meta line below it, which no longer repeats the date.
- Tapping it opens a modal with the native iOS date-and-time picker (`@react-native-community/datetimepicker`, inline display, app locale) and Cancel/Save buttons. The picker starts at the current value. The range is from 2000-01-01 00:00 local time up to the moment the modal opened; the picker cannot produce a value outside it, and the save path rejects one anyway.
- Cancel, or Save without a change, writes nothing. Save writes `capturedAt` (Unix seconds, floored) together with `captured_at_manual = 1` and `updatedAt` through `setUserCapturedAt`, then refreshes the row without the loading state, like the other detail edits. A failed write keeps the old value and shows an alert.
- A default title moves with the date. An import the user did not name is titled with its capture date and time (`buildDefaultTitle`); when the stored title is still exactly that text for the old date, in Japanese or English, Save replaces it with the text for the new date in the same language, in the same `UPDATE` as the date (`followCaptureDate`). Any other title is the user's own and stays, including a default title with text added to it, one formatted in another time zone, and one whose date the startup repair has since corrected. A title edit still waiting for its autosave is flushed first and wins.
- No other field changes. The ski resort is not changed or re-asked; the same-day suggestions of the resort field follow the new day because they are derived from `capturedAt`.
- Home, Calendar, Search and Dashboard read `capturedAt` when they regain focus, so the video moves to the new day, season and sort position without further work.
- Editing several videos at once from Home's selection mode is not offered.
- The Web detail shim shows the date read-only.

## Playback-source resolution

`usePlaybackSource` resolves a row even if `isFileAvailable` currently equals 0, allowing a successful lookup to restore availability after permissions or media have changed.

### Managed copy

1. If `storageMode === "copy"`, do not contact Photos.
2. If `managedVideoPath` is null or cannot be resolved to an existing file, show the missing-source state.
3. Otherwise pass the app-owned file URI to the player.
4. Do not substitute a Photos asset after a missing copy: that would silently alter the user's effective storage semantics.

### Photos reference

1. Request/check Photos privilege via `requestPhotosAccess`, obtaining `all`, `limited` or `none`.
2. If access is not `none`, look the asset up with `lookupAssetOnDevice(assetId)`, which never uses the network.
3. If Photos returns a file for the movie, play `info.uri` (a Photos-backed `ph://` URI). Width, height and duration size the player.
4. If Photos knows the asset but returns no file, the movie is not on the device. Say so and mount no player: `expo-video` asks Photos with network access allowed, so a mounted player downloads on its own. The download starts when the user taps the button (Issue #86). The notice says that mobile data may be used. The app does not check the connection, so it must not promise otherwise.
5. If the lookup throws, the state is unknown. Offer to try again and write nothing (Issue #103). Trying again hands the `ph://` URI to the player, because a movie can play although its lookup fails, as with slow motion.
6. A player that reports an error returns to the state of step 5.

### Availability decision

| Result | UI | Database update |
| --- | --- | --- |
| Movie on the device; previously available | Play | No availability change |
| Movie on the device; previously flagged unavailable | Play | Set `is_file_available = 1` and refresh |
| Asset known, movie not on the device | Notice with a download button | Set `is_file_available = 1` and refresh if it was 0 |
| Asset not found; full Photos access (or missing managed copy) | Missing movie | Set `is_file_available = 0` if it was 1 |
| Asset not found; Photos access is limited or denied | Access/permission guidance | **Do not** mark missing |
| Lookup or player failed | Notice with a retry button | Do not overwrite persisted availability |

`decidePlaybackSource` implements the pure outcome rules in `src/utils/playbackSource.ts`, and `PlaybackNotice` shows the three notices. `scripts/tests/playbackHook.test.cjs` runs the hook for each row. The result for a movie that is only in iCloud follows from the Expo and Photos sources and has not been observed on a device yet. A limited-selection restriction is **not** equivalent to deleting the underlying asset. Once the player is mounted, its network requests are subject to the underlying Expo/Photos behavior.

## Thumbnail ownership and representation

- A permanent thumbnail is a JPEG saved as `Documents/thumbnails/<video-id>.jpg` from the movie's initial frame (time 0, nominal quality 0.7).
- `videos.thumbnail_uri` stores `thumbnails/<video-id>.jpg`, **not** a container-specific absolute URI. `resolveThumbnailUri` rebases against the current Documents path.
- Empty string is the `THUMBNAIL_MISSING_SENTINEL`. The UI uses a placeholder; cleanup treats it as no owned poster.
- Import preview still images are temporary first-frame files (nominal quality 0.5), not persisted video thumbnails. The importer deletes them with the staged copy (`import-and-resorts.md`).
- Older absolute thumbnail URIs are normalized through `toRelativeThumbnailPath`; missing thumbnails are regenerated when a source resolves, otherwise the sentinel is written.
- `deleteThumbnail` accepts only canonical, safe immediate children of `thumbnails/` (see `isSafeThumbnailPath`) and rejects other paths to prevent accidental deletion beyond its directory.

## Managed movie path ownership

- Managed movies live under `Documents/videos/` as `videos/<video-id>.<extension>`.
- `buildManagedVideoPath` validates the video ID before creating a relative name. A restored or malformed ID is not trusted as a filesystem path.
- `validateManagedVideoPath` checks that the basename matches the owning video ID, allowing legacy alphanumeric extensions. The future acquisition writer narrows **new outputs** to MOV/MP4/M4V without invalidating legacy files.
- A `copy` row with no safe managed path is marked unavailable during storage backfill. The cleanup logic preserves its matching filename for manual recovery; it does not fabricate a path.
- The DB has a case-insensitive unique index on managed paths, preventing two active rows from owning one case-insensitive filesystem entry.

## Deletion is deliberately DB-first

`videoDeletionService.deleteVideoWithCleanup` and `deleteVideosWithCleanup` call `videoDeletionOrder.runVideoDeletion`:

1. Read the affected video rows and collect **path descriptions**, without invoking any file deletion.
2. Delete the SQLite row(s) and associated tag links first.
3. Only after DB deletion succeeds, attempt thumbnail and managed-file deletion with `Promise.allSettled`.

If the DB delete fails, no file deletion has begun, so the original record and bytes can still be retried. If file deletion fails after row deletion, the result is an orphaned file that maintenance can remove; it is **not** a live record pointing at deleted bytes. The user's Photos original is never deleted by this process.

## Orphan cleanup and concurrency

`orphanedFileCleanupService.cleanupOrphanedFiles` scans the immediate files in `thumbnails/` and `videos/` and compares them with live DB references using `orphanCleanupRun`. Its contract has several safety mechanisms:

1. **Five-minute minimum-age grace** for unreferenced files, guarding recently generated files before the DB write.
2. `protectFilesFromOrphanedCleanup` temporarily protects active importer destinations.
3. Candidate paths are first enumerated, then protection checked synchronously, then **live DB references re-read** immediately before deletion. This recheck is essential if an import committed after the first enumeration.
4. A pathless copy row's identity is used to preserve a potentially recoverable movie despite lacking a bound managed path.
5. Only unreferenced, old enough, unprotected files are deleted. The result reports removed thumbnails, movies and reclaimed bytes.

Cleanup runs non-blocking after startup and is also available as a guarded, confirmation-based Settings action. The generic media-mutation coordinator exists as infrastructure but is not yet universally used by these shipping operations; do not falsely claim all file modifications are globally serialized.

## Choosing the original again

A `reference` row whose original is missing (full Photos access, asset not found) offers "choose from Photos" on the detail screen. It repairs a reference broken by a device restore or by a movie that was deleted and added to Photos again (#85). Rows blocked by Photos permission show the permission message instead, and `copy` rows are never offered it: turning one into a reference would change who owns its bytes.

1. The user picks one movie in the system picker. Nothing is matched automatically.
2. A movie without a Photos identifier, one outside a limited selection, or one that cannot be read is refused.
3. A movie that another record already references is refused; `videos.asset_id` is unique.
4. `compareWithRecord` compares the length and, unless the user edited it, the capture date. If either differs, the user must confirm, because the record's memo and tags would describe a different movie.
5. `relinkVideoAsset` writes the new `asset_id` and `is_file_available = 1` in one statement, and only while the row is still a reference to the asset it had when the user started. Title, dates, resort, memo, tags, techniques and favorite are untouched.
6. A poster that is missing on disk is made again from the chosen movie. Failing to do so does not undo the relink.

The picker's temporary copy is deleted in every outcome. The Web shim does not offer the action.

## Backup and device restore constraints

The database, thumbnails and managed copies are in the app's Documents container and can be part of **iCloud device backup** if the user has it enabled and OS conditions allow it. This is not SnowLog-managed automatic iCloud sync and has no in-app restore button. Photos references can fail after device restore even if the metadata DB is restored: a different device's Photos identifiers may not match. The user can choose the original again one video at a time (above). Finding the originals automatically is Issue #85.

## Sources

`src/app/(tabs)/index/index.tsx`; `src/app/video/[id].tsx`; `src/hooks/{useVideos,useVideoDetail,usePlaybackSource,useAutosavedText,useSelectionMode}.ts`; `src/services/{importService,managedVideoFileService,thumbnailService,videoDeletionService,videoDeletionOrder,orphanedFileCleanupService,orphanCleanupRun}.ts`; `src/utils/{managedVideoPath,thumbnailPath,playbackSource}.ts`; `src/database/schema.ts`.
