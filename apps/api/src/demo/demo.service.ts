import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import {
  DEMO_CODE,
  DEMO_NICKNAME,
  DEMO_TTL_SECONDS,
  DEMO_VEHICLE_ID,
  demoScanUrl,
} from '@parkshield/shared';
import type { Env } from '../config/env';
import type { Db } from '../core/core.module';
import { sha256, type FieldCrypto } from '../core/crypto';
import { RateLimitService } from '../core/rate-limit.service';
import { SettingsService } from '../core/settings.service';
import { CRYPTO, DB, ENV, LOGGER, VALKEY } from '../core/tokens';
import type { AlertSeverity, OwnerReply } from '../db/types.generated';
import { layoutDecal } from '../decal/layout';
import { renderSvg } from '../decal/svg';
import { alertSoundFor } from '../notifications/app-version';
import { appPushText } from '../notifications/push-texts';
import { APP_PUSH, type AppPushSender } from '../providers/ports';

/**
 * The read-only demo (design 2026-12-18): a visitor without an account sends a real alert from the
 * real scanner page (`/s/DEMO`) to his own phone. Everything lives in Valkey for at most one hour: the
 * session (only its hash is a key; the FCM token is stored encrypted) and the demo alerts. Nothing is
 * written to the alert tables, the outbox or the audit log; nothing personal is logged.
 */
interface DemoSession {
  /** FCM token, AES-GCM with the data key, base64. */
  t: string;
  platform: 'ios' | 'android';
  appVersion: string;
  lang: 'de' | 'en';
}

interface DemoAlert {
  /** sha256 of the session id that sent it. */
  s: string;
  type: { code: string; de: string; en: string };
  severity: AlertSeverity;
  /** sha256 of the scanner's status token. */
  st: string;
  createdAt: string;
  seenAt: string | null;
  reply: OwnerReply | null;
  acknowledgedAt: string | null;
}

