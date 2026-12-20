import { fireEvent, render, screen } from '@testing-library/react-native';
import { Field } from '@/components/form';
import { emailInput } from '@/lib/text';

/**
 * Owner test 2026-12-20 (iPhone, TestFlight 1.7.0 (21)): a word suggestion of the iOS keyboard put a space
 * into the address („name 97@…“); the address no longer matched, so „Code senden“ stayed grey without a
 * word. An e-mail address never contains a space: every e-mail field drops them while typing.
 */
describe('e-mail fields', () => {
  it('drop every space, tab and line break while typing', () => {
    expect(emailInput('name 97@example.com')).toBe('name97@example.com');
    expect(emailInput(' name@example.com ')).toBe('name@example.com');
    expect(emailInput('na\tme@exam\nple.com')).toBe('name@example.com');
    expect(emailInput('name@example.com')).toBe('name@example.com');
  });

  it('the shared Field hands the cleaned address on for an e-mail keyboard', async () => {
    const onChangeText = jest.fn();
    await render(
      <Field label="E-Mail-Adresse" keyboardType="email-address" onChangeText={onChangeText} />,
    );
    fireEvent.changeText(screen.getByLabelText('E-Mail-Adresse'), 'name 97@example.com');
    expect(onChangeText).toHaveBeenCalledWith('name97@example.com');
  });

  it('other fields keep their spaces (names, streets, messages)', async () => {
    const onChangeText = jest.fn();
    await render(<Field label="Name" onChangeText={onChangeText} />);
    fireEvent.changeText(screen.getByLabelText('Name'), 'Max Mustermann');
    expect(onChangeText).toHaveBeenCalledWith('Max Mustermann');
  });
});
