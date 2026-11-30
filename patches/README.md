# Dependency patches

Applied automatically by `patch-package` on every `npm install` (`postinstall`).
Keep each patch minimal, explain it here, and drop it once fixed upstream.

| Patch                                                               | Why                                                                                                                                                                                                                                                                         | Remove when                                                        |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `react-native-zoom-toolkit+5.1.1.patch` (package pinned to `5.1.1`) | `ResumableZoom` passes dependency arrays to Reanimated hooks (`useDerivedValue` ×3, `useAnimatedStyle` ×1). They exist for web; on native Reanimated ignores them and logs "Dependencies should only be used on the web" in dev. Removing them changes no native behaviour. | zoom-toolkit stops passing deps on native (check on each upgrade). |
