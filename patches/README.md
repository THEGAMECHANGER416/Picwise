# Dependency patches

Applied automatically by `patch-package` on every `npm install` (`postinstall`).
Keep each patch minimal, explain it here, and drop it once fixed upstream.

Document each new one here: the patch, why, and when to remove it.

- **`react-native-haptic-feedback` 3.0.0** (pinned): longer fallback pulses for
  `selection` (10 → 35 ms), `impactLight` (20 → 45), `impactMedium` (40 → 60)
  and the success/warning notifications. Apart from those two (always plain
  pulses, on every phone), they only play on phones whose motor
  has no haptic primitives (e.g. Galaxy M53), where 10-20 ms ends before the
  motor has spun up and nothing is felt (Samsung's own taps there are 55 ms).
  Also marks vibrations as touch feedback on Android 12 and below (upstream
  does so only from 13), so they obey the system's touch vibration setting.
  Native code: changing it needs `npm run android`. Remove once upstream's
  fallbacks can be felt on such phones.

- **`llama.rn` 0.13.0-rc.12**: `decide()` keeps the last image's encoding (about
  1 MB, freed with the vision model) and reuses it when the next question is
  about the same file. Upstream runs the vision encoder again for every
  question, and we ask two per photo. The answers are the same. C++ only
  (`rn-decision.*`, `rn-llama.*`), and it needs the build from source (see
  below). Remove once upstream reuses encoded images across `decide()` calls.

## Pinned pre-releases (pinned exactly on purpose)

- **`llama.rn` 0.13.0-rc.12**: the on-device classifier needs `LlamaContext.decide()`
  with the `lfm3-d1` decision type (LiquidAI d1-2B), which only exists in the
  0.13 release candidates (stable 0.12.9 has no decision API). Move to `0.13.x`
  stable once it ships, then re-check `src/features/classifier/classifier.ts`.
  - This rc builds llama.cpp from source on Android (`rnllamaBuildFromSource=true`
    in its own `gradle.properties`), so the first native build is slow.
  - Its `postinstall` downloads prebuilt artifacts with `tar`. On Windows, a GNU
    `tar` first on `PATH` (e.g. from Git Bash) can't read `C:\` paths; run
    `npm install` from PowerShell/cmd (Windows' own `tar`), or re-run
    `node node_modules/llama.rn/install/download-native-artifacts.js` there.
