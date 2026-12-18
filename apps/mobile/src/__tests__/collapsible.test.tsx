import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Collapsible } from '@/components/list';

/** Owner request 2026-12-19: „Vertrag, Verlängerung und Widerruf“ centred on the paywall. */
it('a centred collapsible puts its title in the middle', async () => {
  await render(
    <Collapsible title="Vertrag, Verlängerung und Widerruf" center testID="pay-details">
      {null}
    </Collapsible>,
  );
  const title = screen.getByText('Vertrag, Verlängerung und Widerruf');
  expect(StyleSheet.flatten(title.props.style).textAlign).toBe('center');
});

it('without center the title stays at the start', async () => {
  await render(<Collapsible title="Details">{null}</Collapsible>);
  expect(StyleSheet.flatten(screen.getByText('Details').props.style).textAlign).toBeUndefined();
});
