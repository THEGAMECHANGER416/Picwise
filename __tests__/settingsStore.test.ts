import { storage } from '@/lib/storage';
import { useSettingsStore } from '@/store/useSettingsStore';

describe('useSettingsStore', () => {
  beforeEach(() => {
    storage.clearAll();
    useSettingsStore.setState({
      themePreference: 'system',
      hasCompletedOnboarding: false,
    });
  });

  it('defaults to following the system theme', () => {
    expect(useSettingsStore.getState().themePreference).toBe('system');
  });

  it('persists the theme preference to MMKV', () => {
    useSettingsStore.getState().setThemePreference('dark');

    const persisted = JSON.parse(storage.getString('settings') ?? '{}');
    expect(persisted.state.themePreference).toBe('dark');
  });

  it('persists onboarding completion and drops actions from storage', () => {
    useSettingsStore.getState().completeOnboarding();

    const persisted = JSON.parse(storage.getString('settings') ?? '{}');
    expect(persisted.state).toEqual({
      themePreference: 'system',
      hasCompletedOnboarding: true,
      classifierBackend: 'cpu',
      classifierImageSize: 'small',
      scanInBackground: true,
      pauseOnLowBattery: true,
    });
  });
});

describe('sanitizeSettings', () => {
  // Imported lazily so the store above is the one under test.
  const { sanitizeSettings } = jest.requireActual<
    typeof import('@/store/useSettingsStore')
  >('@/store/useSettingsStore');

  it('keeps valid values', () => {
    expect(
      sanitizeSettings({
        themePreference: 'dark',
        hasCompletedOnboarding: true,
        classifierBackend: 'cpu',
        classifierImageSize: 'large',
        scanInBackground: false,
        pauseOnLowBattery: false,
      }),
    ).toEqual({
      themePreference: 'dark',
      hasCompletedOnboarding: true,
      classifierBackend: 'cpu',
      classifierImageSize: 'large',
      scanInBackground: false,
      pauseOnLowBattery: false,
    });
  });

  it('drops invalid or corrupt values so defaults apply', () => {
    expect(
      sanitizeSettings({
        themePreference: 'neon',
        hasCompletedOnboarding: 1,
        classifierBackend: 'npu',
        classifierImageSize: 2048,
        scanInBackground: 'yes',
        pauseOnLowBattery: 0,
      }),
    ).toEqual({});
    expect(sanitizeSettings(null)).toEqual({});
    expect(sanitizeSettings('garbage')).toEqual({});
  });
});
