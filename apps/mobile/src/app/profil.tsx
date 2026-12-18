import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  AddressFields,
  EMPTY_PROFILE,
  NameFields,
  serverErrors,
  validateProfile,
  type ProfileErrors,
} from '@/components/profile-form';
import { Banner, Button, P, Screen, Title } from '@/components/ui';
import { t } from '@/lib/i18n';
import { errorText } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { useProfile, type ProfileData } from '@/lib/profile';

/**
 * „Ihre Angaben“ (Konto): name and postal address, optional since 2026-12-18 (owner decision: the
 * sign-up asks for the e-mail only). They prefill the sticker order and Stripe; the mobile number is
 * set under „Benachrichtigungen“. Older links with `?flow=signup|complete` open the same form.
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
      <Title>{pt('profile.title')}</Title>
      <P muted>{t('profileOptionalIntro')}</P>
      <NameFields value={value} onChange={change} errors={errors} />
      <AddressFields value={value} onChange={change} errors={errors} />
      <P muted>{pt('profile.privacyNote')}</P>
      <Button label={pt('vehicles.save')} busy={busy} onPress={() => void submit()} />
      {error && <Banner tone="err">{error}</Banner>}
    </Screen>
  );
}
