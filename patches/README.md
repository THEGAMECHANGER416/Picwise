# Dependency patches

Applied automatically by `patch-package` on every `npm install` (`postinstall`).
Keep each patch minimal, explain it here, and drop it once fixed upstream.

No patches at the moment. Document each new one here: the patch, why, and when to remove it.

## Pinned pre-releases (no patch, but pinned exactly on purpose)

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
