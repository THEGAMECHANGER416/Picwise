import { version } from '../../package.json';

/**
 * Mirrors android/app/build.gradle: versionCode = MAJOR*10000 + MINOR*100 + PATCH.
 * Replaced by the native AppInfo module (BuildConfig) in checkpoint 3.
 */
export function toVersionCode(semver: string): number {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(semver);
  if (!match) {
    throw new Error(`Invalid version "${semver}"`);
  }
  const [major, minor, patch] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ];
  return major * 10000 + minor * 100 + patch;
}

export const appVersion = {
  name: version,
  code: toVersionCode(version),
} as const;
