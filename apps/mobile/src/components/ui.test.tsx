import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Field, ListRow, Segmented } from './form';
import { StepProgress } from './list';
import { Button, Card, Chip, EmptyState, ProgressBar, Section, Title } from './ui';

type AnyStyle = Parameters<typeof StyleSheet.flatten>[0];
const style = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(
    (typeof el.props.style === 'function'
      ? (el.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
      : el.props.style) as AnyStyle,
  ) as Record<string, unknown>;

it('buttons are 56 pt pills, the large one 58; ghost has no border', async () => {
  await render(
    <>
      <Button label="Normal" onPress={() => {}} />
      <Button label="Ich komme" size="lg" onPress={() => {}} />
      <Button label="Leise" variant="ghost" onPress={() => {}} />
    </>,
  );
  expect(style(screen.getByLabelText('Normal')).minHeight).toBe(56);
  expect(style(screen.getByLabelText('Ich komme')).minHeight).toBe(58);
  expect(style(screen.getByLabelText('Normal')).borderRadius).toBe(999);
  expect(style(screen.getByLabelText('Leise')).borderWidth ?? 0).toBe(0);
});

it('an empty state shows title, text and its one action', async () => {
  const go = jest.fn();
  await render(
    <EmptyState
      illustration="empty-alerts"
      title="Keine Warnungen"
      text="Wenn jemand scannt, sehen Sie es hier."
      action={{ label: 'Aufkleber testen', onPress: go }}
    />,
  );
  expect(screen.getByText('Keine Warnungen')).toBeTruthy();
  expect(screen.getByText('Wenn jemand scannt, sehen Sie es hier.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Aufkleber testen'));
  expect(go).toHaveBeenCalled();
});

it('a segmented control marks the chosen option and reports a change', async () => {
  const change = jest.fn();
  await render(
    <Segmented
      legend="Sprache"
      options={['de', 'en'] as const}
      value="de"
      onChange={change}
      label={(v) => (v === 'de' ? 'Deutsch' : 'English')}
    />,
  );
  expect(screen.getByLabelText('Deutsch').props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText('English').props.accessibilityState.checked).toBe(false);
  await fireEvent.press(screen.getByLabelText('English'));
  expect(change).toHaveBeenCalledWith('en');
  expect(style(screen.getByLabelText('English')).minHeight).toBeGreaterThanOrEqual(48);
});

it('the progress bar exposes its value', async () => {
  await render(<ProgressBar percent={40} label="Schutz" />);
  expect(screen.getByLabelText('Schutz').props.accessibilityValue).toEqual({
    min: 0,
    max: 100,
    now: 40,
  });
});

it('a list row reads title and summary, and is at least 48 pt high', async () => {
  const open = jest.fn();
  await render(<ListRow icon="bell" title="Benachrichtigungen" text="2 Geräte" onPress={open} />);
  const row = screen.getByLabelText('Benachrichtigungen, 2 Geräte');
  expect(style(row).minHeight).toBeGreaterThanOrEqual(48);
  await fireEvent.press(row);
  expect(open).toHaveBeenCalled();
});

it('sections have a header; chips and inputs use the website roles', async () => {
  await render(
    <Section title="Rechnungen" intro="Alle Belege">
      <Chip tone="urgent">Dringend</Chip>
      <Field label="E-Mail" value="" onChangeText={() => {}} />
    </Section>,
  );
  expect(screen.getByRole('header', { name: 'Rechnungen' })).toBeTruthy();
  expect(screen.getByText('Alle Belege')).toBeTruthy();
  expect(screen.getByText('Dringend')).toBeTruthy();
  // Input outline: the website's border-strong (3:1 for UI boundaries), not the faint card border.
  expect(style(screen.getByLabelText('E-Mail')).borderColor).toBe('#64748b');
});

it('a title highlights one word', async () => {
  await render(<Title highlight="erreichbar">Ihr Auto ist erreichbar.</Title>);
  expect(style(screen.getByText('erreichbar')).color).toBe('#60a5fa');
  await render(
    <Title highlight="Auto" tone="yellow">
      Ihr Auto
    </Title>,
  );
  expect(style(screen.getByText('Auto')).color).toBe('#facc15');
});

it('a highlighted title can grow with large text: no line limit, no fixed height', async () => {
  const text = 'Ihr Auto ist erreichbar, auch wenn Sie nicht da sind.';
  await render(<Title highlight="erreichbar">{text}</Title>);
  const header = screen.getByRole('header');
  const word = screen.getByText('erreichbar');
  for (const el of [header, word]) {
    expect(el.props.numberOfLines).toBeUndefined();
    expect(el.props.allowFontScaling).not.toBe(false);
    const st = style(el);
    expect(st.height).toBeUndefined();
    expect(st.maxHeight).toBeUndefined();
  }
  expect(style(header).lineHeight).toBeGreaterThan(0);
  const flat = (n: unknown): string =>
    Array.isArray(n)
      ? n.map(flat).join('')
      : typeof n === 'string'
        ? n
        : n && typeof n === 'object' && 'props' in n
          ? flat((n as { props: { children?: unknown } }).props.children)
          : '';
  expect(flat(header.props.children)).toBe(text);
});

it('a card is glass', async () => {
  await render(
    <Card>
      <Chip dot>Live</Chip>
    </Card>,
  );
  const card = screen.getByText('Live').parent!.parent!;
  expect(style(card).backgroundColor).toBe('rgba(255,255,255,0.055)');
  expect(style(card).borderRadius).toBe(22);
  expect(screen.getByTestId('chip-dot')).toBeTruthy();
});

it('a row is at least 60 pt and shows its icon tile and value', async () => {
  await render(
    <ListRow icon="bell" iconTone="yellow" title="Sprache" value="Deutsch" onPress={() => {}} />,
  );
  const row = screen.getByRole('button');
  expect(style(row).minHeight).toBeGreaterThanOrEqual(60);
  expect(screen.getByText('Deutsch')).toBeTruthy();
  const tile = screen.getByTestId('row-icon-tile');
  expect(style(tile).width).toBe(40);
  expect(style(tile).height).toBe(40);
  expect(style(tile).borderRadius).toBe(12);
  expect(screen.getByTestId('row-chevron')).toBeTruthy();
});

it('step progress shows a back button only with onBack', async () => {
  const back = jest.fn();
  const view = await render(<StepProgress step={1} total={3} label="Schritt 1 von 3" />);
  expect(screen.queryByLabelText('Zurück')).toBeNull();
  expect(screen.getByText('1 von 3')).toBeTruthy();
  await view.rerender(<StepProgress step={1} total={3} label="Schritt 1 von 3" onBack={back} />);
  await fireEvent.press(screen.getByLabelText('Zurück'));
  expect(back).toHaveBeenCalled();
});
