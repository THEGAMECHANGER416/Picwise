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
    });
  });
});
