import { darkTheme, fonts, lightTheme, palette } from '@/theme';

// Node APIs are typed locally so `@types/node` never leaks into app code.
const { readFileSync, readdirSync } = jest.requireActual<{
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
}>('fs');

// Jest runs with <rootDir> (the project root) as the working directory.
const RES_DIR = 'android/app/src/main/res';
const FONTS_DIR = 'android/app/src/main/assets/fonts';

function nativeColor(valuesDir: string, name: string): string | undefined {
  const xml = readFileSync(`${RES_DIR}/${valuesDir}/colors.xml`, 'utf8');
  return new RegExp(`<color name="${name}">(#[0-9A-Fa-f]{6,8})</color>`)
    .exec(xml)?.[1]
    ?.toUpperCase();
}

describe('theme', () => {
  it('keeps the Android window background in sync with the JS theme', () => {
    expect(nativeColor('values', 'picwise_background')).toBe(
      lightTheme.colors.background.toUpperCase(),
    );
    expect(nativeColor('values-night', 'picwise_background')).toBe(
      darkTheme.colors.background.toUpperCase(),
    );
  });

  it('keeps the native brand colours in sync with the palette', () => {
    expect(nativeColor('values', 'picwise_primary')).toBe(palette.coral500);
    expect(nativeColor('values', 'picwise_accent')).toBe(palette.amber500);
  });

  it('gives light and dark themes the same token keys', () => {
    expect(Object.keys(darkTheme.colors).sort()).toEqual(
      Object.keys(lightTheme.colors).sort(),
    );
    expect(darkTheme.spacing).toBe(lightTheme.spacing);
  });

  // A fontFamily with no matching file silently falls back to Roboto on Android,
  // and a bundled file no token uses is dead weight in the APK.
  it('bundles exactly the font files the typography tokens use', () => {
    const bundled = readdirSync(FONTS_DIR)
      .filter(file => file.endsWith('.ttf'))
      .map(file => file.replace(/\.ttf$/, ''))
      .sort();
    expect(bundled).toEqual(Object.values(fonts).sort());
  });
});
