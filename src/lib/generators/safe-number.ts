/**
 * Keeps a typed number inside a sensible range. Blank, NaN and infinite values become the
 * closest allowed value to zero, so a calculation never shows "NaN" or "Infinity".
 * Browsers only apply the min/max attributes of a number box to the arrow buttons, so a
 * value typed by hand has to be limited here, inside the calculation.
 */
export function clampNum(value: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    if (min <= 0 && max >= 0) return 0;
    return min;
  }
  return Math.min(max, Math.max(min, n));
}
