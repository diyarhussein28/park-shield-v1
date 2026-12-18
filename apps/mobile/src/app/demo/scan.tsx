import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Choice } from '@/components/form';
import { Tour, TourProvider, TourTarget } from '@/components/tour';
import { Banner, Button, Card, P, Screen, Title } from '@/components/ui';
import { DEMO_PROBLEMS, demoTour, fireDemoAlert, isDemoPush, type DemoProblem } from '@/lib/demo';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';

const problemLabel = (p: DemoProblem) => t(`demoP_${p}`);

/**
 * Demo, step 2: the scan page as the person at the car sees it (a copy for the demo, not the real
 * page): pick the problem, „Senden“. Then the owner's notification arrives as a real local
 * notification on this phone, and inside the app as a card.
 */
export default function DemoScan() {
  const router = useRouter();
  const [problem, setProblem] = useState<DemoProblem | null>(null);
  const [sent, setSent] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [tour, setTour] = useState(true);
  const [openTour, setOpenTour] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chosen = problem ?? 'blocking';

  const open = () => router.replace({ pathname: '/demo/warnung', params: { problem: chosen } });

  // A tap on the real demo notification opens the demo alert.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      if (isDemoPush(r.notification.request.content.data))
        router.replace({ pathname: '/demo/warnung', params: { problem: chosen } });
    });
    return () => sub.remove();
  }, [router, chosen]);
  // Leaving the screen before the notification came: no notification any more.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const send = () => {
    if (sent) return;
    setProblem(chosen);
    setSent(true);
    track('demo_alert');
    timer.current = setTimeout(() => {
      void fireDemoAlert().finally(() => setArrived(true));
    }, 1200);
  };

  return (
    <TourProvider>
      <Screen>
        <Stack.Screen options={{ title: t('demoOpen') }} />
        <Banner tone="info">{t('demoBadge')}</Banner>
        <Title>{t('demoScanTitle')}</Title>
        <P muted>{t('demoScanIntro')}</P>
        <Card>
          <TourTarget id="problem">
            <Choice
              legend={t('demoProblem')}
              options={DEMO_PROBLEMS}
              value={problem}
              onChange={setProblem}
              label={problemLabel}
              disabled={sent}
            />
          </TourTarget>
          <TourTarget id="send">
            <Button label={t('demoSend')} onPress={send} disabled={sent} testID="demo-send" />
          </TourTarget>
        </Card>
        {sent && !arrived && <Banner tone="ok">{t('demoSent')}</Banner>}
        {arrived && (
          <Card>
            <TourTarget id="open">
              <Banner tone="info" testID="demo-push-card">
                {t('demoPushInApp')}
              </Banner>
            </TourTarget>
            <Button label={t('demoOpenAlert')} onPress={open} testID="demo-open-alert" />
          </Card>
        )}
        <Tour
          visible={tour && !sent && demoTour.on()}
          steps={[
            {
              target: 'problem',
              text: t('tourProblem'),
              onTargetPress: () => setProblem('blocking'),
            },
            { target: 'send', text: t('tourSend'), onTargetPress: send },
          ]}
          onDone={(skipped) => {
            if (skipped) demoTour.skip();
            setTour(false);
          }}
        />
        <Tour
          visible={openTour && arrived && demoTour.on()}
          steps={[{ target: 'open', text: t('tourOpenAlert'), onTargetPress: open }]}
          onDone={(skipped) => {
            if (skipped) demoTour.skip();
            setOpenTour(false);
          }}
        />
      </Screen>
    </TourProvider>
  );
}
