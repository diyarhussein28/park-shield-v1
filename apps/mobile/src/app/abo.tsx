import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Choice, GlassList, ListRow, SectionLabel, Segmented } from '@/components/form';
import {
  ContractCard,
  PastDue,
  PlanFeatures,
  SubscriptionInfo,
  openPaymentPortal,
  openStoreManagement,
  endedText,
  stickerValueText,
  storeName,
  storeReceiptsText,
} from '@/components/subscription';
import { Banner, Button, Card, P, Screen, Title, useTheme } from '@/components/ui';
import { api } from '@/lib/api';
import { isLifetimePlan, isStoreProvider } from '@/lib/billing';
import { lang, t } from '@/lib/i18n';
import { LANG_NAMES, switchLanguage } from '@/lib/language';
import {
  downloadAndShare,
  errorText,
  euro,
  openInBrowser,
  type CreditNote,
  type EndedSubscription,
  type InvoiceSummary,
  type OrderSummary,
  type PortalMe,
  type SubscriptionSummary,
} from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { space } from '@/theme/tokens';

/** „19. Nov. 2026“: the date under an invoice or a purchase. */
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'de-DE');

/**
 * „Abo & Rechnungen“ (redesign 2027, frame 6.2; web: /konto/abo), pushed from the Konto tab: the plan
 * card first („ParkShield · Jährlich“, status, the renewal or end date, contract number, where it was
 * bought, what the plan includes, the payment method or the store's management), then invoices and
 * credit notes as one list, the 3 € purchases, the summary e-mail, customer number and e-mail language,
 * passkeys, and the „Vertrag“ card (withdrawal while the period runs, then cancellation; store plans at
 * the store). Without a plan it leads to the plan (/tarif), where Stripe's page opens in the app.
 */