const hex = (v: string) => sha256(v).toString('hex');
const sessionKey = (hash: string) => `demo:s:${hash}`;
const alertKey = (id: string) => `demo:a:${id}`;
const listKey = (hash: string) => `demo:l:${hash}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DemoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(CRYPTO) private readonly crypto: FieldCrypto,
    @Inject(ENV) private readonly env: Env,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(APP_PUSH) private readonly appPush: AppPushSender,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async enabled(): Promise<boolean> {
    return Boolean(await this.settings.get('demo.enabled', true));
  }

  async startSession(input: {
    pushToken: string;
    platform: 'ios' | 'android';
    appVersion: string;
    lang: 'de' | 'en';
  }) {
    if (!(await this.enabled())) throw new ConflictException({ error: 'demo_off' });
    const sessionId = randomBytes(32).toString('base64url');
    const value: DemoSession = {
      t: this.crypto.encrypt(input.pushToken).toString('base64'),
      platform: input.platform,
      appVersion: input.appVersion,
      lang: input.lang,
    };
    await this.valkey.set(
      sessionKey(hex(sessionId)),
      JSON.stringify(value),
      'EX',
      DEMO_TTL_SECONDS,
    );
    return {
      sessionId,
      scanUrl: demoScanUrl(this.env.SCANNER_BASE_URL, sessionId),
      expiresAt: new Date(Date.now() + DEMO_TTL_SECONDS * 1000),
    };
  }

  private async session(sessionId: string | undefined) {
    if (!sessionId || sessionId.length > 100) return null;
    const hash = hex(sessionId);
    const raw = await this.valkey.get(sessionKey(hash));
    return raw ? { hash, data: JSON.parse(raw) as DemoSession } : null;
  }

  private async alertTypes() {
    return this.db
      .selectFrom('alert_types')
      .select(['code', 'severity', 'label_de', 'label_en'])
      .where('is_active', '=', true)
      .where('code', '<>', 'waiting')
      .orderBy('sort_order')
      .execute();
  }

  /** The scanner page data of the demo car: the normal problem buttons, nothing else switched on. */
  async pageData() {
    const types = await this.alertTypes();
    return {
      demo: true,
      demoOff: !(await this.enabled()),
      photos: false,
      offerVerification: false,
      nickname: DEMO_NICKNAME.de,
      color: null,
      testMode: false,
      backAt: null,
      vehicleStatus: null,
      alertTypes: types.map((t) => ({
        code: t.code,
        severity: t.severity,
        de: t.label_de,
        en: t.label_en,
      })),
    };
  }

  /** „Senden“ on `/s/DEMO`: a demo alert and one real push to the session's phone. */
  async createAlert(type: string, sessionId: string | undefined) {
    const s = await this.session(sessionId);
    if (!s || !(await this.enabled())) throw new ConflictException({ error: 'demo_no_session' });
    await this.limits.enforce('demo.alert_session', s.hash);
    const t = (await this.alertTypes()).find((x) => x.code === type);
    if (!t) throw new ConflictException({ error: 'demo_no_session' });
    const id = randomUUID();
    const statusToken = randomBytes(24).toString('base64url');
    const alert: DemoAlert = {
      s: s.hash,
      type: { code: t.code, de: t.label_de, en: t.label_en },
      severity: t.severity,
      st: hex(statusToken),
      createdAt: new Date().toISOString(),
      seenAt: null,
      reply: null,
      acknowledgedAt: null,
    };
    const ttl = Math.max(60, await this.valkey.ttl(sessionKey(s.hash)));
    await this.valkey
      .multi()
      .set(alertKey(id), JSON.stringify(alert), 'EX', ttl)
      .lpush(listKey(s.hash), id)
      .expire(listKey(s.hash), ttl)
      .exec();
    // The same generic text as a real alert (FCM is Google): no type, no car, no name.
    const push = () =>
      this.appPush
        .send({
          token: this.crypto.decrypt(Buffer.from(s.data.t, 'base64')),
          ...appPushText(s.data.lang, 'alert'),
          data: { kind: 'demo', demoAlertId: id },
          sound: alertSoundFor(s.data.appVersion, t.code),
          urgent: true,
          ttlSeconds: ttl,
          collapseKey: `demo-${id}`,
        })
        .catch((e: unknown) => ({
          ok: false as const,
          invalidToken: false,
          error: e instanceof Error ? e.name : 'unknown',
        }));
    // A real alert goes through the outbox and is retried; the demo answers the scanner page at once,
    // so a network failure (2026-12-20: one connect timeout to Google) is tried once more here. The
    // collapse key keeps a late double delivery to one notification.
    let sent = await push();
    if (!sent.ok && !sent.invalidToken) sent = await push();
    if (!sent.ok) {
      // The FCM error code only: never the token, the type or anything of the visitor.
      this.logger.warn(
        { error: sent.error ?? 'unknown', invalidToken: Boolean(sent.invalidToken) },
        'demo push failed',
      );
      // Never „delivered“ on the scanner page when the phone cannot be reached (token gone, offline).
      await this.valkey.multi().del(alertKey(id)).lrem(listKey(s.hash), 0, id).exec();
      throw new ConflictException({ error: 'demo_push_failed' });
    }
    return { result: 'sent' as const, alertId: id, statusToken };
  }

  private async read(id: string): Promise<DemoAlert | null> {
    if (!UUID.test(id)) return null;
    const raw = await this.valkey.get(alertKey(id));
    return raw ? (JSON.parse(raw) as DemoAlert) : null;
  }

  private async write(id: string, a: DemoAlert) {
    await this.valkey.set(alertKey(id), JSON.stringify(a), 'KEEPTTL');
  }

  /** The scanner's live status of a demo alert, in the shape of a real one; null when it is not one. */
  async status(id: string, statusToken: string) {
    const a = await this.read(id);
    if (!a || a.st !== hex(statusToken)) return null;
    const created = new Date(a.createdAt);
    return {
      status: a.reply ? 'acknowledged' : 'delivered',
      type: a.type.code,
      isTest: false,
      createdAt: created,
      deliveredAt: created,
      acknowledgedAt: a.acknowledgedAt,
      ownerReply: a.reply,
      seenAt: a.seenAt,
      acknowledgedBy: a.reply === 'coming' ? ('owner' as const) : null,
      escalatedAt: null,
      expiresAt: new Date(created.getTime() + DEMO_TTL_SECONDS * 1000),
      country: null,
      waitingAvailableAt: null,
      waitingSentAt: null,
    };
  }

  private async owned(sessionId: string | undefined, id: string) {
    const s = await this.session(sessionId);
    const a = s ? await this.read(id) : null;
    if (!s || !a || a.s !== s.hash) throw new NotFoundException({ error: 'not_found' });
    return a;
  }

  private nickname(s: DemoSession | undefined) {
    return DEMO_NICKNAME[s?.lang ?? 'de'];
  }

  private item(id: string, a: DemoAlert, nickname: string) {
    return {
      id,
      type: a.type,
      severity: a.severity,
      status: a.reply ? 'acknowledged' : 'delivered',
      isTest: false,
      createdAt: a.createdAt,
      seenAt: a.seenAt,
      acknowledged: a.reply === 'coming',
      acknowledgedBy: a.reply === 'coming' ? 'owner' : null,
      resolved: false,
      escalationStage: 'none' as const,
      vehicle: { id: DEMO_VEHICLE_ID, nickname },
      photoCount: 0,
      chatStatus: null,
      senderBlocked: false,
      blockedUntil: null,
    };
  }

  /** „Warnungen“ in the demo: empty as right after subscribing, then the visitor's own demo alerts. */
  async list(sessionId: string | undefined) {
    const s = await this.session(sessionId);
    if (!s) throw new NotFoundException({ error: 'not_found' });
    const ids = await this.valkey.lrange(listKey(s.hash), 0, 49);
    const rows = (
      await Promise.all(ids.map(async (id) => [id, await this.read(id)] as const))
    ).filter((r): r is readonly [string, DemoAlert] => r[1] !== null);
    return {
      alerts: rows.map(([id, a]) => this.item(id, a, this.nickname(s.data))),
      next: null,
      pushReady: true,
      unseenCount: rows.filter(([, a]) => !a.seenAt && !a.reply).length,
    };
  }

  async detail(sessionId: string | undefined, id: string) {
    const a = await this.owned(sessionId, id);
    const s = await this.session(sessionId);
    const created = new Date(a.createdAt);
    return {
      id,
      type: a.type,
      severity: a.severity,
      status: a.reply ? 'acknowledged' : 'delivered',
      isTest: false,
      createdAt: a.createdAt,
      expiresAt: new Date(created.getTime() + DEMO_TTL_SECONDS * 1000),
      seenAt: a.seenAt,
      reply: a.reply,
      acknowledgedAt: a.acknowledgedAt,
      acknowledgedBy: a.reply === 'coming' ? { kind: 'owner' as const, name: null } : null,
      escalation: {
        stage: 'none' as const,
        reminderAt: null,
        remindedAt: null,
        smsDueAt: null,
        smsSentAt: null,
        stoppedAt: null,
        stopReason: null,
      },
      vehicle: { id: DEMO_VEHICLE_ID, nickname: this.nickname(s?.data) },
      contentHidden: false,
      revealed: true,
      message: null,
      photos: [],
      photoCount: 0,
      photosGone: false,
      reported: false,
      senderBlocked: false,
      blockedUntil: null,
      chat: null,
    };
  }

  async seen(sessionId: string | undefined, id: string) {
    const a = await this.owned(sessionId, id);
    if (!a.seenAt) {
      a.seenAt = new Date().toISOString();
      await this.write(id, a);
    }
    const { unseenCount } = await this.list(sessionId);
    return { seenAt: a.seenAt, unseenCount };
  }

  /** „Ich komme“ and the other replies: the scanner page shows it on its next status poll. */
  async ack(sessionId: string | undefined, id: string, reply: OwnerReply) {
    const a = await this.owned(sessionId, id);
    if (a.reply) throw new ConflictException({ error: 'already_answered', reply: null });
    a.reply = reply;
    a.acknowledgedAt = new Date().toISOString();
    a.seenAt ??= a.acknowledgedAt;
    await this.write(id, a);
    return { reply, escalating: false };
  }

  /** The real decal design with the demo code: what every visitor sees as „his“ sticker. */
  decalSvg(): string {
    const spec = layoutDecal({
      code: DEMO_CODE,
      scannerBaseUrl: this.env.SCANNER_BASE_URL,
      product: 'uv_vinyl_sticker',
      label: DEMO_NICKNAME.de,
    });
    return renderSvg(spec, 'ParkShield-Aufkleber');
  }
}
