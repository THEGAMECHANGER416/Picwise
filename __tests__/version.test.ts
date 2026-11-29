import { appVersion, toVersionCode } from '@/lib/version';

import { version } from '../package.json';

describe('version', () => {
  it('matches the Gradle versionCode formula', () => {
    expect(toVersionCode('0.0.1')).toBe(1);
    expect(toVersionCode('1.2.3')).toBe(10203);
    expect(toVersionCode('2.10.0')).toBe(21000);
  });

  it('rejects non-semver strings', () => {
    expect(() => toVersionCode('1.0')).toThrow();
    expect(() => toVersionCode('1.0.0-beta')).toThrow();
  });

  it('derives from package.json', () => {
    expect(appVersion.name).toBe(version);
  });
});
