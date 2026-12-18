import { describe, expect, it } from 'vitest';
import { DEMO_QR_PATH, DEMO_QR_SIZE, DEMO_SCAN_URL } from '../../../mobile/src/lib/demo-qr-data';
import { qrMatrix } from './qr';

/** The app's demo sticker (2026-12-18) must encode the website's /demo page, never a real code. */
describe('demo sticker QR in the app', () => {
  it('is the QR code of https://park-shield.de/demo', () => {
    expect(DEMO_SCAN_URL).toBe('https://park-shield.de/demo');
    const m = qrMatrix(DEMO_SCAN_URL);
    expect(DEMO_QR_SIZE).toBe(m.length);
    let d = '';
    m.forEach((row, r) => {
      let c = 0;
      while (c < row.length) {
        if (!row[c]) {
          c++;
          continue;
        }
        let e = c;
        while (e < row.length && row[e]) e++;
        d += `M${c} ${r}h${e - c}v1h${c - e}z`;
        c = e;
      }
    });
    expect(DEMO_QR_PATH).toBe(d);
  });
});
