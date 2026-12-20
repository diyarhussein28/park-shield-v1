import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { GlassList, ListRow } from '@/components/form';
import {
  AddressFields,
  EMPTY_PROFILE,
  NameFields,
  serverErrors,
  validateProfile,
  type ProfileErrors,
} from '@/components/profile-form';
import { Banner, Button, P, Screen } from '@/components/ui';
import { t } from '@/lib/i18n';
import { errorText } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { useProfile, type ProfileData } from '@/lib/profile';

/**
 * „Ihre Angaben“ (redesign 2027, frame 6.4; Konto → Ihre Daten): name and postal address, optional
 * since 2026-12-18 (owner decision: the sign-up asks for the e-mail only; nothing waits for them). They
 * prefill the sticker order and Stripe. Below the form „Anmeldung & Kontakt“: the e-mail address and the
 * mobile number, each changed on its own screen with a code (moved here from Konto). Older links with
 * `?flow=signup|complete` open the same form.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const { data, save } = useProfile();
  const [value, setValue] = useState<ProfileData>(EMPTY_PROFILE);
  const [errors, setErrors] = useState<ProfileErrors>({});
  // A corrected field loses its error at once (not only on the next „Speichern“).
  const change = (next: ProfileData) => {
    setErrors((e) => {
      const kept = { ...e };
      for (const k of Object.keys(e) as (keyof ProfileData)[])
        if (next[k] !== value[k]) delete kept[k];
      return kept;
    });
    setValue(next);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.profile) {
      const { firstName, lastName, street, postalCode, city, country } = data.profile;
      setValue({ firstName, lastName, street, postalCode, city, country });
    }
  }, [data?.profile]);

  const submit = async () => {
    const e = validateProfile(value, 'all');
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await save({
        ...value,
        firstName: value.firstName.trim(),
        lastName: value.lastName.trim(),
        street: value.street.trim(),
        postalCode: value.postalCode.trim(),
        city: value.city.trim(),
      });
      router.back();
    } catch (err) {
      const fields = serverErrors(err);
      if (fields) setErrors(fields);
      else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: pt('profile.title') }} />
      <P muted>{t('profileOptionalIntro')}</P>
      <NameFields value={value} onChange={change} errors={errors} />
      <AddressFields value={value} onChange={change} errors={errors} />
      <P muted>{pt('profile.privacyNote')}</P>
      {/* „Speichern“ right under the fields it saves (the e-mail and number below have their own). */}
      <Button label={pt('vehicles.save')} busy={busy} onPress={() => void submit()} />
      {error && <Banner tone="err">{error}</Banner>}

      <GlassList title={t('groupContact')} testID="profile-contact">
        <ListRow
          inList
          icon="mail"
          title={t('contactEmailRow')}
          text={data?.email ?? undefined}
          value={t('change')}
          onPress={() => router.push('/email-aendern')}
          testID="row-email"
        />
        <ListRow
          inList
          icon="phone"
          title={`${t('contactPhoneRow')} (${pt('common.optional')})`}
          text={data?.phone ?? t('contactPhoneNone')}
          value={t('change')}
          onPress={() => router.push('/nummer-aendern')}
          testID="row-phone"
        />
      </GlassList>
    </Screen>
  );
}
