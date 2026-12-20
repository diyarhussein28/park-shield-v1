import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmailCode } from '@/components/email-code';
import { LogoMark } from '@/components/icons';
import { Button, Screen } from '@/components/ui';
import { HAS_ANALYTICS } from '@/lib/ad-measurement';
import { ApiError } from '@/lib/api';
import { tokenFromLink, useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';
import { clearSignInIntent, peekSignInIntent } from '@/lib/pay-first';
import { setFlag } from '@/lib/prefs';

/**
 * Sign-in for existing accounts (AUTH.md): e-mail → „Code eingeben“. The e-mail carries a 6-digit code
 * and a link to the website's bridge page, whose „In der App öffnen“ lands on auth/callback. Links of
 * older e-mails (/app/anmelden#t=…) are still redeemed here. The title is in the screen only, not
 * repeated in the header (P5).
 */
export default function SignIn() {
  const { consume } = useAuth();
  const router = useRouter();
  const demoOn = useDemoEnabled();
  // `email` / the sign-in intent: „Konto sichern“ joined an existing account but its answer was lost (pay
  // first): the person signs in with that address, and the purchase follows (restoreAfterSignIn).
  const params = useLocalSearchParams<{ t?: string; email?: string }>();
  const [startEmail] = useState(() => params.email ?? peekSignInIntent() ?? undefined);
  /**
   * Leaving the sign-in on purpose (sign-up, demo): the gate no longer brings the person back here, and
   * the restore meant for the purchase's owner (`owned_elsewhere`) does not run for a new account (a
   * verified→verified take-over would end the owner's contract; final review F4).
   */
  const leave = (go: () => void) => {
    clearSignInIntent();
    void setFlag('restoreAfterSignIn', false);
    go();
  };
  const url = Linking.useURL();
  const [error, setError] = useState<string | null>(null);
  const [onEmail, setOnEmail] = useState(true);
  const used = useRef<string | null>(null);

  // A legacy link that opened the app (initial URL or while running).
  useEffect(() => {
    const token = params.t ?? tokenFromLink(url);
    if (!token || used.current === token) return;
    used.current = token;
    consume(token).catch((e: unknown) =>
      setError(e instanceof ApiError && e.status === 401 ? t('linkInvalid') : t('error')),
    );
  }, [params.t, url, consume]);

  return (
    <Screen>
      <View style={s.brand}>
        <LogoMark size={72} />
      </View>
      <EmailCode
        emailTitle={t('signInHeadline')}
        emailIntro={t('signInIntro')}
        emailHighlight={t('signInHeadlineHl')}
        error={error}
        onEmailStep={setOnEmail}
        initialEmail={startEmail}
      />
      {onEmail && (
        <Button
          label={t('newAccount')}
          variant="ghost"
          onPress={() => leave(() => router.replace('/registrieren'))}
          testID="to-signup"
        />
      )}
      {/* „Demo ansehen“ on every sign-in and sign-up screen (owner request 2026-12-19). */}
      {onEmail && demoOn && (
        <Button
          label={t('demoOpen')}
          variant="ghost"
          onPress={() =>
            leave(() => {
              startDemo();
              router.replace('/');
            })
          }
          testID="auth-demo"
        />
      )}
      {HAS_ANALYTICS && (
        <Button
          label={t('measureLink')}
          variant="ghost"
          onPress={() => router.push({ pathname: '/messung', params: { from: 'link' } })}
          testID="measure-link"
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  brand: { alignItems: 'center', paddingTop: 24, paddingBottom: 4 },
});
