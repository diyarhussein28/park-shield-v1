import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform } from 'react-native';
import { EmailCode, type EmailCodeActions } from '@/components/email-code';
import { StepProgress } from '@/components/list';
import { storeName } from '@/components/subscription';
import { Banner, Button, Card, P, Screen, Title } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { useLock } from '@/lib/lock';
import { setFlag } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { loginPurchases, restoreStorePurchases } from '@/lib/purchases';
import { PAY_FIRST_STEP, SIGNUP_STEPS } from '@/lib/signup-steps';

const PLATFORM = Platform.OS === 'ios' ? 'ios' : 'android';
/** The store check after the purchase: at once, then every 2 s, at most 6 times, until `active`. */
const SYNC_TRIES = 6;
const SYNC_EVERY_MS = 2000;

type SyncStatus = 'active' | 'pending' | 'owned_elsewhere';
type Outcome = 'attached' | 'replaced_empty' | 'joined_existing';
interface VerifyAnswer {
  outcome: Outcome;
  /** E3 only: the session of the existing account (the provisional one is revoked). */
  token?: string;
}

/** No way back while the purchase waits for an e-mail (also set on the root stack's screen). */
const NO_WAY_BACK = {
  title: '',
  headerBackVisible: false,
  headerLeft: () => null,
  gestureEnabled: false,
};

/**
 * „Konto sichern“ (pay first, spec 2026-12-20 §6.1, §8): the store purchase is done, now the e-mail with
 * its 6-digit code. No way out while the contract has no verified address: no back arrow, ✕, „Später“,
 * demo or sign-out, no back gesture, and the Android back button is swallowed. The code decides:
 * E1/E2 (`attached`, `replaced_empty`) make this same session a full one; E3 (`joined_existing`)
 * switches to the existing account's session, and its purchase follows by restore + store sync. Then
 * the Face ID offer (or, with the lock on, straight to the notification set-up, step 3).
 */