export default function Subscription() {
  const c = useTheme();
  const router = useRouter();
  const [me, setMe] = useState<PortalMe | null>(null);
  const [sub, setSub] = useState<SubscriptionSummary | null | undefined>(undefined);
  const [ended, setEnded] = useState<EndedSubscription | null>(null);
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [credits, setCredits] = useState<CreditNote[]>([]);
  const [purchases, setPurchases] = useState<OrderSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [m, s] = await Promise.all([
        api<PortalMe>('/v1/me'),
        api<{ subscription: SubscriptionSummary | null; ended?: EndedSubscription | null }>(
          '/v1/billing/subscription',
        ),
      ]);
      setMe(m);
      setSub(s.subscription);
      setEnded(s.ended ?? null);
      const [inv, cn, orders] = await Promise.all([
        api<{ invoices: InvoiceSummary[] }>('/v1/billing/invoices').catch(() => ({ invoices: [] })),
        api<{ creditNotes: CreditNote[] }>('/v1/billing/credit-notes').catch(() => ({
          creditNotes: [],
        })),
        api<{ orders: OrderSummary[] }>('/v1/orders').catch(() => ({ orders: [] })),
      ]);
      setInvoices(inv.invoices);
      setCredits(cn.creditNotes);
      // The 3 € purchases (printed sticker, new code + sticker), paid with Stripe (2026-11-24).
      setPurchases(
        orders.orders.filter(
          (o) => o.paidPrint && (o.totalCents ?? 0) > 0 && o.status !== 'pending_payment',
        ),
      );
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const patchMe = async (body: Partial<PortalMe>, saved: string) => {
    setStatus(null);
    try {
      await api('/v1/me', { method: 'PATCH', body });
      setMe((m) => (m ? { ...m, ...body } : m));
      setStatus(saved);
    } catch (err) {
      setStatus(errorText(err));
    }
  };

  const removePasskey = async (id: string) => {
    await api(`/v1/me/passkeys/${id}`, { method: 'DELETE' }).catch(() => undefined);
    await load();
  };

  const creditNote = (cn: CreditNote) =>
    void downloadAndShare(
      `/v1/billing/credit-notes/${cn.id}/pdf`,
      `gutschrift-${cn.number}.pdf`,
      'application/pdf',
    ).catch((err) => setError(errorText(err)));

  const row = (label: string, value: string | null | undefined) => (
    <View style={s.row}>
      <Text style={{ color: c.muted, fontSize: 15 }}>{label}</Text>
      <Text style={{ color: c.fg, fontSize: 17, fontWeight: '600' }} selectable>
        {value || '–'}
      </Text>
    </View>
  );

  return (
    <Screen>
      {/* Lifetime: „Tarif & Rechnungen“, never „Abo“ (owner's recording 2026-12-20). */}
      {sub !== undefined && (
        <Stack.Screen options={{ title: t(isLifetimePlan(sub) ? 'planRowLifetime' : 'planRow') }} />
      )}
      {sub?.status === 'past_due' && <PastDue sub={sub} />}

      {sub === undefined ? null : sub ? (
        <Card
          testID="plan-card"
          style={[s.plan, { backgroundColor: c.planCardBg, borderColor: c.planCardBorder }]}
        >
          <SubscriptionInfo sub={sub} />
          <View style={[s.rule, { backgroundColor: c.planCardBorder }]} />
          <Text style={{ color: c.fg, fontSize: 15, fontWeight: '700' }}>{t('planIncludes')}</Text>
          <PlanFeatures />
          {sub.provider !== 'complimentary' && (
            <P muted>{stickerValueText(sub.stickerValueCents)}</P>
          )}
          {sub.lifetime || sub.provider === 'complimentary' ? null : isStoreProvider(
              sub.provider,
            ) ? (
            // Lifetime (2026-11-26): paid once, no payment method or renewal to manage.
            // A6: Apple/Google manage payment and renewal of store subscriptions.
            <Button
              label={t('storeManageButton', { store: storeName(sub.provider) })}
              variant="secondary"
              onPress={() => openStoreManagement(sub)}
            />
          ) : (
            <Button
              label={pt('account.paymentMethod')}
              variant="secondary"
              onPress={() => void openPaymentPortal().then(load)}
            />
          )}
        </Card>
      ) : (
        <Card testID="plan-card">
          <Title>{pt('account.subscription')}</Title>
          {/* 2026-11-25: say why an earlier plan ended instead of „noch kein Abo“. */}
          {ended ? (
            <View testID="sub-ended">
              <P>{endedText(ended)}</P>
            </View>
          ) : (
            <P muted>{pt('account.noSubscription')}</P>
          )}
          <Button label={t('homeNoPlanCta')} onPress={() => router.push('/tarif')} />
        </Card>
      )}

      <View style={s.section} testID="invoices">
        <SectionLabel>{pt('account.invoices')}</SectionLabel>
        {invoices.length === 0 ? (
          <P muted>{pt('account.noInvoices')}</P>
        ) : (
          <GlassList>
            {invoices.map((i) => (
              <ListRow
                key={i.id}
                inList
                icon="file"
                title={i.number}
                text={shortDate(i.createdAt)}
                value={euro(i.totalCents, lang())}
                onPress={i.pdfUrl ? () => void openInBrowser(i.pdfUrl!) : undefined}
                accessibilityLabel={
                  i.pdfUrl
                    ? pt('account.invoiceLink', { number: i.number, date: new Date(i.createdAt) })
                    : undefined
                }
              />
            ))}
          </GlassList>
        )}
        {isStoreProvider(sub?.provider) && (
          <P muted style={s.note}>
            {storeReceiptsText(sub)}
          </P>
        )}
      </View>

      {credits.length > 0 && (
        <GlassList title={pt('account.creditNotes')}>
          {credits.map((cn) => (
            <ListRow
              key={cn.id}
              inList
              icon="file"
              title={cn.number}
              text={shortDate(cn.createdAt)}
              value={euro(cn.amountCents, lang())}
              onPress={() => creditNote(cn)}
              accessibilityLabel={pt('account.creditNoteLink', {
                number: cn.number,
                date: new Date(cn.createdAt),
                amount: euro(cn.amountCents, lang()),
              })}
            />
          ))}
        </GlassList>
      )}

      {purchases.length > 0 && (
        <View style={s.section} testID="purchases">
          <SectionLabel>{t('purchasesTitle')}</SectionLabel>
          <GlassList>
            {purchases.map((o) => (
              <ListRow
                key={o.id}
                inList
                icon="sticker"
                title={`${t('purchaseLine', {
                  what: o.newCode ? t('purchaseNewCode') : t('purchasePrint'),
                  date: shortDate(o.createdAt),
                  price: euro(o.totalCents ?? 0, lang()),
                })}${o.status === 'refunded' ? ` · ${t('purchaseRefunded')}` : ''}`}
              />
            ))}
          </GlassList>
        </View>
      )}

      {sub && me && (
        <Card>
          <Title>{pt('summarySettings.title')}</Title>
          <P muted>{pt('summarySettings.intro')}</P>
          <Choice
            legend={pt('summarySettings.label')}
            options={['monthly', 'weekly', 'off'] as const}
            value={me.summaryFrequency}
            onChange={(v) => void patchMe({ summaryFrequency: v }, pt('summarySettings.saved'))}
            label={(v) => pt(`summarySettings.${v}`)}
          />
        </Card>
      )}

      {me && (
        <Card>
          <Title>{t('accountProfile')}</Title>
          {row(t('email'), me.email)}
          {row(t('accountCustomerNo'), me.customerNo)}
          <Segmented
            legend={t('accountMailLang')}
            options={['de', 'en'] as const}
            value={lang()}
            onChange={(v) => void switchLanguage(v)}
            label={(v) => LANG_NAMES[v]}
          />
          <P muted>{t('accountMailLangHint')}</P>
        </Card>
      )}
      {status && <Banner tone="info">{status}</Banner>}

      {/* Passkeys can no longer be added (the website's passkey UI was removed on 2026-11-24 and the app
          has no WebAuthn yet): the card only lists existing ones so they can be removed. */}
      {me && me.passkeys.length > 0 && (
        <Card>
          <Title>{pt('account.passkeys')}</Title>
          <P muted>{pt('account.passkeysIntro')}</P>
          {me.passkeys.map((p) => (
            <View key={p.id} style={s.passkey}>
              <P>
                {p.label ?? 'Passkey'} ·{' '}
                {pt('account.passkeyAddedOn', { date: new Date(p.createdAt) })}
              </P>
              <Button
                variant="secondary"
                label={pt('account.removePasskey', { label: p.label ?? 'Passkey' })}
                onPress={() => void removePasskey(p.id)}
              />
            </View>
          ))}
        </Card>
      )}

      {/* § 356a / § 312k BGB: withdrawal and cancellation keep the same, equally visible buttons. */}
      {sub && (
        <ContractCard
          sub={sub}
          onWithdraw={() => router.push('/widerrufen')}
          onCancel={() => router.push('/kuendigen')}
        />
      )}

      {error && <Banner tone="err">{error}</Banner>}
    </Screen>
  );
}

const s = StyleSheet.create({
  plan: { gap: space.md },
  rule: { height: StyleSheet.hairlineWidth },
  section: { gap: 10 },
  note: { fontSize: 14, lineHeight: 20, marginHorizontal: 4 },
  row: { gap: 2 },
  passkey: { gap: 6 },
});
