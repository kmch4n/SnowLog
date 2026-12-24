# Verification, CI, Native Device Checks, and Release Discipline

## Evidence levels

Separate five forms of validation rather than treating one as proof of all the others:

| Level | What it establishes | What it does not establish |
| --- | --- | --- |
| Static review and spec traceability | Requirements and code paths can be inspected for consistency | Correct execution or device compatibility |
| ESLint and TypeScript | Lint conventions and declared static types | Runtime Web shim resolution, PhotoKit, database corruption |
| Node unit/regression tests | Selected pure rules and repository behavior under test harnesses | Real iPhone permission/iCloud/codec behavior |
| Web smoke | Exported browser bundle renders important routes without crashing | iOS native lifecycle and Photos interactions |
| iOS simulator / physical device | App boots and UI paths work under that environment | Cloud Photos, network transport, permissions and restore on **every** physical device |

The documentation is an architectural evidence base, **not** a substitute for running affected tests or reproducing important failures.

## Root automated commands

Run from the repository root:

| Command | Purpose and notes |
| --- | --- |
| `npm ci` | Locked dependency install, including `postinstall` image-cache patch |
| `npm run lint` | Expo ESLint conventions |
| `npx tsc --noEmit` | Strict TypeScript type-check |
| `npm test` | Node test runner over `scripts/tests/*.test.cjs` |
| `npm run test:web` | Expo Web export into `dist/`, then headless Chrome rendered-route smoke |
| `npm run db:generate` | Generate Drizzle SQL/migration metadata **after** editing the schema |
| `npm run db:studio` | Local Drizzle DB inspection |

`scripts/tests/` includes date/calendar/season arithmetic, duplicate detection, source-path validation, media transfer state and recovery, SQLite migration foreign keys/transactions, Web shim/export parity, localization keys and more. Many tests compile selected TypeScript files with the raw TypeScript compiler or use source-string assertions. Read `.memory/testing.md` before adding coverage: small modules may intentionally have no imports or use only relative imports because the test harness assumes a particular emitted path. A text-matching assertion can pass while behavior is wrong; verify a new regression test **fails with the bug restored** whenever practicable.

## CI workflow

`.github/workflows/ci.yml` runs on pushes to `main` and on pull requests. Its Node 22 jobs are:

- **Lint/types/tests:** checkout, `npm ci`, `npm run lint`, `npx tsc --noEmit` and `npm test`.
- **Web smoke:** checkout, `npm ci`, and `npm run test:web`.

These gates are necessary but insufficient for native media, SQLite live-driver semantics and iOS rendering. If CI is red, do not report the PR as validated. For a documentation-only PR, automated checks are still useful to detect incidental file changes but are not proof of specification accuracy.

## iOS simulator workflow

`.github/workflows/ios-simulator.yml` uses a GitHub-hosted macOS runner. It creates a clean iOS project with `expo prebuild --platform ios --clean`, builds a Release simulator app with Xcode, installs it on a Japanese, Asia/Tokyo iPhone simulator, seeds sample movies and drives Maestro flows under `.maestro/`.

### Triggers and suites

| Trigger | Suite | Notes |
| --- | --- | --- |
| Push to `main` touching native-relevant paths | `smoke` | Automatic; reports a failing check on the commit |
| Pull request touching native-relevant paths | `smoke` | Automatic; reports a failing PR check |
| `workflow_dispatch` | `full` by default; `smoke` or an explicit flow list selectable | Any ref; used for extended/pre-release runs and agent checks |

Native-relevant paths are the app and bundle inputs (`src/`, `modules/`, `assets/`, `locales/`, `drizzle/`, `app.json`, `package.json`, `package-lock.json`, Babel/Metro/TypeScript configuration, `scripts/patchImageUtilsCache.js`), the flows and their tooling (`.maestro/`, `scripts/maestroSuite.cjs`) and the workflow itself. Documentation-only and Node-test-only changes run only the fast CI workflow. Automatic runs for the same event and ref cancel an older in-progress run; each dispatched run has its own concurrency group and is never cancelled by another run.

