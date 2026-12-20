import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, GlassList, IconTile, ListRow } from '@/components/form';
import { LogoMark } from '@/components/icons';
import { Banner, Button, Card, Chip, P, Screen, useTheme } from '@/components/ui';
import { getAdChoice, HAS_ANALYTICS, type AdChoice } from '@/lib/ad-measurement';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { WEBSITE_URL } from '@/lib/config';
import { downloadAndShare, errorText, openInBrowser } from '@/lib/portal';
import { t } from '@/lib/i18n';
import { pt } from '@/lib/portal-i18n';
import { space, type as typeScale } from '@/theme/tokens';

/**
 * „Datenschutz-Einstellungen“ (redesign 2027, frame 6.5; web: /konto/daten, OW-12 / US-32): the logo
 * with what we promise, the ad-measurement card on iOS (only the current choice and „Wahl ändern“; the
 * approved text and its two equal buttons stay on /messung), „Ihre Daten“ (export as JSON and PDF, the
 * welcome letter, the privacy policy) and account deletion with its confirmation. Export and deletion
 * need a fresh sign-in. Deleting the account in the app is also an App Store rule.
 */
export default function Privacy() {
  const c = useTheme();
  const router = useRouter();
  const { signOut } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [reauth, setReauth] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deletedAt, setDeletedAt] = useState<Date | null>(null);
  const [letter, setLetter] = useState(false);
  // Ad measurement on iOS (2026-12-19): read again whenever the screen comes back from /messung.
  const [measure, setMeasure] = useState<AdChoice | undefined | null>(null);

  useFocusEffect(
    useCallback(() => {
      void api<{ welcomeLetter: boolean }>('/v1/portal/documents')
        .then((r) => setLetter(r.welcomeLetter))
        .catch(() => setLetter(false));
      if (HAS_ANALYTICS) void getAdChoice().then(setMeasure);
    }, []),
  );

  const handle = (err: unknown) => {
    const body =
      err instanceof ApiError ? (err.body as { error?: string; minutes?: number } | null) : null;
    if (body?.error === 'reauth_required') setReauth(body.minutes ?? 15);
    else setError(errorText(err));
  };

  const download = async (kind: 'json' | 'pdf' | 'letter') => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'letter')
        await downloadAndShare(
          '/v1/portal/documents/welcome-letter',
          'parkshield-willkommensbrief.pdf',
          'application/pdf',
        );
      else
        await downloadAndShare(
          kind === 'json' ? '/v1/me/export' : '/v1/me/export.pdf',
          kind === 'json' ? 'parkshield-daten.json' : 'parkshield-daten.pdf',
          kind === 'json' ? 'application/json' : 'application/pdf',
          'POST',
        );
    } catch (err) {
      handle(err);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    setError(null);
    try {
      const r = await api<{ deletionDueAt: string }>('/v1/me', {
        method: 'DELETE',
        body: { confirm: true },
      });
      setDeletedAt(new Date(r.deletionDueAt));
    } catch (err) {
      handle(err);
    } finally {
      setBusy(null);
    }
  };

  const signInAgain = () => void signOut().then(() => router.replace('/anmelden'));

  return (
    <Screen>
      <View style={s.intro}>
        <LogoMark size={52} />
        <Text style={[typeScale.label, s.introText, { color: c.muted }]}>
          {HAS_ANALYTICS ? `${t('dataIntro')} ${t('dataIntroMeasure')}` : t('dataIntro')}
        </Text>
      </View>
      {deletedAt ? (
        <Banner tone="info">{pt('privacy.deleteRequested', { date: deletedAt })}</Banner>
      ) : (
        <>
          {reauth !== null && (
            <Banner tone="warn">
              <P>{pt('privacy.reauth', { minutes: reauth })}</P>
              <Button label={pt('privacy.reauthButton')} onPress={signInAgain} />
            </Banner>
          )}
          {error && <Banner tone="err">{error}</Banner>}
          {HAS_ANALYTICS && (
            <Card testID="measure-card">
              <View style={s.measureHead}>
                <Text
                  accessibilityRole="header"
                  style={[typeScale.body, s.measureTitle, { color: c.fg }]}
                >
                  {t('measureSettingsTitle')}
                </Text>
                {measure !== null && (
                  <Chip tone={measure === 'granted' ? 'ok' : 'neutral'}>
                    {t(
                      measure === 'granted'
                        ? 'measureNowGranted'
                        : measure === 'denied'
                          ? 'measureNowDenied'
                          : 'measureNowNone',
                    )}
                  </Chip>
                )}
              </View>
              <Button
                label={t('measureChange')}
                variant="secondary"
                onPress={() => router.push({ pathname: '/messung', params: { from: 'settings' } })}
                testID="measure-change"
              />
            </Card>
          )}
          <GlassList title={pt('privacy.title')} footer={pt('privacy.exportIntro')}>
            <ListRow
              inList
              icon="download"
              title={pt('privacy.exportJson')}
              text={t('dataExportText')}
              busy={busy === 'json'}
              onPress={() => void download('json')}
              accessibilityLabel={pt('privacy.exportJson')}
            />
            <ListRow
              inList
              icon="file"
              title={pt('privacy.exportPdf')}
              busy={busy === 'pdf'}
              onPress={() => void download('pdf')}
              accessibilityLabel={pt('privacy.exportPdf')}
            />
            {letter ? (
              <ListRow
                inList
                icon="file"
                title={pt('privacy.welcomeLetter')}
                text={pt('privacy.documentsIntro')}
                busy={busy === 'letter'}
                onPress={() => void download('letter')}
                accessibilityLabel={pt('privacy.welcomeLetter')}
              />
            ) : null}
            <ListRow
              inList
              icon="file"
              title={pt('common.footer.privacy')}
              onPress={() => void openInBrowser(`${WEBSITE_URL}/datenschutz`)}
              testID="privacy-policy"
            />
          </GlassList>
          {/* Deletion keeps its confirmation box: nothing is deleted by one tap. */}
          <Card testID="delete-card">
            <View style={s.deleteHead}>
              <IconTile icon="trash" tone="red" />
              <Text
                accessibilityRole="header"
                style={[typeScale.body, s.deleteTitle, { color: c.tileRedFg }]}
              >
                {pt('privacy.deleteTitle')}
              </Text>
            </View>
            <P>{pt('privacy.deleteIntro')}</P>
            <Check label={pt('privacy.deleteConfirm')} checked={confirm} onChange={setConfirm} />
            <Button
              label={pt('privacy.deleteButton')}
              variant="danger"
              disabled={!confirm}
              busy={busy === 'delete'}
              onPress={() => void remove()}
            />
          </Card>
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  intro: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: space.xs },
  introText: { flex: 1, minWidth: 0, fontWeight: '400' },
  measureHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  measureTitle: { fontWeight: '700', flexShrink: 1 },
  deleteHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  deleteTitle: { fontWeight: '700', flex: 1 },
});
