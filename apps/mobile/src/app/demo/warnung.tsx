import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Tour, TourProvider, TourTarget } from '@/components/tour';
import { Banner, Button, Card, P, Screen, Title } from '@/components/ui';
import { DEMO_PROBLEMS, demoTour, type DemoProblem } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { space } from '@/theme/tokens';

type Reply = 'coming' | 'in30' | 'away';
const REPLY_KEY = {
  coming: 'demoReplyComing',
  in30: 'demoReply30',
  away: 'demoReplyAway',
} as const;

/**
 * Demo, step 3: the alert as the owner sees it, with the one-tap replies. The answer is shown as the
 * person at the car would see it; nothing is sent.
 */
export default function DemoAlert() {
  const router = useRouter();
  const { problem: raw } = useLocalSearchParams<{ problem?: string }>();
  const problem: DemoProblem = DEMO_PROBLEMS.includes(raw as DemoProblem)
    ? (raw as DemoProblem)
    : 'blocking';
  const [reply, setReply] = useState<Reply | null>(null);
  const [tour, setTour] = useState(true);

  return (
    <TourProvider>
      <Screen>
        <Stack.Screen options={{ title: t('demoOpen') }} />
        <Banner tone="info">{t('demoBadge')}</Banner>
        <Card>
          <P muted>{t('demoAlertWhen')}</P>
          <Title>{t('demoAlertTitle')}</Title>
          <P style={{ fontWeight: '700' }}>{t(`demoP_${problem}`)}</P>
          <P muted>{t('demoAlertPrivacy')}</P>
        </Card>
        {reply ? (
          <>
            <Banner tone="ok" testID="demo-replied">
              {t('demoReplied', { reply: t(REPLY_KEY[reply]) })}
            </Banner>
            <Button
              label={t('demoNext')}
              onPress={() => router.replace('/demo/fertig')}
              testID="demo-next"
            />
          </>
        ) : (
          <View style={{ gap: space.sm }}>
            <TourTarget id="coming">
              <Button
                label={t('demoReplyComing')}
                size="lg"
                onPress={() => setReply('coming')}
                testID="demo-coming"
              />
            </TourTarget>
            <Button label={t('demoReply30')} variant="secondary" onPress={() => setReply('in30')} />
            <Button
              label={t('demoReplyAway')}
              variant="secondary"
              onPress={() => setReply('away')}
            />
          </View>
        )}
        <Tour
          visible={tour && !reply && demoTour.on()}
          steps={[
            { target: 'coming', text: t('tourReply'), onTargetPress: () => setReply('coming') },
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