A flow belongs to the `smoke` suite when its Maestro header has the `smoke` tag; `full` runs every top-level `.maestro/*.yaml`. Flows run in file-name order. A flow tagged `needs-import` reuses the video imported by `02_import`; when such a flow is requested by name, the selector adds `02_import` before it. An unknown flow name fails the run before the build. `scripts/maestroSuite.cjs` implements selection and reporting and is covered by `scripts/tests/maestroSuite.test.cjs`.

### Running it from Ubuntu

`scripts/ios-sim.sh` dispatches a run for a pushed ref, finds its run ID through a request tag placed in the run name, waits with `gh run watch`, downloads the `ios-simulator` artifact and prints `report.md`. It exits non-zero when the run fails. `scripts/ios-sim.sh --run <id>` only waits for and downloads an existing run (for example an automatic push or PR run). The ref must already be pushed; the workflow tests the remote ref, not the local working tree.

### Pass/fail contract and evidence

| Outcome | Meaning |
| --- | --- |
| `passed` | Maestro exited 0 and every `takeScreenshot` named in the flow produced a PNG |
| `failed` | Maestro exited non-zero (an assertion, a missing element or a crash), or a passed flow is missing an expected screenshot |
| `timeout` | The flow ran longer than its per-flow limit and was killed |
| `not-run` | A selected flow has no result, for example after a build failure or a cancelled step |

The run fails when the build fails, when no flow result exists, or when any selected flow is not `passed`. Flows are not retried automatically; a flaky failure stays red and is recorded in `.memory/testing.md`. The job and the flow step also have time limits.

The artifact `ios-simulator` is uploaded on success and failure and holds:

| File | Content |
| --- | --- |
| `report.json`, `report.md` | Result per flow (status, seconds, missing screenshots), overall result, problems, commit, ref, event, suite, run ID/attempt/URL, macOS, Xcode, simulator device and runtime, locale and time zone. `report.md` is also the job summary |
| `screens/*.png` | Every `takeScreenshot`, the launch screen and the screen at each flow's end |
| `hierarchy_*.json` | The UI hierarchy Maestro sees at launch and at each flow's end |
| `junit/*.xml`, `maestro/` | Maestro's JUnit result and debug output per flow |
| `app.log`, `xcodebuild.log`, `photos_assets.txt` | App log, build log, and the capture date and location Photos recorded for the sample movies |

Every run rebuilds the app from a clean prebuild. React Native core comes prebuilt (`RCT_USE_PREBUILT_RNCORE`), so the build compiles mainly Swift modules, Expo pods and the JavaScript bundle; path filtering, not a compiler cache, keeps unrelated changes off the runner.

