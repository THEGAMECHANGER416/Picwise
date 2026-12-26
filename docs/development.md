# Developing Picwise

Bare **React Native 0.88** (no Expo) · TypeScript (strict) · New Architecture + Hermes · React Navigation 7 · Unistyles 3 · Reanimated 4 · Gesture Handler 3 · FlashList 2 · Zustand + MMKV.

**Photo UI building blocks (use these, don't hand-roll):**

- Grid & lists: `@shopify/flash-list` (cell recycling).
- Images: `@d11/react-native-fast-image` (Glide: decodes at display size, disk cache) via the typed `CachedImage` wrapper in `src/components`.
- Viewer: a native Android component (`PicwisePhotoViewer`, `android/.../viewer/`, spec `src/native/specs/PhotoViewerNativeComponent.ts`) wrapped by `PhotoPager`. Compose `HorizontalPager` (system fling/snap physics) + [Telephoto](https://github.com/saket/telephoto) zoomable images loaded with Glide (pinch, double-tap, pan; a zoomed pan past the edge hands off to the pager). Vertical swipes at 1× are Compose `draggable` (up: details, down: close). Don't rebuild paging or zoom in JS.
- System bars: `SystemBars` from `react-native-edge-to-edge` (status **and** navigation bar icons follow the in-app theme). Don't use RN's `StatusBar`.
- Library fixes go through `patch-package` (`patches/`, documented in `patches/README.md`); patched packages are pinned to an exact version.

---

## Prerequisites (Windows → Android device)

| Tool           | Version           | Notes                                                   |
| -------------- | ----------------- | ------------------------------------------------------- |
| Node.js        | 22.11+ (`.nvmrc`) |                                                         |
| JDK            | 17                | `winget install Microsoft.OpenJDK.17` sets `JAVA_HOME`  |
| Android Studio | latest            | Used only for SDK Manager / Logcat. No emulator needed. |

### Android SDK components

Android Studio → **More Actions → SDK Manager**:

- **SDK Platforms:** Android API **37** (`compileSdkVersion`)
- **SDK Tools** (tick _Show Package Details_):
  - Android SDK Build-Tools **37.0.0**
  - NDK (Side by side) **27.1.12297006**
  - CMake **3.31.6** (see _Windows: long paths_ below)
  - Android SDK Platform-Tools

Versions are defined in [`android/build.gradle`](../android/build.gradle). Keep them in sync when upgrading React Native.

### Environment variables (User)

```
JAVA_HOME    = C:\Program Files\Microsoft\jdk-17.<…>-hotspot
ANDROID_HOME = %LOCALAPPDATA%\Android\Sdk
Path        += %ANDROID_HOME%\platform-tools
```

Open a new terminal afterwards and run `npm run doctor` to verify.

### Windows: long paths (required)

New Architecture C++ builds produce object-file paths longer than 260 characters. The SDK's default CMake 3.22.1 bundles ninja 1.10, which fails on them (`Filename longer than 260 characters`). Install **CMake 3.31.6** (bundles long-path-aware ninja 1.12) in SDK Manager, then create `android/local.properties` (gitignored, per machine):

```properties
cmake.dir=C\:/Users/<you>/AppData/Local/Android/Sdk/cmake/3.31.6
```

Windows long paths must also be enabled (`LongPathsEnabled=1`, usually already on). After switching CMake, delete stale `.cxx` folders (`android/app/.cxx`, `node_modules/*/android/.cxx`).

### Phone setup (one time)

1. **Settings → About phone → tap _Build number_ 7×** to enable Developer options.
2. **Developer options → enable _USB debugging_** (on Xiaomi/MIUI, also enable _Install via USB_).
3. Connect over USB, choose **File transfer** mode, and accept the **Allow USB debugging** prompt.
4. `adb devices` should list your phone as `device`.

---

## Development

```bash
npm install
npm start          # terminal 1 – Metro bundler
npm run android    # terminal 2 – build, install & launch on the connected phone
```

- **Fast Refresh:** save a file and the phone updates instantly.
- **Dev menu:** shake the phone, or run `adb shell input keyevent 82`.
- If the app can't reach Metro (red screen "Unable to load script"), run `npm run android:reverse`.

### Scripts

| Script                    | Purpose                                                      |
| ------------------------- | ------------------------------------------------------------ |
| `start`                   | Metro bundler                                                |
| `android`                 | Debug build + install on device                              |
| `android:reverse`         | Forward device port 8081 → Metro over USB                    |
| `typecheck`               | `tsc --noEmit`                                               |
| `lint` / `lint:fix`       | ESLint (+ import sorting)                                    |
| `format` / `format:check` | Prettier                                                     |
| `test`                    | Jest                                                         |
| `validate`                | typecheck + lint + format check + tests (run before pushing) |
| `clean:android`           | Gradle clean (use after native dependency changes)           |
| `doctor`                  | Diagnose the local toolchain                                 |

---

## Project structure

```
src/
  config/         clutterConfig.ts: every number that shapes the clutter flow
  app/            App root, navigation (stack + typed routes), errors/ (boundaries, global handler)
  features/       One folder per feature (screens, hooks, feature stores)
    deck/           Home: the swipe deck and Review; batch/ (rules, store, hooks), components/states/ (no-card panels)
    scan/           Background clutter scan: engine and its parts, results + decisions stores; api/ wraps the scan service
    classifier/     On-device AI model: download, classify, clutter scoring
    gallery/        Grid, viewer, selection, delete flow; api/ wraps the native media module
    onboarding/     Welcome + photo access
    permissions/    Photo permission mapping + shared access store
    settings/
  components/     Design system: ui/ primitives + icons.ts registry
  theme/          Tokens (palette, light/dark themes, typography, spacing) + Unistyles config
  store/          App-wide Zustand stores, persisted to MMKV (validated on load)
  native/specs/   Codegen TurboModule specs (implemented in android/…/com/picwise/app)
  lib/            Utilities: storage, logger, errors, format, haptics, color, appInfo
```

**Conventions**

- Import from `src` via the `@/` alias (`import { Screen } from '@/components'`).
- **Styling:** `StyleSheet.create(theme => ...)` from `react-native-unistyles`. Never hard-code colours; use semantic tokens (`theme.colors.*`). Theme switches repaint natively, so avoid `useUnistyles()` except in tiny leaf components.
- **Variants:** `const styled = styles.useVariants({...})`, then read from `styled` (the return value; lint-enforced).
- **Screens:** every navigator screen renders inside `Screen` (fixed) or `ScrollScreen` (edge-to-edge scrolling). Exception: the photo viewer, which is full-bleed black media.
- **Errors:** anything that crosses a feature boundary is an `AppError` (`code` for logic, `userMessage` for UI). Native rejection codes are mapped only in the feature's `api/` wrapper. Log with `logger` (local-only ring buffer; nothing leaves the device).
- **Icons:** add to `src/components/icons.ts` and import from there; the `lucide-react-native` barrel would bundle every icon (lint-enforced).
- **Fonts:** Plus Jakarta Sans, one file per weight in `android/app/src/main/assets/fonts` (a test enforces tokens ↔ files).
- Zustand: always subscribe with a selector (`useStore(s => s.x)`).
- Named exports only; inline style literals are lint errors.

**Versioning:** `package.json` `version` is the single source of truth. Gradle derives `versionName` and `versionCode` (`MAJOR*10000 + MINOR*100 + PATCH`). Bump with `npm version patch|minor|major`.

## Native modules (TurboModules)

Picwise's own native code lives in the app (no separate library):

| Spec (`src/native/specs/`) | Kotlin (`android/app/src/main/java/com/picwise/app/`) | Purpose                                                    |
| -------------------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| `NativeMediaLibrary.ts`    | `media/MediaLibraryModule.kt`                         | Paged MediaStore queries, library stats, change events     |
| `NativeAppInfo.ts`         | `appinfo/AppInfoModule.kt`                            | `versionName` / `versionCode` / `isDebug` from BuildConfig |
| `NativeModelStore.ts`      | `models/ModelStoreModule.kt`                          | AI model download (DownloadManager) + SHA-256 check        |
| `NativeScanService.ts`     | `scan/ScanServiceModule.kt` + `scan/ScanService.kt`   | Foreground service + keep-alive task for the scan, battery |

- Codegen runs automatically during the Android build (`codegenConfig` in `package.json`) and generates the `com.picwise.app.specs.Native*Spec` base classes the Kotlin modules extend. **Changing a spec requires a rebuild** (`npm run android`), not just a Metro reload.
- Modules are registered in `PicwisePackage.kt` → `MainApplication.kt`.
- App code never imports a spec directly: use the feature wrappers (e.g. `src/features/gallery/api/mediaLibrary.ts`), which map native errors to `AppError`.
- Media queries run on a background thread and page with a keyset cursor (`DATE_ADDED desc, _ID desc`), so deep pages are as fast as the first. Order is "recently added", like the system gallery's Recents.
- Library-change events are debounced (500 ms) with a 2 s max wait, so a long import still refreshes. Reloads re-fetch everything already loaded (never shrinking the list), reuse unchanged photo objects, wait for an active drag-select to finish, and never interleave with pagination.

## The swipe deck (home)

The app opens on a deck of the clutter that takes the most space. Swipe **left** to mark a photo for deletion, **right** to keep it (or use the buttons). Hold a card to see the whole photo: the card grows to full screen (`PeekOverlay`) and stays open until closed (✕, a tap, or back). Undo walks back the swipes of the open batch, then the checkpoint before it and that batch's swipes (one batch back, also after a restart).

- **Batches** (`deck/batch/`): cards come 20 at a time (`firstSize` can make the first batch smaller). While a batch fills, `LiveScanState` shows the photo being checked and the real progress, with Pause. Full: the batch opens, largest first, and never changes order, while the scan fills the next one (`ScanStrip`). The last card of a batch is a checkpoint: swipe it left to keep going, right to review what was picked. The next batch's cards already lie under it if it can open; they stay in place when the scan finds more.
- **Kinds of cards** (`deck/cards/`): `DeckCard` is a union (`photo`, `checkpoint`). The stack, gesture, glow, buttons and undo treat all kinds alike and read the differences from `cardKinds.ts` (what the card shows, hold to peek, screen reader texts) and `swipeSides.ts` (what each side does: label, stamp, icon, colour). To add a kind (an ad, say): its type in `deckCard.ts`, an entry in both files, where it goes in the list and what a swipe does in `useDeck`. If swiping it away must be remembered, that has to be stored too: the batch store only keeps photos and the last checkpoint. TypeScript points at most missing places.
- `deckPhase()` (`batchModel.ts`, pure) decides what the deck shows; `DeckState` maps each phase to its panel. If the scan is paused, finished or has no model, what was found can be swiped without waiting for a full batch.
- The open batch is persisted (`batchStore`), so a restart continues it. Photos deleted meanwhile drop out; photos taken off the list in Review come back in a later batch.
- Nothing is deleted while swiping. Marked photos wait in **Review**, opened from the tray under the buttons (`ReviewBar`: the latest picks, "Not deleted yet" and a Review button; before the first pick it explains swiping left). There, tapping one keeps it after all and one **Delete** sends them all to a single Android confirmation.
- Review slides in with placeholder tiles; its grid mounts after the transition (`useTransitionDone`) and fades in. Drawing a photo grid for the first time takes longer than the ~200 ms native slide and would swallow it. Keep the tiles free of SVG icons for the same reason.
- Kept photos never come back (Settings → _Show kept photos again_).
- Endless animations (pulses, sheens) start only while `useAmbientMotion()` is true, so they rest on a covered or moving screen: each of their frames commits the view tree all screens share.
- Motion runs on the UI thread (Reanimated + Gesture Handler). One shared drag value drives the tilt, the coloured card glow and stamp, the edge wash, the growing button and the cards rising behind. The value is tagged with the id of the card that owns it, so a card that just moved up never reads the previous card's drag (`swipeMotion.ts`, `SwipeCard.tsx`).

## Releasing

Google Play takes an app bundle signed with the **upload key**. The key and its passwords live outside the repo; never commit them.

One-time setup:

1. Create the folder `.picwise` in your home folder, and in it the key (keytool asks for a password and your name):

   ```sh
   keytool -genkeypair -v -storetype PKCS12 -keystore picwise-upload.jks -alias picwise -keyalg RSA -keysize 4096 -validity 10000
   ```

2. Next to it, create `signing.properties`. With PKCS12, both passwords are the same one. In this file a backslash in a password must be doubled.

   ```properties
   storeFile=picwise-upload.jks
   storePassword=...
   keyAlias=picwise
   keyPassword=...
   ```

3. Back up both files somewhere safe.

The privacy policy is [`PRIVACY.md`](../PRIVACY.md). The app (`PrivacyPolicyRow.tsx`) and the Play Store listing link to it on `main`: update it, and its date, whenever the app starts to store or send something new.

Each release:

1. `npm version patch|minor|major --no-git-tag-version`: Google Play refuses a version it already has.
2. In `android/`, run `gradlew bundleRelease`. Release builds are shrunk and obfuscated by R8 (`proguard-rules.pro`): try one on a phone first. The bundle is `android/app/build/outputs/bundle/release/app-release.aab`.

3. For GitHub, run `gradlew assembleRelease` too and attach the APK to a release tagged `vMAJOR.MINOR.PATCH`. Update the version in the README's install steps. Google Play signs its copy with its own key by default, so people can't switch between the two versions without uninstalling.

Without the key, `assembleRelease` still works, signed with the debug key, and `bundleRelease` refuses. A phone can't switch between the two keys: uninstall the app first, which clears its data.

## Tuning: `src/config/clutterConfig.ts`

One typed, commented file holds every number of this flow: batch sizes, what is scanned first, how sure the AI must be (and how much less for large photos), battery and retry limits. Texts and tests read from it too. Batch sizes apply from the next batch; the rest at once, without scanning again.

Two tables live elsewhere on purpose: how likely each kind of photo is to be clutter (`clutterScore.ts`), and animation timings.

## Background clutter scan

`src/features/scan/scanEngine.ts` is one serial loop, one photo at a time. Its parts: `libraryIndex` (all photos, in scan order), `scanPower` (battery), `scanAhead` (how far ahead on battery), `scanSession` (service, keep-alive, model hold) and `scanPrefetch` (exports the next photo early).

- **Order** (`scanQueue`): the most space to win first, which is size × the chance of clutter guessed from file name and album. By size alone the AI would start with a hundred big camera photos, mostly keepers, before finding a card.
- **Verdict** (`clutterBar`): the larger a photo, the less certain the AI must be. People, pets and IDs always keep the normal bar.
- **Finds** (`finds.ts`): clutter still to decide on, cached per stored group, so one new result doesn't recompute the library.
- **Results** (`scanResultsStore`) store the model's answers, not the verdict, in one MMKV key per month taken (only a storage detail), written in batches. The clutter score is recomputed on read (`scoreRecord`), so tuning `clutterScore.ts` applies to every scanned photo without re-running the model. Bump `ANALYSIS_VERSION` when the questions or the model change, to scan again.
- **Missing photos** (`libraryIndex`): results of deleted photos are dropped. With "Select photos" access a photo may only be hidden, so its result is kept, except for undecided clutter (its card would have no photo to show).
- **Done** wins over every pause: with nothing left to scan, a low battery or a missing model holds nothing up, and the deck shows "All clear".
- **Failures:** a failing photo is retried after all the others, and skipped after 3 attempts. Too many failures in a row pause the scan with a Retry. So does the app dying several times in a row while scanning (`crashGuard.ts`): the scan starts by itself, so it would otherwise crash on every launch.
- **Smooth swiping while it runs:**
  - llama.rn would pin its threads to the 4 fastest cores, where Android runs the UI thread and RenderThread. ggml busy-waits on them, so drags stuttered. `inferenceCores.ts` leaves the 2 fastest cores free and gives the model up to 2 cores of the next tier (`cpu_mask`, a hex bitmask; both numbers are `cores` in `clutterConfig.ts`), using the core clocks that `AppInfoModule` reports.
  - The 2 fastest cores were tried and dropped: they gave no gain on a Galaxy M53 (31 ms per token, against 29), because the live scan's animation keeps them busy. A 4th slower core gained only about 3% (28.2 ms). It ran on 3 until a scan took about 24% of the battery an hour on a Nothing A069P; it now uses 2, which is slower.
  - `interactionGate.ts`: no model step starts while a finger is on a card, or for 450 ms after (the fly-out). A step already running finishes.
  - Results are scored once per record and day (`scoreRecord` memo). Cards keep the same objects, and only the parts showing live numbers re-render as each photo is scanned.
- **Waits** without spinning for photo access, the AI model, a resume, the battery (only while unplugged: power saving on, or ≤ 15%; toggle in Settings) and the foreground. Battery pauses offer _Scan anyway_, which holds until that reason changes (e.g. plugging in, or power saving turning into a low battery).
- **On battery** (`scanAhead.ts`) the scan works only so far ahead: it pauses with 200 photos ready to swipe and goes on when 80 are left (`onBattery` in `clutterConfig.ts`). It also pauses after checking 500 photos, for libraries with little clutter, and goes on once a batch (20) is swiped, or everything found so far. That count starts again with the app. Plugged in, it checks everything. _Scan anyway_ holds until the phone is plugged in. Plugging in while the app is closed doesn't start it: Android forbids starting the service from the background.
- **App minimized:** React Native pauses every JS timer when the activity pauses, unless a headless JS task is running (`JavaTimerManager`). So once the user taps _Keep scanning in the background_:
  1. `ScanService`, a foreground service (type `dataSync`), keeps the process alive with a progress notification that has a Pause action, and holds a wake lock for up to an hour per run, so the scan goes on with the screen off. The notification uses a default-importance channel without sound, so it shows in the status bar. Start and stop are always sent as intents, in order, so a quick stop-then-start can't leave JS believing a service runs. `adb logcat -s PicwiseScan` shows its lifecycle.
  2. A headless task (`PicwiseScanKeepAlive`, registered in `index.js`) runs in the existing JS runtime and keeps timers alive until the scan stops.
  3. The classifier is held (`holdClassifier`), so it isn't freed on backgrounding.
- The service only ever starts from that tap, and lasts for that one scan: Google Play accepts `dataSync` for local work only when the user starts it. The app must be visible (Android 12+) and stops when the scan is done or paused. It is never restarted after the process dies; the next launch resumes from the stored results. Without the service (not asked for, refused or timed out), the scan pauses while minimized.
- `POST_NOTIFICATIONS` is asked once, the first time that button is tapped. If denied, the scan still runs with a hidden notification.

## Deleting photos

**Minimum Android: 11 (API 30).** Scoped storage forbids deleting other apps' media directly, so Picwise uses `MediaStore.createTrashRequest` / `createDeleteRequest`: Android shows **one** system confirmation per 2,000 photos (its limit per request; larger deletes are split, `MAX_REMOVE`).

- **Move to trash** (default): restorable for 30 days from the phone's _Recently deleted_, then purged by the OS.
- **Delete permanently**: frees space immediately; can't be undone.
- Flow (shared by grid, viewer and Review, `removePhotosFlow.ts`): Picwise sheet (trash vs permanent) → Android confirmation → optimistic removal from the shared gallery store + toast. MediaStore's change event then reconciles with a silent reload.
- If a confirmation result is ever lost (e.g. a dev reload while the dialog was up), the next delete recovers instead of reporting "busy" forever.
- Grid selection: hold a photo (400 ms, long-press haptic), then drag across visible tiles: only the tiles your finger passes over are selected (starting on a selected tile deselects instead). The list doesn't scroll during a drag; scroll first, then drag-select. Tap toggles; Android back exits selection. Selection lives in `selectionStore` and each tile subscribes to its own flag, so a drag re-renders only the tiles that change.

## Photo permissions

| Android       | Requested                                               | "Select photos"                                 |
| ------------- | ------------------------------------------------------- | ----------------------------------------------- |
| 14+ (API 34+) | `READ_MEDIA_IMAGES` + `READ_MEDIA_VISUAL_USER_SELECTED` | Supported: reported as `limited`, with a banner |
| 13 (API 33)   | `READ_MEDIA_IMAGES`                                     | n/a                                             |
| 11 to 12L     | `READ_EXTERNAL_STORAGE` (`maxSdkVersion=32`)            | n/a                                             |

Status lives in one store (`src/features/permissions/usePhotoAccess.ts`) and is re-checked whenever the app returns to the foreground, so changes made in system Settings apply immediately. iOS has a permission mapping but no native media module yet.

## Build notes

- **Network:** release builds hold `INTERNET` for one thing, downloading the AI model. Photos never leave the device.
- `reactNativeArchitectures=arm64-v8a` in `android/gradle.properties` keeps dev builds fast. Widen it for release builds or x86 emulators.
- iOS (`ios/`) is kept from the template but requires macOS/Xcode to build.

## Troubleshooting

| Symptom                               | Fix                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `adb: command not found`              | Open a new terminal after setting `Path`, or check that `%ANDROID_HOME%\platform-tools` exists                    |
| `No connected devices`                | Re-plug the cable, switch to File transfer mode, accept the RSA prompt, then run `adb kill-server && adb devices` |
| `NDK not found` / CMake errors        | Install the exact NDK version listed above in SDK Manager                                                         |
| Build fails after adding a native lib | `npm run clean:android`, then `npm run android`                                                                   |
| Stale JS / weird bundling             | `npm start -- --reset-cache`                                                                                      |
