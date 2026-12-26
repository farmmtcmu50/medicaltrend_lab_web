// Contact phone numbers on the booking forms: Thai numbers (0xx…, +66…) and international numbers
// with a country code (+44…, or 0044…). The browser and the Worker use the same check.

/**
 * Normalised number, or null when it is not a usable phone number.
 * Thai: 0 + 8–9 digits, or +66 + 8–9 digits. International: + country code, 8–15 digits in all (E.164).
 * Spaces, dashes, dots and brackets are ignored; a leading 00 counts as +.
 */
export function normalizePhone(input: string): string | null {
  let v = input.trim().replace(/[\s\-.()]/g, '');
  if (v.startsWith('00')) v = '+' + v.slice(2);
  if (/^0\d{8,9}$/.test(v)) return v;
  if (/^\+66\d{8,9}$/.test(v)) return v;
  if (/^\+[1-9]\d{7,14}$/.test(v)) return v;
  return null;
}
