import { Stack, useIsFocused, useRouter } from 'expo-router';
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
import { clearSignInIntent, setOwnedElsewhere, setSignInIntent } from '@/lib/pay-first';
import { useOptionalProfile } from '@/lib/profile';
import { loginPurchases, restoreStorePurchases } from '@/lib/purchases';
import { PAY_FIRST_STEP, SIGNUP_STEPS } from '@/lib/signup-steps';
import { NO_WAY_BACK } from '@/theme/navigation';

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

const isStatus = (e: unknown, status: number) => e instanceof ApiError && e.status === status;

/**
 * The provisional session is revoked: the join (E3) happened, but its answer did not arrive. The person
 * signs in as that account with a code to the same address, and the purchase follows
 * (restoreAfterSignIn). Never the welcome slides: the gate sends a signed-out person with this intent to
 * `/anmelden` with the address, on every run. Set synchronously (the flags in memory at once, setFlag),
 * so the first gate run after the sign-out already sees it. `joined`: E3 is the known cause (counted);
 * a bare 401 on the code check is not counted.
 */
function signInAfterJoin(email: string, joined: boolean) {
  setSignInIntent(email);
  void setFlag('mustSecure', false);
  void setFlag('restoreAfterSignIn', true);
  if (joined) {
    track('secure_done');
    track('secure_existing');
  }
}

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
  /**
   * Only the copy in front acts (checks, the back button, navigation): a link or notification can push
   * a screen on top, and the gate goes back to this one (dismissTo); a copy beneath never runs on its own.
   */
  const focused = useIsFocused();
  /** `secure_view` once per screen, not again when it comes back to the front. */
  const viewed = useRef(false);
  const { account, provisional, secured, adoptSession } = useAuth();
  const profile = useOptionalProfile();
  const lock = useLock();
  const [onEmail, setOnEmail] = useState(true);
  /** The store says the purchase belongs to another (verified) account: nothing to secure here. */
  const [owned, setOwned] = useState(false);
  /** Moving on (secured, joined, or to the sign-in): nothing here starts or redirects any more. */
  const leaving = useRef(false);
  /** The code is being checked: no other request may run meanwhile (E3 revokes this session). */
  const verifying = useRef(false);
  /** The address of the code check on its way (the sign-in intent if this session is dropped meanwhile). */
  const verifyingFor = useRef<string | null>(null);
  /** This session was dropped (a 401) while the code was checked: no answer may make it a full one. */
  const dropped = useRef(false);
  /**
   * The address of a code check whose outcome is unknown (no answer, and the follow-up question failed
   * too): it may have joined an existing account (E3), so the next 401 here means exactly that.
   * Cleared by any answer that proves this session still lives.
   */
  const unknownFor = useRef<string | null>(null);
  /** The store check: the current series, its request on the way, done, and „belongs elsewhere“. */
  const series = useRef(0);
  const syncing = useRef<Promise<unknown> | null>(null);
  const settled = useRef(false);
  const elsewhere = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * The store kept answering `pending` (Ask to Buy, a deferred payment) through a whole series of checks.
   * With no contract on the server either, a neutral way back to the plan shows (controller ruling).
   */
  const [stillPending, setStillPending] = useState(false);
  const reloadProfile = profile?.reload;

  // Android's back button goes nowhere here (while this screen is the one in front).
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [focused]);

  // Anonymous step counts (§6.4): shown, code sent (not when an earlier answer turns out secured).
  useEffect(() => {
    if (focused && provisional === true && !viewed.current) {
      viewed.current = true;
      track('secure_view');
    }
  }, [focused, provisional]);
  useEffect(() => {
    if (!onEmail && !leaving.current) track('secure_code_sent');
  }, [onEmail]);

  // No provisional session any more. Signed out by a 401 on a request this screen did not make (the
  // gate's device registration, say): after an unanswered code check that is the join (E3), so the
  // sign-in with that address follows. The gate reads the intent in this same commit (its effect runs
  // after this child's); otherwise its own rules decide. A full session has nothing to secure: Start.
  useEffect(() => {
    if (!focused || provisional !== false || leaving.current) return;
    if (verifying.current) {
      // The same while the code is checked: the join (E3) may have revoked this session before its
      // answer arrived. The sign-in with this address until that answer says otherwise (a joined
      // session switches to it and clears the intent; anything else keeps it).
      if (account === false && verifyingFor.current) {
        dropped.current = true;
        setSignInIntent(verifyingFor.current);
      }
      return;
    }
    leaving.current = true;
    if (account === false) {
      if (unknownFor.current) signInAfterJoin(unknownFor.current, true);
      return;
    }
    void setFlag('mustSecure', false).then(() => router.replace('/'));
  }, [focused, provisional, account, router]);

  /**
   * `POST /v1/billing/store/sync` until the server has the purchase (or knows its real owner). Returns
   * how the series ended: `owned_elsewhere` (the purchase belongs to another account), `active`, or
   * `pending` when every try answered so; null when it stopped or an answer was missing.
   */
  const sync = useCallback(async (): Promise<SyncStatus | null> => {
    if (settled.current) return null;
    const me = ++series.current;
    const stopped = () => series.current !== me || verifying.current || leaving.current;
    let last: SyncStatus | null = null;
    for (let i = 0; i < SYNC_TRIES; i++) {
      if (i > 0)
        await new Promise<void>((r) => {
          timer.current = setTimeout(r, SYNC_EVERY_MS);
        });
      if (stopped()) return null;
      const req = api<{ status?: SyncStatus }>('/v1/billing/store/sync', { body: {} }).catch(
        () => null,
      );
      syncing.current = req;
      const r = await req;
      if (syncing.current === req) syncing.current = null;
      // Also when a code check started meanwhile (it waits for this answer and then stops): decision 7,
      // no contract on this account, so no lock; the purchase's owner signs in. The gate keeps the
      // person here meanwhile (no `required` any more), until „Anmelden“.
      if (r?.status === 'owned_elsewhere' && !leaving.current) {
        settled.current = true;
        elsewhere.current = true;
        setOwnedElsewhere('banner');
        await setFlag('mustSecure', false);
        return 'owned_elsewhere';
      }
      if (stopped()) return null;
      if (r?.status === 'active') {
        settled.current = true;
        return 'active';
      }
      last = r?.status === 'pending' ? 'pending' : null;
    }
    return last;
  }, []);
  /** Not while a code check's outcome is unknown: this session may be revoked (see unknownFor). */
  const check = useCallback(() => {
    if (unknownFor.current) return;
    void sync().then(async (end) => {
      if (end === 'owned_elsewhere') setOwned(true);
      else if (end === 'active') setStillPending(false);
      else if (end === 'pending' && !leaving.current) {
        // Whether the server has a contract on this account: its fresh word decides the way back.
        await reloadProfile?.();
        if (!leaving.current) setStillPending(true);
      }
    });
  }, [sync, reloadProfile]);

  // Only in front: leaving it (a screen pushed on top) ends the series in the cleanup below.
  useEffect(() => {
    if (provisional !== true || !focused) return;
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
  }, [provisional, focused, check]);

  /**
   * The code worked: on to the Face ID offer, or with the lock on to the notification set-up. `outcome`
   * is null when an earlier answer was lost and this session turned out full (E1 or E2, not known which).
   */
  const finish = async (r: VerifyAnswer | null, email: string) => {
    leaving.current = true;
    if (dropped.current && !(r?.outcome === 'joined_existing' && r.token)) {
      // This session was dropped while the code was checked: it never turns full on a stray answer.
      toSignIn(email, false);
      return;
    }
    if (r?.outcome === 'joined_existing') {
      if (!r.token) {
        // The provisional session is revoked: the probe's 401 signs it out, then the sign-in follows.
        toSignIn(email, true);
        await api('/v1/me').catch(() => undefined);
        return;
      }
      await adoptSession(r.token);
      // Signed in as the joined account: a sign-in intent set while the answer was on its way is void.
      clearSignInIntent();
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
    if (r && r.outcome !== 'attached') track('secure_existing');
    router.replace(
      lock.enabled
        ? '/benachrichtigung-einrichten'
        : { pathname: '/app-sperre', params: { next: 'alerts' } },
    );
  };

  /** This session is revoked: to the sign-in with this address (signInAfterJoin). */
  const toSignIn = (email: string, joined: boolean) => {
    leaving.current = true;
    signInAfterJoin(email, joined);
  };

  /** After a failed check of the code: true when the screen moved on (the code may have worked). */
  const recovered = async (e: unknown, email: string): Promise<boolean> => {
    // This session was revoked: the join (E3) happened, for the address whose outcome was unknown if any.
    // A bare 401 without such a check is not counted as secured (it could be an ended session too).
    if (isStatus(e, 401)) {
      toSignIn(unknownFor.current ?? email, unknownFor.current !== null);
      return true;
    }
    if (e instanceof ApiError && e.status < 500) {
      unknownFor.current = null; // the session answered: it lives
      // An earlier answer was lost: this same session is a full one already (E1/E2).
      if (e.status === 409) {
        await finish(null, email);
        return true;
      }
      return false;
    }
    // A server error or a lost answer: this session's own account says what happened.
    try {
      const me = await api<{ provisional?: boolean }>('/v1/me');
      unknownFor.current = null;
      if (me.provisional !== false) return false;
      await finish(null, email);
      return true;
    } catch (p) {
      if (isStatus(p, 401)) {
        toSignIn(email, true);
        return true;
      }
      unknownFor.current = email;
      return false;
    }
  };

  const actions: EmailCodeActions = {
    request: async (email) => {
      try {
        await api('/v1/account/secure/request', { body: { email: email.trim() } });
        if (unknownFor.current) {
          // The session lives: the unanswered check joined nothing. The store check may run again.
          unknownFor.current = null;
          check();
        }
      } catch (e) {
        if (isStatus(e, 401) && unknownFor.current) {
          toSignIn(unknownFor.current, true);
          return;
        }
        if (isStatus(e, 409)) {
          await finish(null, email);
          return;
        }
        throw e;
      }
    },
    verify: async (email, code) => {
      // Nothing else in flight: the store check stops, one already on its way is awaited.
      verifying.current = true;
      verifyingFor.current = email;
      series.current++;
      if (timer.current) clearTimeout(timer.current);
      await syncing.current;
      if (elsewhere.current) {
        // That answer said the purchase is another account's: nothing to secure (the screen says so).
        verifying.current = false;
        return;
      }
      let r: VerifyAnswer;
      try {
        r = await api<VerifyAnswer>('/v1/account/secure/verify', {
          body: { code, platform: PLATFORM },
        });
      } catch (e) {
        if (await recovered(e, email)) return;
        verifying.current = false;
        verifyingFor.current = null;
        check();
        throw e;
      }
      await finish(r, email);
    },
  };

  /** „Anmelden“ (owned_elsewhere): the gate keeps the person on the sign-in from now on. */
  const toAccount = async () => {
    leaving.current = true;
    setOwnedElsewhere('signIn');
    await setFlag('restoreAfterSignIn', true);
    router.replace('/anmelden');
  };

  /** „Zurück zum Tarif“: nothing to secure yet; the purchase can come back later (the server's word). */
  const backToPlan = async () => {
    leaving.current = true;
    series.current++;
    if (timer.current) clearTimeout(timer.current);
    await setFlag('mustSecure', false);
    router.replace('/tarif');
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
          {stillPending && profile?.secure !== undefined && profile.secure !== 'required' && (
            <Button
              label={t('securePendingBack')}
              variant="ghost"
              onPress={() => void backToPlan()}
              testID="secure-back-to-plan"
            />
          )}
        </>
      )}
    </Screen>
  );
}
