/**
 * A coupon code from a link (`/g/<CODE>`, `/app/gutschein/<CODE>`) as the API normalises it: spaces removed,
 * upper case, 3–40 letters or digits (`STORE_CODE_RE` in apps/api/src/promo/rules.ts). Null otherwise.
 */
export function displayCode(raw: string): string | null {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // keep the raw value; the pattern below rejects it if it is not a code
  }
  const code = value.replace(/\s+/g, '').toUpperCase();
  return /^[A-Z0-9]{3,40}$/.test(code) ? code : null;
}
