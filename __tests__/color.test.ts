import { withAlpha } from '@/lib/color';

describe('withAlpha', () => {
  it('converts #RRGGBB to rgba', () => {
    expect(withAlpha('#FF6B4A', 0.5)).toBe('rgba(255, 107, 74, 0.5)');
    expect(withAlpha('#0b0b0c', 0)).toBe('rgba(11, 11, 12, 0)');
  });

  it('rejects non-hex input', () => {
    expect(() => withAlpha('rgba(0,0,0,1)', 1)).toThrow();
    expect(() => withAlpha('#FFF', 1)).toThrow();
  });
});
