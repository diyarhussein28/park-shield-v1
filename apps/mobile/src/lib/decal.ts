import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { ApiError, authHeaders } from './api';
import { API_URL } from './config';
import { demoActive } from './demo-mode';

/**
 * The free self-print files (OW-04, „Selbst drucken – kostenlos“): the 80 × 80 mm PDF with cut marks,
 * a 300 dpi PNG and the SVG, each rendered by the API from the vehicle's current code.
 */
export type DecalFile = 'pdf' | 'png' | 'svg';

const FILES: Record<DecalFile, { path: string; mimeType: string; UTI: string; ext: string }> = {
  pdf: { path: 'decal.pdf', mimeType: 'application/pdf', UTI: 'com.adobe.pdf', ext: 'pdf' },
  png: { path: 'decal.png', mimeType: 'image/png', UTI: 'public.png', ext: 'png' },
  svg: {
    path: 'decal-download.svg',
    mimeType: 'image/svg+xml',
    UTI: 'public.svg-image',
    ext: 'svg',
  },
};

/** Downloads a decal file with the session into a temporary file, used, then deleted again. */
async function withDecalFile(
  vehicleId: string,
  kind: DecalFile,
  use: (file: File) => Promise<void>,
): Promise<void> {
  // The read-only demo (2026-12-18): print and share stay with the real sticker of a subscriber.
  if (demoActive()) throw new ApiError(403, { error: 'demo_read_only' });
  const res = await fetch(`${API_URL}/v1/vehicles/${vehicleId}/${FILES[kind].path}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const file = new File(Paths.cache, `parkshield-aufkleber-${Date.now()}.${FILES[kind].ext}`);
  try {
    file.write(new Uint8Array(await res.arrayBuffer()));
    await use(file);
  } finally {
    if (file.exists) file.delete();
  }
}

/**
 * „Teilen oder sichern“: the share sheet (save to Files or Photos, AirDrop, mail). The temporary file
 * is deleted again afterwards.
 */
export async function shareDecalFile(vehicleId: string, kind: DecalFile): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing_unavailable');
  const { mimeType, UTI } = FILES[kind];
  await withDecalFile(vehicleId, kind, (file) => Sharing.shareAsync(file.uri, { mimeType, UTI }));
}

export const shareDecalPdf = (vehicleId: string) => shareDecalFile(vehicleId, 'pdf');

/** „Drucken“: the system print dialog with the PDF (AirPrint / Android print service). */
export async function printDecalPdf(vehicleId: string): Promise<void> {
  await withDecalFile(vehicleId, 'pdf', (file) => Print.printAsync({ uri: file.uri }));
}

/**
 * The decal preview (GET /v1/vehicles/:id/decal.svg) of the vehicle's current code. Every decal has
 * the same design (2026-11-29). The token id is part of the URL as a cache-busting key, so a new code
 * never shows the old QR from the image cache.
 */
export function decalPreviewUrl(vehicle: {
  id: string;
  decal: { tokenId: string } | null;
}): string | null {
  const d = vehicle.decal;
  if (!d) return null;
  // The read-only demo: the real decal design with the demo code, public (no session).
  if (demoActive()) return `${API_URL}/v1/demo/decal.svg`;
  return `${API_URL}/v1/vehicles/${vehicle.id}/decal.svg?${new URLSearchParams({ k: d.tokenId })}`;
}

/**
 * What a decal may claim (redesign 2027, Start and the vehicle screens alike): „aktiv“ only once the
 * sticker has been tested, and not during a change-over (the new sticker's code is not tested yet);
 * NFC only on our chip stickers, which carry a serial number. A self-printed sticker is QR only.
 */
export function stickerStatus(decal: {
  lastTestAt: string | null;
  serial?: string | null;
  changeOver?: { oldCodeUntil: string | null } | null;
}): { tested: boolean; nfc: boolean } {
  return { tested: Boolean(decal.lastTestAt && !decal.changeOver), nfc: Boolean(decal.serial) };
}

/*
 * „Sperren“ and „Neuen Code erstellen“ change what every screen shows of a decal.
 * Screens that show one (Start, Fahrzeuge, the vehicle page) subscribe and reload at once, so the new
 * code is visible without switching tabs (Stage 4.3).
 */
const listeners = new Set<() => void>();

export function onDecalChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function decalChanged(): void {
  for (const l of [...listeners]) l();
}
