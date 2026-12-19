import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { EmailCode } from '@/components/email-code';
import { StepProgress } from '@/components/list';
import { Button, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';

/**
 * Total sign-up steps since 2026-12-18 (owner decision: e-mail only): the e-mail with its code, then
 * the plan. The Face ID offer in between is no counted step.
 */
export const SIGNUP_STEPS = 2;

/**
 * Sign-up, step 1 (§6, owner decision: before payment): the e-mail, verified with the 6-digit code.
 * The account exists once the code is right; the root layout then continues with the Face ID offer
 * and the plan (/tarif, step 2). Name, address and mobile number are never asked here (2026-12-18).
 */
export default function SignUp() {
  const router = useRouter();
  const demoOn = useDemoEnabled();
  const [onEmail, setOnEmail] = useState(true);
  const { signedIn } = useAuth();
  // Anonymous step counts (2026-12-18): opened, code requested, account confirmed.
  useEffect(() => track('register_open'), []);
  useEffect(() => {
    if (!onEmail) track('register_code_sent');
  }, [onEmail]);
  useEffect(() => {
    if (signedIn) track('register_done');
  }, [signedIn]);
  return (
    <Screen>
      <StepProgress
        step={1}
        total={SIGNUP_STEPS}
        label={t('signUpStep', { step: 1, total: SIGNUP_STEPS })}
        next={t('signUpNext4')}
      />
      <EmailCode
        emailTitle={t('signUpEmailTitle')}
        emailIntro={t('signUpEmailIntro')}
        emailHighlight={t('signUpEmailTitleHl')}
        onEmailStep={setOnEmail}
      />
      {onEmail && (
        <Button
          label={t('obHaveAccount')}
          variant="ghost"
          onPress={() => router.replace('/anmelden')}
          testID="to-signin"
        />
      )}
      {/* „Demo ansehen“ on every sign-in and sign-up screen (owner request 2026-12-19). */}
      {onEmail && demoOn && (
        <Button
          label={t('demoOpen')}
          variant="ghost"
          onPress={() => {
            startDemo();
            router.replace('/');
          }}
          testID="auth-demo"
        />
      )}
    </Screen>
  );
}
