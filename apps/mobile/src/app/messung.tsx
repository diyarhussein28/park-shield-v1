import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ShieldArt } from '@/components/art';
import { Button, P, Screen, Title } from '@/components/ui';
import { getAdChoice, peekAdChoice, setAdChoice, type AdChoice } from '@/lib/ad-measurement';
import { WEBSITE_URL } from '@/lib/config';
import { t, type Key } from '@/lib/i18n';
import { openInBrowser } from '@/lib/portal';

const NOW: Record<AdChoice | 'none', Key> = {
  granted: 'measureNowGranted',
  denied: 'measureNowDenied',
  none: 'measureNowNone',
};

/**
 * Opt-in ad measurement on iOS (design 2026-12-19 §5.2). The routing gate opens it once on the first
 * launch of a fresh install, before the welcome slides; „Datenschutz-Einstellungen“ (welcome slides,
 * sign-in) and Konto → Daten open it later with `from`. Both answers look and weigh the same; nothing is
 * pre-selected and nothing is measured until „Zustimmen“.
 */
export default function Measure() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [current, setCurrent] = useState(peekAdChoice());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getAdChoice().then(setCurrent);
  }, []);

  const choose = async (c: AdChoice) => {
    setBusy(true);
    await setAdChoice(c);
    setCurrent(c);
    if (from) router.back();
    else router.replace('/willkommen');
  };

  return (
    <Screen>
      <ShieldArt size={96} />
      <Title>{t('measureTitle')}</Title>
      <P>{t('measureText')}</P>
      {from && current !== null && <P muted>{t(NOW[current ?? 'none'])}</P>}
      <Button
        label={t('measureYes')}
        variant="secondary"
        disabled={busy}
        onPress={() => void choose('granted')}
        testID="measure-yes"
      />
      <Button
        label={t('measureNo')}
        variant="secondary"
        disabled={busy}
        onPress={() => void choose('denied')}
        testID="measure-no"
      />
      <Button
        label={t('measurePrivacy')}
        variant="ghost"
        onPress={() => void openInBrowser(`${WEBSITE_URL}/datenschutz#werbemessung`)}
        testID="measure-privacy"
      />
    </Screen>
  );
}