export default function SecureAccount() {
  const router = useRouter();
  const { provisional, secured, adoptSession } = useAuth();
  const profile = useOptionalProfile();
  const lock = useLock();
  const [onEmail, setOnEmail] = useState(true);
  /** The store says the purchase belongs to another (verified) account: nothing to secure here. */
  const [owned, setOwned] = useState(false);
  /** Moving on (secured, joined, or to the sign-in): nothing here starts or redirects any more. */
  const leaving = useRef(false);
  /** The code is being checked: no other request may run meanwhile (E3 revokes this session). */
  const verifying = useRef(false);
  /** The store check: the current series, its request on the way, and done (active / owned). */
  const series = useRef(0);
  const syncing = useRef<Promise<unknown> | null>(null);
  const settled = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Android's back button goes nowhere here.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Anonymous step counts (§6.4): shown, code sent.
  useEffect(() => track('secure_view'), []);
  useEffect(() => {
    if (!onEmail) track('secure_code_sent');
  }, [onEmail]);

  // A full session has nothing to secure (an older flag, a link): Start.
  useEffect(() => {
    if (provisional !== false || leaving.current || verifying.current) return;
    leaving.current = true;
    void setFlag('mustSecure', false).then(() => router.replace('/'));
  }, [provisional, router]);

  /**
   * `POST /v1/billing/store/sync` until the server has the purchase (or knows its real owner); true when
   * the purchase belongs to another account (`owned_elsewhere`).
   */
  const sync = useCallback(async (): Promise<boolean> => {
    if (settled.current) return false;
    const me = ++series.current;
    const stopped = () => series.current !== me || verifying.current || leaving.current;
    for (let i = 0; i < SYNC_TRIES; i++) {
      if (i > 0)
        await new Promise<void>((r) => {
          timer.current = setTimeout(r, SYNC_EVERY_MS);
        });
      if (stopped()) return false;
      const req = api<{ status?: SyncStatus }>('/v1/billing/store/sync', { body: {} }).catch(
        () => null,
      );
      syncing.current = req;
      const r = await req;
      if (syncing.current === req) syncing.current = null;
      if (stopped()) return false;
      if (r?.status === 'owned_elsewhere') {
        // Decision 7: no contract on this account, so no lock; the purchase's owner signs in.
        settled.current = true;
        await setFlag('mustSecure', false);
        return true;
      }
      if (r?.status === 'active') {
        settled.current = true;
        return false;
      }
    }
    return false;
  }, []);
  const check = useCallback(() => {
    void sync().then((elsewhere) => {
      if (elsewhere) setOwned(true);
    });
  }, [sync]);

  useEffect(() => {
    if (provisional !== true) return;
    check();
    // Back from the store sheet or the mail app: check again.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    const checks = series;
    return () => {
      sub.remove();
      checks.current++;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [provisional, check]);

  /** The code worked: on to the Face ID offer, or with the lock on to the notification set-up. */
  const finish = async (r: VerifyAnswer, email: string) => {
    leaving.current = true;
    if (r.outcome === 'joined_existing') {
      if (!r.token) return toSignIn(email);
      await adoptSession(r.token);
      // The purchase still sits on the provisional account (merged into this one): the store re-sends
      // it under this account's id and the server re-owns it (§8). Once, errors ignored: until it is
      // done the profile says `move_purchase` and the start retries it.
      const id = await api<{ id?: string }>('/v1/me')
        .then((me) => me.id)
        .catch(() => undefined);
      if (id) {
        await loginPurchases(id).catch(() => undefined);
        await restoreStorePurchases(id).catch(() => undefined);
      }
      await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
    } else await secured();
    await setFlag('mustSecure', false);
    // The gate reads `secure` from the profile: fresh before the next screen.
    await profile?.reload();
    track('secure_done');
    if (r.outcome !== 'attached') track('secure_existing');
    router.replace(
      lock.enabled
        ? '/benachrichtigung-einrichten'
        : { pathname: '/app-sperre', params: { next: 'alerts' } },
    );
  };

  /**
   * The join with an existing account happened but its answer did not arrive (this session is revoked):
   * the person signs in as that account with the code to the same address, and the purchase follows
   * (restoreAfterSignIn). Never the welcome slides.
   */
  const toSignIn = async (email: string) => {
    leaving.current = true;
    router.replace({ pathname: '/anmelden', params: { email: email.trim() } });
    await setFlag('mustSecure', false);
    await setFlag('restoreAfterSignIn', true);
  };

  /** After a failed check of the code: true when the screen moved on (the code may have worked). */
  const recovered = async (e: unknown, email: string): Promise<boolean> => {
    if (e instanceof ApiError) {
      // An earlier answer was lost: this same session is a full one already (E1/E2).
      if (e.status === 409) {
        await finish({ outcome: 'attached' }, email);
        return true;
      }
      // This session was revoked: the join (E3) happened.
      if (e.status === 401) {
        await toSignIn(email);
        return true;
      }
      if (e.status < 500) return false;
    }
    // A server error or a lost answer: this session's own account says what happened.
    try {
      const me = await api<{ provisional?: boolean }>('/v1/me');
      if (me.provisional !== false) return false;
      await finish({ outcome: 'attached' }, email);
      return true;
    } catch (p) {
      if (p instanceof ApiError && p.status === 401) {
        await toSignIn(email);
        return true;
      }
      return false;
    }
  };

  const actions: EmailCodeActions = {
    request: async (email) => {
      try {
        await api('/v1/account/secure/request', { body: { email: email.trim() } });
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          await finish({ outcome: 'attached' }, email);
          return;
        }
        throw e;
      }
    },
    verify: async (email, code) => {
      // Nothing else in flight: the store check stops, one already on its way is awaited.
      verifying.current = true;
      series.current++;
      if (timer.current) clearTimeout(timer.current);
      await syncing.current;
      let r: VerifyAnswer;
      try {
        r = await api<VerifyAnswer>('/v1/account/secure/verify', {
          body: { code, platform: PLATFORM },
        });
      } catch (e) {
        if (await recovered(e, email)) return;
        verifying.current = false;
        check();
        throw e;
      }
      await finish(r, email);
    },
  };

  const toAccount = async () => {
    leaving.current = true;
    await setFlag('restoreAfterSignIn', true);
    router.replace('/anmelden');
  };

  return (
    <Screen>
      <Stack.Screen options={NO_WAY_BACK} />
      {owned ? (
        <>
          <Banner tone="warn" testID="secure-owned-elsewhere">
            {t('storeErrOtherAccount', {
              store: storeName(Platform.OS === 'ios' ? 'app_store' : 'play_store'),
            })}
          </Banner>
          <Button
            label={t('obHaveAccount')}
            onPress={() => void toAccount()}
            testID="secure-signin"
          />
        </>
      ) : (
        <>
          <StepProgress
            step={PAY_FIRST_STEP.secure}
            total={SIGNUP_STEPS}
            label={t('signUpStep', { step: PAY_FIRST_STEP.secure, total: SIGNUP_STEPS })}
          />
          {onEmail && (
            <>
              <Title highlight={t('secureTitleHighlight')}>{t('secureTitle')}</Title>
              <P muted>{t('secureIntro')}</P>
            </>
          )}
          <Card>
            <EmailCode
              actions={actions}
              submitLabel={t('secureSubmit')}
              hint={null}
              onEmailStep={setOnEmail}
            />
          </Card>
        </>
      )}
    </Screen>
  );
}
