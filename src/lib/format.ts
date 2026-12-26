// Formatters are created once: Intl construction is expensive and these run
// per grid cell / per render.
const countFormat = new Intl.NumberFormat(undefined);
const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
});
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * Decimal (SI) units, matching Android's own storage screens since Android 8
 * (1 GB = 1000³ bytes), so numbers line up with what users see in Settings.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const maxExponent = BYTE_UNITS.length - 1;
  let exponent = Math.min(Math.floor(Math.log10(bytes) / 3), maxExponent);
  let value = bytes / 1000 ** exponent;
  // Rounding can carry into the next unit (999,999 B → "1000 KB"): step up.
  if (exponent < maxExponent && Math.round(value) >= 1000) {
    exponent += 1;
    value = bytes / 1000 ** exponent;
  }
  // 1 decimal below 10 (e.g. 4.2 GB), none above (e.g. 38 GB, 512 MB). Decide
  // on the *rounded* value, so 9.96 prints "10", not "10.0".
  const digits = exponent === 0 || Number(value.toFixed(1)) >= 10 ? 0 : 1;
  return `${value.toFixed(digits)} ${BYTE_UNITS[exponent]}`;
}

export function formatCount(value: number): string {
  return countFormat.format(value);
}

export function formatDate(epochMs: number): string {
  return dateFormat.format(epochMs);
}

export function formatTime(epochMs: number): string {
  return timeFormat.format(epochMs);
}

export function formatDateTime(epochMs: number): string {
  return dateTimeFormat.format(epochMs);
}

/** "image/jpeg" → "JPEG", "image/heic" → "HEIC". */
export function formatImageType(mimeType: string): string {
  const subtype = mimeType.split('/')[1]?.split(/[+;]/)[0] ?? '';
  return subtype && subtype !== '*' ? subtype.toUpperCase() : 'Image';
}

/** Width × height → "12.2 MP" (cameras are marketed by megapixels). */
export function formatMegapixels(width: number, height: number): string {
  return `${((width * height) / 1_000_000).toFixed(1)} MP`;
}
