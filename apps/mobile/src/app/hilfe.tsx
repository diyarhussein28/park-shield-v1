import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Field, GlassList, IconTile, ListRow } from '@/components/form';
import type { IconName } from '@/components/icons';
import { Banner, Button, Card, P, Screen, useTheme } from '@/components/ui';
import { api } from '@/lib/api';
import { APP_VERSION, WEBSITE_URL } from '@/lib/config';
import { lang, t, type Key } from '@/lib/i18n';
import { errorText, openInBrowser } from '@/lib/portal';
import { useOptionalProfile } from '@/lib/profile';
import { validateContact, type ContactErrors } from '@/lib/support';
import { type as typeScale } from '@/theme/tokens';

/** Frame 6.6's frequent questions: each opens its article in the help centre on park-shield.de. */
const FAQ: readonly (readonly [Key, string, IconName])[] = [
  ['helpFaqNfc', 'nfc-handy-anhalten', 'nfc'],
  ['helpFaqPlace', 'aufkleber-anbringen', 'qr'],
  ['helpFaqFinder', 'was-sieht-der-finder', 'eyeOff'],
  ['helpFaqDelivery', 'aufkleber-bestellen-und-versand', 'truck'],
];

/**
 * Hilfe (redesign 2027, frame 6.6): four frequent questions and the whole help centre on park-shield.de
 * (in-app browser, nothing stored on the phone), then „Noch Fragen?“ with the in-app contact form. The request goes to support@park-shield.de with the customer as reply-to;
 * the form sends only what the customer types plus the app version (DSGVO Art. 5 (1) c).
 */
export default function Help() {
  const c = useTheme();
  const accountEmail = useOptionalProfile()?.data?.email ?? '';
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState('');
  // null = not edited yet: shows the account's address, also when the profile loads after the screen.
  const [typedEmail, setEmail] = useState<string | null>(null);
  const email = typedEmail ?? accountEmail;
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<ContactErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<{ ticket: string; email: string } | null>(null);

  const reset = () => {
    setSubject('');
    setMessage('');
    setEmail(null);
    setErrors({});
    setFailed(null);
  };

  const submit = async () => {
    const e = validateContact({ subject, email, message });
    setErrors(e);
    setFailed(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api<{ ticket: string }>('/v1/app/support/contact', {
        body: {
          subject: subject.trim(),
          email: email.trim(),
          message: message.trim(),
          locale: lang(),
          client: `app ${APP_VERSION} ${Platform.OS}`,
        },
      });
      setSent({ ticket: r.ticket, email: email.trim().toLowerCase() });
      setOpen(false);
      reset();
    } catch (err) {
      setFailed(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const article = (slug: string) => void openInBrowser(`${WEBSITE_URL}/hilfe/${slug}`);

  return (
    <Screen>
      <GlassList title={t('helpFaqTitle')} testID="help-faq-list">
        {FAQ.map(([key, slug, icon]) => (
          <ListRow
            key={slug}
            inList
            icon={icon}
            title={t(key)}
            onPress={() => article(slug)}
            testID={`help-faq-${key.slice('helpFaq'.length).toLowerCase()}`}
          />
        ))}
        <ListRow
          inList
          icon="help"
          title={t('helpOpen')}
          onPress={() => void openInBrowser(`${WEBSITE_URL}/hilfe`)}
          testID="help-faq"
        />
      </GlassList>
      <P muted style={s.tip}>
        {t('helpText')}
      </P>

      {!open && (
        <>
          <Card style={s.more}>
            <IconTile icon="mail" />
            <View style={s.moreText}>
              <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>
                {t('helpMoreTitle')}
              </Text>
              <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
                {t('helpMoreText')}
              </Text>
            </View>
          </Card>
          <Button
            testID="help-contact"
            label={t('helpContact')}
            onPress={() => {
              setSent(null);
              setOpen(true);
            }}
          />
        </>
      )}

      {sent && (
        <Banner tone="ok" testID="help-sent">
          {t('helpSent', { ticket: sent.ticket, email: sent.email })}
        </Banner>
      )}

      {open && (
        <Card style={{ gap: 4 }}>
          <Text
            accessibilityRole="header"
            style={{ color: c.fg, fontSize: 20, fontWeight: '700', marginBottom: 4 }}
          >
            {t('helpContactTitle')}
          </Text>
          <P muted>{t('helpContactIntro')}</P>
          <Field
            testID="help-subject"
            label={t('helpSubject')}
            value={subject}
            onChangeText={setSubject}
            maxLength={120}
            error={errors.subject}
            returnKeyType="next"
          />
          <Field
            testID="help-email"
            label={t('helpReplyEmail')}
            hint={t('helpReplyEmailHint')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
            error={errors.email}
          />
          <Field
            testID="help-message"
            label={t('helpMessage')}
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={6}
            maxLength={5000}
            textAlignVertical="top"
            error={errors.message}
          />
          {failed && (
            <Banner tone="err" testID="help-error">
              {failed}
            </Banner>
          )}
          <View style={{ gap: 8, marginTop: 4 }}>
            <Button
              testID="help-send"
              label={t('helpSend')}
              busy={busy}
              onPress={() => void submit()}
            />
            <Button
              variant="ghost"
              label={t('helpCancel')}
              disabled={busy}
              onPress={() => {
                setOpen(false);
                reset();
              }}
            />
          </View>
          <P muted style={{ fontSize: 14, marginTop: 4 }}>
            {t('helpPrivacy')}
          </P>
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            onPress={() => void openInBrowser(`${WEBSITE_URL}/datenschutz`)}
          >
            <Text style={{ color: c.primary, fontSize: 15, textDecorationLine: 'underline' }}>
              {t('helpPrivacyLink')}
            </Text>
          </Pressable>
        </Card>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  tip: { fontSize: 14, lineHeight: 20, marginHorizontal: 4 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  moreText: { flex: 1, minWidth: 0, gap: 2 },
});
