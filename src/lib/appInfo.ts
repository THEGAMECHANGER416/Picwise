import NativeAppInfo from '@/native/specs/NativeAppInfo';

/**
 * Build metadata from Android BuildConfig (Gradle derives it from package.json),
 * so the app shows exactly what was built and installed. Read once, lazily.
 */
let cached: ReturnType<typeof NativeAppInfo.getConstants> | null = null;

export function getAppInfo() {
  cached ??= NativeAppInfo.getConstants();
  return cached;
}
