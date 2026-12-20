import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildOpsApp, OpsAppModule } from '../apps';
import { loadEnv, repoRoot } from '../config/env';
import { createLogger } from '../core/logger';
import {
  createHarness,
  mailbox,
  provisionalSession,
  resetState,
  signIn,
  type Harness,
} from '../test/harness';
import { OPS_ACCESS, type OpsAccess } from './access';
import { StaffService } from './staff.service';

let h: Harness; // public app (for the 404 check and shared DB/Valkey)
let ops: NestFastifyApplication;
let staff: StaffService;

beforeAll(async () => {
  h = await createHarness();
  const env = loadEnv({
    MAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: '',
    STRIPE_SECRET_KEY: '',
    TWILIO_ACCOUNT_SID: '',
    PRINT_PARTNER: '',
  });
  ops = await buildOpsApp(env, createLogger(env));
  await ops.init();
  await ops.getHttpAdapter().getInstance().ready();
  staff = ops.get(StaffService);
});
afterAll(async () => {
  await ops.close();
  await h.close();
});
beforeEach(() => resetState(h));

/** A signed-in staff member with the given roles (the passkey ceremony is covered in E2E). */
async function staffSession(email: string, roles: string[]) {
  const { userId } = await staff.invite(null, { email, name: email.split('@')[0]!, roles });
  const s = await staff.createSession(userId, 'Chrome · Windows');
  const cookie = `ps_ops_session=${s.token}; ps_ops_csrf=${s.csrf}`;
  return { userId, headers: { cookie, 'x-csrf-token': s.csrf }, cookie };
}

describe('ops access policy (US-34)', () => {
  it('every api-ops route declares an access policy; public ones are allow-listed', () => {
    const env = loadEnv();
    const controllers = (OpsAppModule.forRoot(env, createLogger(env)).controllers ?? []) as (new (
      ...a: never[]
    ) => object)[];
    const PUBLIC_ALLOWED = new Set([
      'GET /ops/v1/health',
      'POST /ops/v1/auth/login/options',
      'POST /ops/v1/auth/login/verify',
      'POST /ops/v1/auth/invite/view',
      'POST /ops/v1/auth/invite/options',
      'POST /ops/v1/auth/invite/verify',
    ]);
    const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
    const routes: string[] = [];
    for (const ctrl of controllers) {
      const base = String(Reflect.getMetadata(PATH_METADATA, ctrl) ?? '');
      const classAccess = Reflect.getMetadata(OPS_ACCESS, ctrl) as OpsAccess | undefined;
      for (const name of Object.getOwnPropertyNames(ctrl.prototype)) {
        const handler = (ctrl.prototype as Record<string, unknown>)[name];
        if (typeof handler !== 'function' || name === 'constructor') continue;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        if (path === undefined) continue;
        const method = METHODS[Reflect.getMetadata(METHOD_METADATA, handler) as number];
        const route = `${method} /${[base, path].filter((p) => p && p !== '/').join('/')}`;
        routes.push(route);
        const access = (Reflect.getMetadata(OPS_ACCESS, handler) ?? classAccess) as
          OpsAccess | undefined;
        expect(access, `${route} has no access policy`).toBeDefined();
        if (access!.kind === 'public')
          expect(PUBLIC_ALLOWED.has(route), `${route} must not be public`).toBe(true);
        if (access!.kind === 'permission') expect(access!.permissions.length).toBeGreaterThan(0);
      }
    }
    expect(routes.length).toBeGreaterThan(8);
  });

  it('ops routes do not exist on the public API, and Caddy rejects /ops/* on the public site', async () => {
    for (const url of ['/ops/v1/health', '/ops/v1/me', '/ops/v1/staff']) {
      expect((await h.app.inject({ method: 'GET', url })).statusCode).toBe(404);
    }
    const caddy = readFileSync(
      join(repoRoot(), 'infra/ansible/roles/caddy/templates/Caddyfile.j2'),
      'utf8',
    );
    expect(caddy).toMatch(/@ops path \/ops\/\*\s+respond @ops 404/);
    expect(caddy).not.toMatch(/reverse_proxy[^\n]*:4001/); // api-ops is never proxied from the public site
  });
});