| Flow | Tags | Current scope |
| --- | --- | --- |
| `.maestro/01_tabs.yaml` | `smoke` | Launch fresh install; open and screenshot Home, Dashboard, Calendar, Search and Settings; the empty states and the current month are asserted |
| `.maestro/02_import.yaml` | `smoke` | Single video through system Photos picker; asserts the GPS resort suggestion; Save, Home, Dashboard and Calendar. The first-frame preview sits inside the pick button's accessibility element, so it is checked on `12_selected.png` rather than asserted |
| `.maestro/03_detail_and_search.yaml` | `needs-import` | Detail title and memo typed, screen left at once, reopened: both saved. Search `a_x` (no result), `a_r` and `100%` (result) |
| `.maestro/04_resort_input.yaml` | `needs-import` | Detail resort field: an exact master name is saved on blur; clearing the text removes the resort |
| `.maestro/05_techniques.yaml` | | Delete a default technique; type a new one and tap Add with the keyboard up (appended last); restart the app: the deletion persists |
| `.maestro/06_tags.yaml` | | Type a custom tag and tap Add with the keyboard up; restart the app: the tag persists |
| `.maestro/07_bulk_import.yaml` | `needs-import` | Bulk-pick all three sample movies: the one 02 imported is skipped, the Zao movie is offered for 山形蔵王温泉スキー場 in the GPS confirmation and the movie without a location counts as no-GPS; apply, then Home shows the summary (2 imported, 1 skipped) and the resort section |
| `.maestro/08_capture_date.yaml` | `needs-import` | Detail capture date: Cancel in the picker writes nothing; picking November 3 and Save shows it on the detail button and the Home card; after a relaunch (startup repair runs) the date is still November 3. Then September 3: the calendar day and the dashboard season follow |
| `.maestro/09_favorite_and_delete.yaml` | `needs-import` | A favorite survives a relaunch; Cancel keeps the record; deleting removes it for good and the same movie imports again |
| `.maestro/10_diary.yaml` | | A diary entry is saved when its sheet closes, survives a relaunch, marks its day and can be deleted |
| `.maestro/11_photos_denied.yaml` | `needs-import` | Photos access denied: both imports explain it, an imported video asks for access instead of being called missing, and it works again once access is back |
| `.maestro/12_photos_limited.yaml` | | Limited access with nothing selected: a movie outside the selection is refused, alone and in a batch, and leaves no record |
| `.maestro/13_bulk_stop.yaml` | | Stop during a batch of nine: the current movie is finished, the rest are not imported, the result survives a relaunch. Adds movies to Photos |
| `.maestro/14_english.yaml` | | The five tabs and the import screen in English |

Always **inspect the uploaded screenshots**, not just the green status: visual regressions can coexist with a passing tap script. Apart from `14_english`, the flows select by Japanese text in places, so the run is Japanese only. Which journeys have evidence, and which have none, is in the [verification matrix](verification-matrix.md). The sample movies are rebuilt by `scripts/make_maestro_media.sh`, which writes the capture date and location as iPhone-style `moov/meta` keys (`scripts/write_quicktime_metadata.py`); Photos ignores the keys that ffmpeg's `use_metadata_tags` writes into `moov/udta/meta` (Issue #98). Simulator success does not verify iCloud downloads, changing the limited selection while the app runs, actual mobile data or backup restore. These require a physical device.

## Evidence required by change type

A pull request may be merged when every check named for its kind of change has passed on its head commit. It needs no manual iPhone walkthrough. When a change touches a cell that the [verification matrix](verification-matrix.md) marks **Device** or **None**, the pull request names that cell as an unverified risk.

| Change | Required evidence |
| --- | --- |
| Documentation or comments | CI |
| Pure rule, repository or service | CI, with a Node test that fails when the bug is restored |
| Schema or migration | The above, `videoStorageMigration` or an equivalent replay over an older database, and the smoke suite |
| Screen, navigation or locale text | CI, the smoke suite, the flow of the changed journey, and a look at its screenshots |
| Import, playback, deletion or Photos permission | CI, the smoke suite, the flow of the changed journey, and Node tests for the failure paths |
| Swift core of `modules/snowlog-media` | CI and the `ios-test` XCTest build |
| Expo SDK, native dependency or build settings | CI and the full suite |
| Release candidate | The full suite on the released commit |

- The smoke suite runs automatically on a pull request that touches native-relevant paths. Start the flow of a journey with `scripts/ios-sim.sh --ref <branch> --flows "<flow>"`.
- A failed flow is diagnosed from its screenshots, hierarchy and step timings before it runs again. Rerunning until it is green is not a diagnosis.
- A skipped or cancelled check is not a pass.
- Only the owner accepts a device-only risk for a release. Merging does not accept it on the owner's behalf.

## Native Swift media core tests

The `ios-test` EAS profile in `eas.json` points at `.eas/build/ios-test.yml`. It declares the `SnowLogMediaCore` test spec in the generated Podfile and executes Xcode XCTest without production signing credentials, attaching an `.xcresult` bundle. Issue #86 reports **26 XCTest cases passing on an EAS build as of 2026-11-16** for current core rules; this is historical execution evidence, not a fresh run in this documentation PR and not proof of the absent PhotoKit/JS integration.

