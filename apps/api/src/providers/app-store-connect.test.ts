import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AscCodes, DisabledAppStoreCodes, FakeAppStoreCodes } from './app-store-connect';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const escaped = pem.replace(/\n/g, '\\n');

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function stub(responses: Array<{ status?: number; json: unknown }>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : undefined,
    });
    const r = responses.shift() ?? { json: {} };
    const status = r.status ?? 200;
    return { ok: status < 300, status, json: async () => r.json } as Response;
  });
  return { calls, fetch: fn as unknown as typeof fetch };
}

const make = (s: ReturnType<typeof stub>) =>
  new AscCodes({ keyId: 'KID123', issuerId: 'ISS', privateKey: escaped }, s.fetch);

describe('AscCodes', () => {
  it('finds a subscription offer by name', async () => {
    const s = stub([
      {
        json: {
          data: [
            { id: 'o1', attributes: { name: 'Other' } },
            { id: 'o2', attributes: { name: 'Coupon 25 Annual' } },
          ],
        },
      },
    ]);
    expect(await make(s).findOfferId('subscription', 'Coupon 25 Annual')).toBe('o2');
    expect(s.calls[0]!.url).toContain('/v1/subscriptions/6838108569/offerCodes');
    expect(s.calls[0]!.method).toBe('GET');
  });

  it('finds an iap offer by name, null when missing', async () => {
    const s = stub([{ json: { data: [] } }]);
    expect(await make(s).findOfferId('iap', 'x')).toBeNull();
    expect(s.calls[0]!.url).toContain('/v2/inAppPurchases/6839814481/offerCodes');
  });

  it('creates a subscription custom code', async () => {
    const s = stub([{ status: 201, json: { data: { id: 'c1' } } }]);
    const r = await make(s).createCustomCode({
      type: 'subscription',
      offerId: 'o2',
      code: 'ABC123',
      numberOfCodes: 500,
      expiresOn: '2027-01-31',
    });
    expect(r).toEqual({ id: 'c1' });
    const c = s.calls[0]!;
    expect(c.url).toContain('/v1/subscriptionOfferCodeCustomCodes');
    expect(c.method).toBe('POST');
    expect(c.body).toEqual({
      data: {
        type: 'subscriptionOfferCodeCustomCodes',
        attributes: { customCode: 'ABC123', numberOfCodes: 500, expirationDate: '2027-01-31' },
        relationships: { offerCode: { data: { type: 'subscriptionOfferCodes', id: 'o2' } } },
      },
    });
  });

  it('creates an iap custom code', async () => {
    const s = stub([{ status: 201, json: { data: { id: 'c2' } } }]);
    await make(s).createCustomCode({
      type: 'iap',
      offerId: 'o9',
      code: 'ZZ',
      numberOfCodes: 500,
      expiresOn: '2027-01-31',
    });
    const c = s.calls[0]!;
    expect(c.url).toContain('/v1/inAppPurchaseOfferCodeCustomCodes');
    expect((c.body as { data: { type: string } }).data.type).toBe(
      'inAppPurchaseOfferCodeCustomCodes',
    );
    expect(
      (c.body as { data: { relationships: { offerCode: { data: { type: string } } } } }).data
        .relationships.offerCode.data.type,
    ).toBe('inAppPurchaseOfferCodes');
  });

  it('deactivates a custom code with PATCH', async () => {
    const s = stub([{ json: { data: { id: 'c1' } } }]);
    await make(s).deactivateCustomCode('subscription', 'c1');
    const c = s.calls[0]!;
    expect(c.method).toBe('PATCH');
    expect(c.url).toContain('/v1/subscriptionOfferCodeCustomCodes/c1');
    expect(c.body).toEqual({
      data: {
        type: 'subscriptionOfferCodeCustomCodes',
        id: 'c1',
        attributes: { active: false },
      },
    });
  });

  it('sends a valid ES256 JWT', async () => {
    const s = stub([{ json: { data: [] } }]);
    await make(s).findOfferId('iap', 'x');
    const auth = s.calls[0]!.headers.authorization ?? s.calls[0]!.headers.Authorization;
    expect(auth!.startsWith('Bearer ')).toBe(true);
    const [h, b, sig] = auth!.slice(7).split('.');
    const head = JSON.parse(Buffer.from(h!, 'base64url').toString());
    const body = JSON.parse(Buffer.from(b!, 'base64url').toString());
    expect(head).toMatchObject({ alg: 'ES256', kid: 'KID123' });
    expect(body.aud).toBe('appstoreconnect-v1');
    expect(body.iss).toBe('ISS');
    expect(body.exp - body.iat).toBe(600);
    const ok = verify(
      'sha256',
      Buffer.from(`${h}.${b}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(sig!, 'base64url'),
    );
    expect(ok).toBe(true);
  });

  it('throws with status and Apple error code, never the key', async () => {
    const s = stub([
      {
        status: 409,
        json: { errors: [{ code: 'ENTITY_ERROR.ATTRIBUTE.INVALID', detail: 'bad' }] },
      },
    ]);
    const err = await make(s)
      .deactivateCustomCode('iap', 'x')
      .catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    const msg = (err as Error).message;
    expect(msg).toContain('409');
    expect(msg).toContain('ENTITY_ERROR.ATTRIBUTE.INVALID');
    expect(msg).not.toContain('PRIVATE KEY');
    expect(msg).not.toContain('Bearer');
    // Apple's detail can echo the custom code: never in the error (it reaches the logs).
    expect(msg).not.toContain('bad');
  });
});

describe('FakeAppStoreCodes', () => {
  it('stores and deactivates codes in memory', async () => {
    const f = new FakeAppStoreCodes();
    expect(f.available).toBe(true);
    expect(await f.findOfferId('iap', 'Coupon 25 Lifetime')).toBeTruthy();
    const { id } = await f.createCustomCode({
      type: 'iap',
      offerId: 'o',
      code: 'AA',
      numberOfCodes: 3,
      expiresOn: '2027-01-01',
    });
    expect(f.codes()).toEqual([{ id, code: 'AA', active: true }]);
    await f.deactivateCustomCode('iap', id);
    expect(f.codes()[0]!.active).toBe(false);
  });
});

describe('DisabledAppStoreCodes', () => {
  it('is unavailable and throws', async () => {
    const d = new DisabledAppStoreCodes();
    expect(d.available).toBe(false);
    await expect(d.findOfferId('iap', 'x')).rejects.toThrow();
    await expect(d.deactivateCustomCode('iap', 'x')).rejects.toThrow();
  });
});
