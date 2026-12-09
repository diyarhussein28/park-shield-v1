import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import type { AppStoreCodes, AppleOfferType } from './ports';

const API = 'https://api.appstoreconnect.apple.com';
const ASC_TIMEOUT_MS = 20_000;

export interface AscConfig {
  keyId: string;
  issuerId: string;
  /** PEM, either multi-line or one line with literal `\n` escapes (as in server.env). */
  privateKey: string;
  subscriptionId?: string;
  iapId?: string;
}

const KINDS = {
  subscription: {
    codes: 'subscriptionOfferCodeCustomCodes',
    offers: 'subscriptionOfferCodes',
  },
  iap: {
    codes: 'inAppPurchaseOfferCodeCustomCodes',
    offers: 'inAppPurchaseOfferCodes',
  },
} as const;

interface AscItem {
  id?: string;
  attributes?: { name?: string };
}
interface AscJson {
  data?: AscItem | AscItem[];
  errors?: { code?: string; detail?: string }[];
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** App Store Connect API (JWT ES256) for offer-code custom codes. Proven by infra/single/asc-coupon-probe.mjs. */
export class AscCodes implements AppStoreCodes {
  readonly available = true;
  private readonly subscriptionId: string;
  private readonly iapId: string;

  constructor(
    private readonly cfg: AscConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.subscriptionId = cfg.subscriptionId || '6838108569';
    this.iapId = cfg.iapId || '6839814481';
  }

  private token(): string {
    const now = Math.floor(Date.now() / 1000);
    const head = b64({ alg: 'ES256', kid: this.cfg.keyId, typ: 'JWT' });
    const body = b64({
      iss: this.cfg.issuerId,
      iat: now,
      exp: now + 600,
      aud: 'appstoreconnect-v1',
    });
    const key = createPrivateKey(this.cfg.privateKey.replace(/\\n/g, '\n'));
    const sig = sign('sha256', Buffer.from(`${head}.${body}`), {
      key,
      dsaEncoding: 'ieee-p1363',
    });
    return `${head}.${body}.${sig.toString('base64url')}`;
  }

  private async call(method: string, path: string, body?: unknown): Promise<AscJson> {
    const res = await this.fetchImpl(API + path, {
      method,
      headers: { authorization: `Bearer ${this.token()}`, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      // A hung Apple call must not stall the sweep or an ops „Code ersetzen“.
      signal: AbortSignal.timeout(ASC_TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => ({}))) as AscJson;
    if (!res.ok) {
      const e = json?.errors?.[0];
      // Apple's `detail` can echo the custom code: only the status and Apple's error code go into the error.
      throw new Error(
        `App Store Connect ${method} ${path.split('?')[0]} failed: HTTP ${res.status}` +
          (e?.code ? ` ${e.code}` : ''),
      );
    }
    return json;
  }

  async findOfferId(type: AppleOfferType, name: string): Promise<string | null> {
    const path =
      type === 'subscription'
        ? `/v1/subscriptions/${this.subscriptionId}/offerCodes?limit=50`
        : `/v2/inAppPurchases/${this.iapId}/offerCodes?limit=50`;
    const json = await this.call('GET', path);
    const list = Array.isArray(json.data) ? json.data : [];
    const hit = list.find((o) => o.attributes?.name === name);
    return hit?.id ?? null;
  }

  async createCustomCode(i: {
    type: AppleOfferType;
    offerId: string;
    code: string;
    numberOfCodes: number;
    expiresOn: string;
  }): Promise<{ id: string }> {
    const k = KINDS[i.type];
    const json = await this.call('POST', `/v1/${k.codes}`, {
      data: {
        type: k.codes,
        attributes: {
          customCode: i.code,
          numberOfCodes: i.numberOfCodes,
          expirationDate: i.expiresOn,
        },
        relationships: { offerCode: { data: { type: k.offers, id: i.offerId } } },
      },
    });
    const id = Array.isArray(json.data) ? undefined : json.data?.id;
    if (!id) throw new Error('App Store Connect create custom code: no id in the response');
    return { id };
  }

  async deactivateCustomCode(type: AppleOfferType, id: string): Promise<void> {
    const k = KINDS[type];
    await this.call('PATCH', `/v1/${k.codes}/${id}`, {
      data: { type: k.codes, id, attributes: { active: false } },
    });
  }
}

/** Local fake (dev, tests, CI): keeps codes in memory. */
export class FakeAppStoreCodes implements AppStoreCodes {
  readonly available = true;
  private readonly store: { id: string; code: string; active: boolean }[] = [];

  async findOfferId(type: AppleOfferType, name: string): Promise<string | null> {
    return `fake-offer-${type}-${name}`;
  }

  async createCustomCode(i: {
    type: AppleOfferType;
    offerId: string;
    code: string;
    numberOfCodes: number;
    expiresOn: string;
  }): Promise<{ id: string }> {
    const id = `fake-${randomUUID()}`;
    this.store.push({ id, code: i.code, active: true });
    return { id };
  }

  async deactivateCustomCode(_type: AppleOfferType, id: string): Promise<void> {
    const c = this.store.find((x) => x.id === id);
    if (c) c.active = false;
  }

  codes() {
    return this.store.map((c) => ({ ...c }));
  }
}

/** Production without ASC_* keys: coupons for Apple are simply not available (never a fake). */
export class DisabledAppStoreCodes implements AppStoreCodes {
  readonly available = false;
  private fail(): never {
    throw new Error('App Store Connect is not configured (ASC_* missing)');
  }
  async findOfferId(_type: AppleOfferType, _name: string): Promise<string | null> {
    return this.fail();
  }
  async createCustomCode(
    _i: Parameters<AppStoreCodes['createCustomCode']>[0],
  ): Promise<{ id: string }> {
    return this.fail();
  }
  async deactivateCustomCode(_type: AppleOfferType, _id: string): Promise<void> {
    return this.fail();
  }
}
