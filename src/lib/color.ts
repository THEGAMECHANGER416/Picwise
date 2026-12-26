/** `#RRGGBB` → `rgba(r, g, b, alpha)`. Throws on anything else (tokens are always 6-digit hex). */
export function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`withAlpha expects #RRGGBB, got "${hex}"`);
  }
  const channel = (offset: number) =>
    parseInt(hex.slice(offset, offset + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${alpha})`;
}
