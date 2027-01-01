import type { Href } from 'expo-router';
import { t } from './i18n';
import type { PortalVehicle, Protection } from './portal';
import { pt } from './portal-i18n';

export interface SetupStep {
  // The mobile number is optional since 2026-12-18 and no set-up step (it is offered after the payment).
  key: 'vehicle' | 'channel' | 'decal';
  done: boolean;
  title: string;
  /** One or two sentences: why this step and what happens after it (2026-11-29). */
  info?: string;
  go: string;
  href: Href;
}

/** What `GET /v1/orders` says about a printed sticker; only the fields the guide needs. */
export interface SetupOrder {
  status: string;
  vehicleId: string | null;
}

/** Where the printed sticker of a vehicle stands: none ordered, being packed, on its way or there. */
export type StickerState = 'order' | 'pack' | 'attach';

const PREPARING = ['paid', 'in_production', 'packed'];
const SENT = ['shipped', 'delivered'];

export function stickerState(orders: SetupOrder[], vehicleId: string | undefined): StickerState {
  const mine = orders.filter((o) => o.vehicleId === vehicleId);
  if (mine.some((o) => PREPARING.includes(o.status))) return 'pack';
  if (mine.some((o) => SENT.includes(o.status))) return 'attach';
  return 'order';
}

/**
 * The real set-up steps (OW-14), counted the same everywhere (P11): vehicle with QR code, the app
 * connected for notifications, the verified mobile number (the SMS after 30 minutes) and the decal
 * tested on the car. One plan, so every step counts. The last step follows the printed sticker
 * (2026-11-29): order it (or print it yourself) → it is being packed → stick it on and test it.
 */
export function setupSteps(
  protection: Protection,
  vehicles: PortalVehicle[],
  orders: SetupOrder[] = [],
  /** In a free trial there is no sticker to order yet: print the code at home. */
  trial = false,
): SetupStep[] {
  const first = vehicles[0] ?? null;
  const vehicleHref: Href = first
    ? { pathname: '/fahrzeug/[id]', params: { id: first.id } }
    : '/fahrzeuge';
  const printHref: Href = first
    ? { pathname: '/fahrzeug/drucken/[id]', params: { id: first.id } }
    : '/fahrzeuge';
  // „Aufkleber bestellen“ opens the order confirmation at once (2026-11-29).
  const orderHref: Href = first
    ? { pathname: '/fahrzeug/drucken/[id]', params: { id: first.id, bestellen: '1' } }
    : '/fahrzeuge';
  const sticker = stickerState(orders, first?.id);
  const decal: Pick<SetupStep, 'title' | 'info' | 'go' | 'href'> =
    sticker === 'order' && trial
      ? {
          title: t('trialPrintTitle'),
          info: t('trialPrintInfo'),
          go: t('trialPrintGo'),
          href: printHref,
        }
      : sticker === 'order'
        ? {
            title: t('stickerOrderTitle'),
            info: t('stickerOrderInfo'),
            go: t('stickerOrderGo'),
            href: orderHref,
          }
        : sticker === 'pack'
          ? {
              title: t('stickerPackTitle'),
              info: t('stickerPackInfo'),
              go: t('stickerPackGo'),
              href: printHref,
            }
          : {
              title: t('stickerAttachTitle'),
              info: t('stickerAttachInfo'),
              go: pt('protection.goDecal'),
              href: vehicleHref,
            };
  return [
    {
      key: 'vehicle',
      done: vehicles.length > 0,
      title: pt('setup.vehicleTitle'),
      info: t('signUpNext5'),
      go: pt('portal.createQr'),
      href: '/fahrzeuge',
    },
    {
      key: 'channel',
      done: protection.steps.channel,
      title: pt('protection.stepChannel'),
      info: t('setupChannelInfo'),
      go: pt('protection.goChannel'),
      href: '/benachrichtigungen',
    },
    { key: 'decal', done: protection.steps.decal, ...decal },
  ];
}

export function setupSummary(steps: SetupStep[]) {
  const left = steps.filter((s) => !s.done).length;
  return {
    done: steps.length - left,
    total: steps.length,
    left,
    complete: left === 0,
    next: steps.find((s) => !s.done) ?? null,
  };
}
