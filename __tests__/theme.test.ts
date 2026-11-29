import { darkTheme, lightTheme } from '@/theme';

// Node APIs are typed locally so `@types/node` never leaks into app code.
const { readFileSync } = jest.requireActual<{
  readFileSync(path: string, encoding: 'utf8'): string;
}>('fs');

// Jest runs with <rootDir> (the project root) as the working directory.
const RES_DIR = 'android/app/src/main/res';

function nativeBackground(valuesDir: string): string | undefined {
  const xml = readFileSync(`${RES_DIR}/${valuesDir}/colors.xml`, 'utf8');
  return /<color name="picwise_background">(#[0-9A-Fa-f]{6,8})<\/color>/
    .exec(xml)?.[1]
    ?.toUpperCase();
}

describe('theme', () => {
  it('keeps the Android window background in sync with the JS theme', () => {
    expect(nativeBackground('values')).toBe(
      lightTheme.colors.background.toUpperCase(),
    );
    expect(nativeBackground('values-night')).toBe(
      darkTheme.colors.background.toUpperCase(),
    );
  });

  it('shares non-color tokens between light and dark themes', () => {
    expect(lightTheme.dark).toBe(false);
    expect(darkTheme.dark).toBe(true);
    expect(darkTheme.spacing).toBe(lightTheme.spacing);
  });
});