describe('staff sessions and permissions (AD-01, AD-02)', () => {
  it('needs a staff session; customer sessions do not work in ops', async () => {
    expect((await ops.inject({ method: 'GET', url: '/ops/v1/me' })).statusCode).toBe(401);
    const customer = await signIn(h, 'kunde@example.de');
    const cookie = customer.cookie.replace('ps_session', 'ps_ops_session');
    expect(
      (await ops.inject({ method: 'GET', url: '/ops/v1/me', headers: { cookie } })).statusCode,
    ).toBe(401);
  });

  it('shows the staff member’s roles and permissions; checks permissions, not roles', async () => {
    const support = await staffSession('support@parkshield.de', ['support']);
    const me = (
      await ops.inject({ method: 'GET', url: '/ops/v1/me', headers: support.headers })
    ).json();
    expect(me).toMatchObject({ email: 'support@parkshield.de', roles: ['support'] });
    expect(me.permissions).toEqual([
      'alerts.read_metadata',
      'customer.read_masked',
      'pii.decrypt_request',
    ]);
    const denied = await ops.inject({
      method: 'GET',
      url: '/ops/v1/staff',
      headers: support.headers,
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual({ error: 'permission_missing', missing: ['staff.manage'] });
  });

  it('a superadmin invites staff and changes roles; every change is audit-logged', async () => {
    const admin = await staffSession('admin@parkshield.de', ['superadmin']);
    const noCsrf = await ops.inject({
      method: 'POST',
      url: '/ops/v1/staff',
      headers: { cookie: admin.cookie },
      payload: { email: 'neu@parkshield.de', name: 'Neu', roles: ['support'] },
    });
    expect(noCsrf.statusCode).toBe(403);
    const invite = await ops.inject({
      method: 'POST',
      url: '/ops/v1/staff',
      headers: admin.headers,
      payload: { email: 'neu@parkshield.de', name: 'Neu', roles: ['support'] },
    });
    expect(invite.statusCode).toBe(201);
    expect(invite.json().link).toMatch(/\/einladung#t=[A-Za-z0-9_-]{43}$/);
    const token = invite.json().link.split('#t=')[1];
    expect(
      (
        await ops.inject({ method: 'POST', url: '/ops/v1/auth/invite/view', payload: { token } })
      ).json(),
    ).toEqual({
      email: 'neu@parkshield.de',
      name: 'Neu',
    });
    const options = (
      await ops.inject({ method: 'POST', url: '/ops/v1/auth/invite/options', payload: { token } })
    ).json();
    expect(options.authenticatorSelection).toMatchObject({
      userVerification: 'required',
      residentKey: 'required',
    });
    expect(options.rp).toMatchObject({ id: 'localhost', name: 'ParkShield Ops' });

    const customer = await signIn(h, 'kunde@example.de');
    void customer;
    const clash = await ops.inject({
      method: 'POST',
      url: '/ops/v1/staff',
      headers: admin.headers,
      payload: { email: 'kunde@example.de', name: 'X', roles: ['support'] },
    });
    expect(clash.json().error).toBe('email_is_customer');

    const list = (
      await ops.inject({ method: 'GET', url: '/ops/v1/staff', headers: admin.headers })
    ).json();
    const neu = list.staff.find((x: { email: string }) => x.email === 'neu@parkshield.de');
    expect(neu).toMatchObject({ roles: ['support'], hasPasskey: false });
    const put = await ops.inject({
      method: 'PUT',
      url: `/ops/v1/staff/${neu.id}/roles`,
      headers: admin.headers,
      payload: { roles: ['finance'] },
    });
    expect(put.statusCode).toBe(200);
    const actions = await h.db
      .selectFrom('audit_logs')
      .select('action')
      .where('entity_id', '=', neu.id)
      .execute();
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['staff.invite', 'staff.roles']),
    );
  });

  it('never removes the last person who can manage staff', async () => {
    const admin = await staffSession('admin@parkshield.de', ['superadmin']);
    const r = await ops.inject({
      method: 'PUT',
      url: `/ops/v1/staff/${admin.userId}/roles`,
      headers: admin.headers,
      payload: { roles: ['support'] },
    });
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('last_manager');
  });

  it('ends after 30 minutes without a request, slides on activity, and after 12 hours at most', async () => {
    const s = await staffSession('support@parkshield.de', ['support']);
    await sql`UPDATE sessions SET expires_at = now() + interval '1 minute' WHERE is_staff`.execute(
      h.db,
    );
    expect(
      (await ops.inject({ method: 'GET', url: '/ops/v1/me', headers: s.headers })).statusCode,
    ).toBe(200);
    const slid = await h.db
      .selectFrom('sessions')
      .select('expires_at')
      .where('is_staff', '=', true)
      .executeTakeFirstOrThrow();
    expect(slid.expires_at.getTime() - Date.now()).toBeGreaterThan(29 * 60_000);

    await sql`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE is_staff`.execute(
      h.db,
    );
    expect(
      (await ops.inject({ method: 'GET', url: '/ops/v1/me', headers: s.headers })).statusCode,
    ).toBe(401);

    const t = await staffSession('other@parkshield.de', ['support']);
    await sql`UPDATE sessions SET created_at = now() - interval '13 hours' WHERE is_staff AND revoked_at IS NULL`.execute(
      h.db,
    );
    expect(
      (await ops.inject({ method: 'GET', url: '/ops/v1/me', headers: t.headers })).statusCode,
    ).toBe(401);
  });

  it('logout ends the session', async () => {
    const s = await staffSession('support@parkshield.de', ['support']);
    expect(
      (await ops.inject({ method: 'POST', url: '/ops/v1/auth/logout', headers: s.headers }))
        .statusCode,
    ).toBe(200);
    expect(
      (await ops.inject({ method: 'GET', url: '/ops/v1/me', headers: s.headers })).statusCode,
    ).toBe(401);
  });
});

describe('dashboard overview', () => {
  it('shows counts only for the areas the staff member may open, and logs the view', async () => {
    const support = await staffSession('support-overview@parkshield.de', ['support']);
    const res = await ops.inject({
      method: 'GET',
      url: '/ops/v1/overview',
      headers: support.headers,
    });
    expect(res.statusCode).toBe(200);
    const o = res.json();
    expect(o.customers).toMatchObject({
      total: expect.any(Number),
      activeSubscriptions: expect.any(Number),
    });
    expect(o.alerts).toMatchObject({ today: expect.any(Number), last7Days: expect.any(Number) });
    // support has neither dsr.process, orders.manage, settings.edit nor pii.decrypt_approve
    expect(o).toMatchObject({
      dsr: null,
      orders: null,
      providers: null,
      breakGlass: null,
      stock: null,
    });

    const admin = await staffSession('admin-overview@parkshield.de', ['admin', 'abuse_moderator']);
    const all = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: admin.headers })
    ).json();
    for (const area of [
      'customers',
      'alerts',
      'dsr',
      'abuse',
      'review',
      'orders',
      'breakGlass',
      'stock',
    ]) {
      expect(all[area], area).not.toBeNull();
    }

    const logged = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM audit_logs
       WHERE actor_id = ${support.userId} AND action = 'ops.overview_view'`.execute(h.db);
    expect(logged.rows[0]!.n).toBe(1);
    expect((await ops.inject({ method: 'GET', url: '/ops/v1/overview' })).statusCode).toBe(401);
  });
});

describe('paid, account not secured (pay first, 2026-12-20)', () => {
  it('counts paid provisional accounts and lists them without personal data', async () => {
    const admin = await staffSession('admin-unsecured@parkshield.de', ['admin']);
    const before = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: admin.headers })
    ).json();
    const unpaid = await provisionalSession(h);
    const paid = await provisionalSession(h);
    const bought = new Date('2026-12-19T10:00:00Z');
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: paid.userId,
        plan: 'standard',
        status: 'active',
        provider: 'app_store',
        contract_no: 'PS-UNS-0001',
        original_purchase_at: bought,
      })
      .execute();
    expect(unpaid.userId).not.toBe(paid.userId);

    const after = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: admin.headers })
    ).json();
    // An account without an e-mail is not a customer in the counts; only the paid one shows up.
    expect(after.customers.paidUnsecured).toBe(before.customers.paidUnsecured + 1);
    expect(after.customers.total).toBe(before.customers.total);
    expect(after.customers.newLast7Days).toBe(before.customers.newLast7Days);

    const res = await ops.inject({
      method: 'GET',
      url: '/ops/v1/customers/unsecured',
      headers: admin.headers,
    });
    expect(res.statusCode).toBe(200);
    const { rows } = res.json() as { rows: Record<string, unknown>[] };
    const mine = rows.find((r) => r.contractNo === 'PS-UNS-0001')!;
    expect(mine).toEqual({
      contractNo: 'PS-UNS-0001',
      provider: 'app_store',
      status: 'active',
      purchasedAt: bought.toISOString(),
    });
    const personal = new Set(['email', 'userId', 'user_id', 'id', 'name']);
    for (const r of rows) for (const k of Object.keys(r)) expect(personal.has(k), k).toBe(false);
    expect(JSON.stringify(rows)).not.toContain(paid.userId);

    const logged = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM audit_logs
       WHERE actor_id = ${admin.userId} AND action = 'ops.unsecured_view'`.execute(h.db);
    expect(logged.rows[0]!.n).toBe(1);
  });

  it('a provisional account merged into an existing one (E3) is neither counted nor listed (final review F5)', async () => {
    const admin = await staffSession('admin-merged@parkshield.de', ['admin']);
    const before = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: admin.headers })
    ).json();
    await signIn(h, 'stamm-merged@example.de');
    const a = await h.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', 'stamm-merged@example.de')
      .executeTakeFirstOrThrow();
    const merged = await provisionalSession(h);
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: merged.userId,
        plan: 'standard',
        status: 'active',
        provider: 'app_store',
        contract_no: 'PS-MRG-0001',
      })
      .execute();
    await h.db
      .updateTable('users')
      .set({ merged_into: a.id })
      .where('id', '=', merged.userId)
      .execute();

    const after = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: admin.headers })
    ).json();
    // Secured (the person continues as the existing account): the 14-day comparison must not count it.
    expect(after.customers.paidUnsecured).toBe(before.customers.paidUnsecured);
    const { rows } = (
      await ops.inject({
        method: 'GET',
        url: '/ops/v1/customers/unsecured',
        headers: admin.headers,
      })
    ).json() as { rows: { contractNo: string }[] };
    expect(rows.some((r) => r.contractNo === 'PS-MRG-0001')).toBe(false);
  });

  it('needs customer.read_masked, and a customer session or no session is refused', async () => {
    // fulfillment has no customer.read_masked
    const fulfillment = await staffSession('fulfillment-unsecured@parkshield.de', ['fulfillment']);
    const denied = await ops.inject({
      method: 'GET',
      url: '/ops/v1/customers/unsecured',
      headers: fulfillment.headers,
    });
    expect(denied.statusCode).toBe(403);
    const o = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: fulfillment.headers })
    ).json();
    expect(o.customers).toBeNull();
    expect(
      (await ops.inject({ method: 'GET', url: '/ops/v1/customers/unsecured' })).statusCode,
    ).toBe(401);
    const logged = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM audit_logs
       WHERE actor_id = ${fulfillment.userId} AND action = 'ops.unsecured_view'`.execute(h.db);
    expect(logged.rows[0]!.n).toBe(0);
  });

  it('shows a provisional account without an e-mail in the customer views', async () => {
    const admin = await staffSession('admin-null-mail@parkshield.de', ['admin']);
    const p = await provisionalSession(h);
    const view = await ops.inject({
      method: 'GET',
      url: `/ops/v1/customers/${p.userId}`,
      headers: admin.headers,
    });
    expect(view.statusCode).toBe(200);
    expect(view.json().customer.email).toBeNull();
    const list = await ops.inject({
      method: 'GET',
      url: '/ops/v1/customers?page=1&filter=all',
      headers: admin.headers,
    });
    expect(list.statusCode).toBe(200);
    const row = (list.json().customers as { id: string; email: string | null }[]).find(
      (c) => c.id === p.userId,
    );
    expect(row?.email).toBeNull();
    const link = await ops.inject({
      method: 'POST',
      url: `/ops/v1/customers/${p.userId}/sign-in-link`,
      headers: admin.headers,
      payload: {},
    });
    expect(link.statusCode).toBe(409);
    expect(link.json()).toMatchObject({ error: 'no_email' });
  });
});

describe('sign-up steps on the dashboard (2026-12-18)', () => {
  it('sums the anonymous steps for 7 and 30 days, only for staff who may read customers', async () => {
    await sql`TRUNCATE funnel_counts`.execute(h.db);
    await sql`
      INSERT INTO funnel_counts (day, step, platform, app_version, count) VALUES
        ((now() AT TIME ZONE 'UTC')::date, 'paywall_view', 'ios', '1.5.0', 3),
        ((now() AT TIME ZONE 'UTC')::date - 2, 'paywall_view', 'ios', '1.4.0', 2),
        ((now() AT TIME ZONE 'UTC')::date - 20, 'paywall_view', 'android', '1.5.0', 4),
        ((now() AT TIME ZONE 'UTC')::date - 40, 'paywall_view', 'ios', '1.5.0', 99)`.execute(h.db);
    const support = await staffSession('support-funnel@parkshield.de', ['support']);
    const o = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: support.headers })
    ).json();
    expect(o.funnel[0]).toEqual({
      step: 'welcome_1',
      last7: { ios: 0, android: 0 },
      last30: { ios: 0, android: 0 },
    });
    expect(o.funnel.find((r: { step: string }) => r.step === 'paywall_view')).toEqual({
      step: 'paywall_view',
      last7: { ios: 5, android: 0 },
      last30: { ios: 5, android: 4 },
    });
    const fulfillment = await staffSession('fulfillment-funnel@parkshield.de', ['fulfillment']);
    const f = (
      await ops.inject({ method: 'GET', url: '/ops/v1/overview', headers: fulfillment.headers })
    ).json();
    expect(f.funnel).toBeNull();
  });
});

describe('customer accounts (list, create, edit, delete)', () => {
  it('lists every customer masked, and only customer.manage may change accounts', async () => {
    const support = await staffSession('support-customers@parkshield.de', ['support']);
    const admin = await staffSession('admin-customers@parkshield.de', ['admin']);
    const email = `created-${Date.now()}@example.com`;

    // support can read the list but not create
    const denied = await ops.inject({
      method: 'POST',
      url: '/ops/v1/customers',
      headers: support.headers,
      payload: { email, language: 'en' },
    });
    expect(denied.statusCode).toBe(403);

    const created = await ops.inject({
      method: 'POST',
      url: '/ops/v1/customers',
      headers: admin.headers,
      payload: { email, language: 'en' },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: string };
    const link = (await mailbox(h)).find((m) => m.tag === 'magic_link' && m.to === email);
    expect(link).toBeDefined();
    const again = await ops.inject({
      method: 'POST',
      url: '/ops/v1/customers',
      headers: admin.headers,
      payload: { email },
    });
    expect(again.statusCode).toBe(409);

    const list = await ops.inject({
      method: 'GET',
      url: '/ops/v1/customers?page=1&filter=active',
      headers: support.headers,
    });
    expect(list.statusCode).toBe(200);
    const page = list.json() as { customers: { id: string; email: string }[]; total: number };
    const row = page.customers.find((c) => c.id === id)!;
    expect(row).toBeDefined();
    expect(row.email).not.toBe(email); // masked (AD-05)
    expect(page.total).toBeGreaterThanOrEqual(1);

    // suspend: reason required, then the account is suspended and the change is audited
    const noReason = await ops.inject({
      method: 'PATCH',
      url: `/ops/v1/customers/${id}`,
      headers: admin.headers,
      payload: { status: 'suspended' },
    });
    expect(noReason.statusCode).toBe(400);
    const suspended = await ops.inject({
      method: 'PATCH',
      url: `/ops/v1/customers/${id}`,
      headers: admin.headers,
      payload: { status: 'suspended', freeReplacements: 2, reason: 'Missbrauch gemeldet' },
    });
    expect(suspended.json()).toEqual({ changed: true });
    const u = await h.db
      .selectFrom('users')
      .select(['status', 'free_replacements'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(u).toEqual({ status: 'suspended', free_replacements: 2 });
    const linkWhileSuspended = await ops.inject({
      method: 'POST',
      url: `/ops/v1/customers/${id}/sign-in-link`,
      headers: admin.headers,
      payload: {},
    });
    expect(linkWhileSuspended.statusCode).toBe(409);

    // delete: starts the normal GDPR erasure with the 24 h grace period
    const del = await ops.inject({
      method: 'POST',
      url: `/ops/v1/customers/${id}/delete`,
      headers: admin.headers,
      payload: { reason: 'Kunde hat am Telefon die Löschung verlangt, Identität geprüft' },
    });
    expect(del.statusCode).toBe(200);
    const after = await h.db
      .selectFrom('users')
      .select(['status', 'deletion_due_at'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(after.status).toBe('pending_deletion');
    expect(after.deletion_due_at).not.toBeNull();
    const dsr = await h.db
      .selectFrom('data_subject_requests')
      .select(['type', 'status', 'verification_method'])
      .where('user_id', '=', id)
      .executeTakeFirstOrThrow();
    expect(dsr).toEqual({ type: 'erasure', status: 'in_progress', verification_method: 'manual' });

    const actions = await sql<{ action: string }>`
      SELECT action FROM audit_logs WHERE actor_id = ${admin.userId} ORDER BY created_at`.execute(
      h.db,
    );
    expect(actions.rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(['customer.create', 'customer.update', 'customer.delete']),
    );
  });
});