The native module's TypeScript/Swift contract parity has additional Node tests; keep error codes, paths, request states and network-path fields synchronized. Add a native adapter only with matching behavior-oriented simulator/device tests.

## Device-based acceptance matrix

The owner uses this list for a release when an affected row has no automated evidence in the [verification matrix](verification-matrix.md). It is not a merge requirement:

| Scenario | Verify |
| --- | --- |
| Fresh install | Splash → schema/storage initialization → all five tabs render |
| Upgrade from an older release | Existing video, tags, diary, favorites and settings counts match; no owned copy deleted |
| One local Photos import | Picker, creation date, JPEG preview, editable fields, Save, playback |
| iCloud-only video | Behavior under download failure/latency, no hidden assumptions of local bytes |
| Limited Photos selection | Authorized movie works; unauthorized chosen movie does not create a permanently unplayable reference |
| Synthetic-ID import | App-managed file persists and remains playable independent of Photos |
| Detail editing | Autosave flush on navigation; playback doesn't restart on save |
| Delete/cleanup | Correct DB-first order; no deleted Photos original; orphan cleanup respects fresh/importing files |
| Calendar, search and dashboard | Consistent local-day results and Oct–Sep season including June–September |
| Device storage/restore | Thumbnail/managed-path rebase; explain unresolved Photos ID migration |
| Network policy (when wired) | Local-only, consent, Wi-Fi transitions and cancellation on **real** iPhone |
| Accessibility/localization | Japanese/English strings, permission prompts, VoiceOver labels and reduced-motion presentation |

`docs/verification/1.4.0-testflight.md` and `docs/verification/post-1.4.0-testflight.md` are retained **historical checklists**. Their references to a specific build or TestFlight state must not be assumed to describe the newest `main` commit. Create a current release checklist as appropriate.

## Release procedure and guardrails

`eas.json` defines development, preview, simulator, `ios-test` and production profiles; production uses store distribution and remote build-number auto-increment. The root `scripts/release-testflight.sh` checks `main` is clean and in sync, installs dependencies, runs lint/type/unit gates, signs into EAS interactively and requests a **production build and TestFlight submission** after a confirmation. It **does not** submit an App Store production release/review automatically; App Store Connect steps remain manual.

`.codex/release-prompt.md` records the more detailed release protocol, while `docs/verification/` tracks past device checklists. Releasing without current native verification can put user-owned local media at risk, especially after database/storage changes.

**Do not run `scripts/release-testflight.sh` or deploy the marketing website merely to validate a documentation PR.** A PR merge and a production deployment are separate decisions and require appropriate release approval.

## Documentation-first review checklist

Before implementation, write or update the relevant `docs/spec/` contracts. Before proposing a PR as mergeable:

1. Verify every changed feature against both normative spec and actual call sites.
2. Record success, failure, cancellation, permissions, migration and rollback semantics, not just the happy path.
3. Check old data and newly installed data; confirm transaction and filesystem ownership boundaries.
4. Update tests; show which commands executed, which were unavailable, and outcomes. Never invent a test pass.
5. Confirm Web shim and i18n parity for platform-visible changes.
6. Check URLs and relative links; ensure diagrams/examples reflect present code rather than a planned Issue design.
7. Inspect the full diff, branch ancestry, identity, and commit messages. Avoid unrelated formatting churn or a long chain of granular commits.
8. Verify the PR's scope accurately calls out **unwired work** and **remaining device risk**.

## Sources

`.github/workflows/ci.yml`; `.github/workflows/ios-simulator.yml`; `.maestro/*.yaml`; `.eas/build/ios-test.yml`; `eas.json`; `scripts/{webSmoke.cjs,release-testflight.sh,maestroSuite.cjs,ios-sim.sh}`; `scripts/tests/`; `modules/snowlog-media/ios/Core/Tests/`; `.memory/testing.md`; `docs/verification/`; `.codex/release-prompt.md`.
