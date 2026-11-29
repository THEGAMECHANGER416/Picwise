# Picwise

An AI-powered image cleanup and management system for intelligent photo classification, clutter detection, and automated gallery optimization.

Bare **React Native 0.88** (no Expo) · TypeScript (strict) · New Architecture + Hermes · React Navigation 7 · Unistyles 3 · Reanimated 4 · Zustand + MMKV.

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
  app/            App root, providers, navigation (stack + typed routes)
  features/       One folder per feature (screens, hooks, feature stores)
    home/
  components/     Design system: ui/ primitives + icons.ts registry
  theme/          Tokens (palette, light/dark themes, typography, spacing) + Unistyles config
  store/          App-wide Zustand stores, persisted to MMKV
  lib/            Pure utilities (storage, haptics, color)
```

**Conventions**

- Import from `src` via the `@/` alias (`import { Screen } from '@/components'`).
- **Styling:** `StyleSheet.create(theme => ...)` from `react-native-unistyles`. Never hard-code colours; use semantic tokens (`theme.colors.*`). Theme switches repaint natively, so avoid `useUnistyles()` except in tiny leaf components.
- **Variants:** `const styled = styles.useVariants({...})`, then read from `styled` (the return value; lint-enforced).
- **Screens:** every navigator screen renders inside `Screen` (fixed) or `ScrollScreen` (edge-to-edge scrolling).
- **Icons:** add to `src/components/icons.ts` and import from there; the `lucide-react-native` barrel would bundle every icon (lint-enforced).
- **Fonts:** Plus Jakarta Sans, one file per weight in `android/app/src/main/assets/fonts` (a test enforces tokens ↔ files).
- Zustand: always subscribe with a selector (`useStore(s => s.x)`).
- Named exports only; inline style literals are lint errors.

**Versioning:** `package.json` `version` is the single source of truth. Gradle derives `versionName` and `versionCode` (`MAJOR*10000 + MINOR*100 + PATCH`). Bump with `npm version patch|minor|major`.

## Build notes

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
