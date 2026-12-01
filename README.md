# Picwise

An AI-powered image cleanup and management system for intelligent photo classification, clutter detection, and automated gallery optimization.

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

Versions are defined in [`android/build.gradle`](android/build.gradle). Keep them in sync when upgrading React Native.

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
  app/            App root, navigation (stack + typed routes), errors/ (boundaries, global handler)
  features/       One folder per feature (screens, hooks, feature stores)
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

- Codegen runs automatically during the Android build (`codegenConfig` in `package.json`) and generates the `com.picwise.app.specs.Native*Spec` base classes the Kotlin modules extend. **Changing a spec requires a rebuild** (`npm run android`), not just a Metro reload.
- Modules are registered in `PicwisePackage.kt` → `MainApplication.kt`.
- App code never imports a spec directly: use the feature wrappers (e.g. `src/features/gallery/api/mediaLibrary.ts`), which map native errors to `AppError`.
- Media queries run on a background thread and page with a keyset cursor (`DATE_ADDED desc, _ID desc`), so deep pages are as fast as the first. Order is "recently added", like the system gallery's Recents.
- Library-change events are debounced (500 ms) with a 2 s max wait, so a long import still refreshes. Reloads re-fetch everything already loaded (never shrinking the list), reuse unchanged photo objects, wait for an active drag-select to finish, and never interleave with pagination.

## Deleting photos

**Minimum Android: 11 (API 30).** Scoped storage forbids deleting other apps' media directly, so Picwise uses `MediaStore.createTrashRequest` / `createDeleteRequest`: Android shows **one** system confirmation for any number of photos.

- **Move to trash** (default): restorable for 30 days from the phone's _Recently deleted_, then purged by the OS.
- **Delete permanently**: frees space immediately; can't be undone.
- Flow (shared by grid and viewer, `useDeletePhotos`): Picwise sheet (trash vs permanent) → Android confirmation → optimistic removal from the shared gallery store + toast. MediaStore's change event then reconciles with a silent reload.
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

- **Network:** `INTERNET` is declared only in `android/app/src/debug/AndroidManifest.xml` (Metro). Release builds have no network permission.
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
