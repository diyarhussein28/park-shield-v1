// Store coupons PoC P2 (docs/superpowers/specs/2026-12-09-store-coupons-design.md §13): checks that the App
// Store Connect API can list our offer-code offers and create + deactivate one custom code. Runs inside the
// production `api` container (the only place with ASC_*), started by asc-coupon-probe.sh. Plain Node, no deps.
//
//   mode "list"  — read only: the offer-code offers of the yearly subscription and of the Lifetime IAP
//   mode "probe" — also creates ONE custom code (500 redemptions, Apple's smallest batch) under „Coupon 25 Annual“ and „Coupon 25
//                  Lifetime“ and deactivates it at once. The code string is random and never printed in full.
//
// Prints HTTP statuses, ids and offer names only, never the key.
import { createPrivateKey, randomBytes, sign } from 'node:crypto';

const MODE = process.env.ASC_PROBE_MODE ?? 'list';
const SUBSCRIPTION_ID = process.env.ASC_SUBSCRIPTION_ID ?? '6838108569'; // parkshield_yearly
const IAP_ID = process.env.ASC_IAP_ID ?? '6839814481'; // parkshield_lifetime
const API = 'https://api.appstoreconnect.apple.com';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' });
  const body = b64({
    iss: process.env.ASC_ISSUER_ID,
    iat: now,
    exp: now + 600,
    aud: 'appstoreconnect-v1',
  });
  const key = createPrivateKey(process.env.ASC_PRIVATE_KEY.replace(/\\n/g, '\n'));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${sig.toString('base64url')}`;
}

async function call(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await r.json().catch(() => ({}));
  const err = json.errors?.[0];
  console.log(
    `${method} ${path.split('?')[0]} → HTTP ${r.status}${err ? ` ${err.code}: ${err.detail ?? err.title}` : ''}`,
  );
  return { status: r.status, json };
}

async function offers(paths) {
  for (const p of paths) {
    const { status, json } = await call('GET', p);
    if (status === 200) {
      for (const o of json.data ?? []) {
        console.log(
          `  offer ${o.type} ${o.id} „${o.attributes?.name}“ active=${o.attributes?.active}`,
        );
      }
      return json.data ?? [];
    }
  }
  return [];
}

function randomCode() {
  // A–Z0–9 only (Apple: no special characters), 14 characters, prefix marks it as a PoC code.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'PSPOC' + [...randomBytes(9)].map((b) => alphabet[b % alphabet.length]).join('');
}

async function probe(offer, codeType, offerType) {
  if (!offer) {
    console.log(`  no offer found for ${codeType}, skipped`);
    return;
  }
  const code = randomCode();
  const created = await call('POST', `/v1/${codeType}`, {
    data: {
      type: codeType,
      attributes: {
        customCode: code,
        numberOfCodes: 500,
        expirationDate: new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10),
      },
      relationships: { offerCode: { data: { type: offerType, id: offer.id } } },
    },
  });
  const id = created.json.data?.id;
  if (!id) return;
  console.log(`  created ${codeType} ${id} (${code.slice(0, 5)}…, 500 redemptions)`);
  const off = await call('PATCH', `/v1/${codeType}/${id}`, {
    data: { type: codeType, id, attributes: { active: false } },
  });
  console.log(
    `  deactivated: ${off.json.data?.attributes?.active === false ? 'yes' : 'CHECK IN APP STORE CONNECT'}`,
  );
}

for (const v of ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_PRIVATE_KEY']) {
  if (!process.env[v]) {
    console.log(`missing ${v}`);
    process.exit(1);
  }
}
console.log('Annual (subscription) offer codes:');
const annual = await offers([`/v1/subscriptions/${SUBSCRIPTION_ID}/offerCodes?limit=50`]);
console.log('Lifetime (in-app purchase) offer codes:');
const lifetime = await offers([
  `/v2/inAppPurchases/${IAP_ID}/offerCodes?limit=50`,
  `/v1/inAppPurchases/${IAP_ID}/offerCodes?limit=50`,
]);
if (MODE === 'probe') {
  const byName = (list) => list.find((o) => /Coupon 25/.test(o.attributes?.name ?? ''));
  console.log('Probe Annual:');
  await probe(byName(annual), 'subscriptionOfferCodeCustomCodes', 'subscriptionOfferCodes');
  console.log('Probe Lifetime:');
  await probe(byName(lifetime), 'inAppPurchaseOfferCodeCustomCodes', 'inAppPurchaseOfferCodes');
}
