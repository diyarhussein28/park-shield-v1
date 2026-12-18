import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CarArt } from '@/components/art';
import { DemoQr } from '@/components/demo-qr';
import { Badge } from '@/components/form';
import { Tour, TourProvider, TourTarget } from '@/components/tour';
import { Banner, Button, Card, P, Screen, Title } from '@/components/ui';
import { demoTour } from '@/lib/demo';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { space } from '@/theme/tokens';

/**
 * Demo, step 1 (owner request 2026-12-18): what a protected car looks like in the app, with the demo
 * sticker. Fixed local data; nothing is loaded or sent. Reachable without an account (welcome slides)
 * and from the paywall.
 */
export default function DemoHome() {
  const router = useRouter();
  const [tour, setTour] = useState(true);

  useEffect(() => {
    demoTour.restart();
    track('demo_open');
  }, []);

  const test = () => router.push('/demo/scan');

  return (
    <TourProvider>
      <Screen>
        <Stack.Screen options={{ title: t('demoOpen') }} />
        <Banner tone="info" testID="demo-badge">
          {t('demoBadge')}
        </Banner>
        <Title>{t('demoHomeTitle')}</Title>
        <Card>
          <View style={s.center}>
            <CarArt width={220} protectedBadge />
            <Title>{t('demoCar')}</Title>
            <Badge tone="ok">{t('demoProtected')}</Badge>
          </View>
        </Card>
        <Card>
          <View style={s.center}>
            <TourTarget id="sticker">
              <DemoQr size={150} />
            </TourTarget>
            <P muted style={{ textAlign: 'center' }}>
              {t('demoStickerText')}
            </P>
          </View>
          <TourTarget id="test">
            <Button label={t('demoTest')} onPress={test} testID="demo-test" />
          </TourTarget>
        </Card>
        <Button label={t('demoExit')} variant="ghost" onPress={() => router.back()} />
        <Tour
          visible={tour && demoTour.on()}
          steps={[
            { target: 'sticker', text: t('tourSticker') },
            { target: 'test', text: t('tourTest'), onTargetPress: test },
          ]}
          onDone={(skipped) => {
            if (skipped) demoTour.skip();
            setTour(false);
          }}
        />
      </Screen>
    </TourProvider>
  );
}

const s = StyleSheet.create({ center: { alignItems: 'center', gap: space.md } });
