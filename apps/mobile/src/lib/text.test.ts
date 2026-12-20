import { firstSentence } from './text';

describe('firstSentence', () => {
  it('splits after the first sentence', () => {
    const consent =
      'Ich verlange ausdrücklich, dass ParkShield bereits vor Ablauf der Widerrufsfrist mit der Leistung beginnt. Mir ist bekannt, dass ich bei einem Widerruf einen anteiligen Betrag (Wertersatz) für die bis dahin erbrachte Leistung zahlen muss.';
    const [first, rest] = firstSentence(consent);
    expect(first).toBe(
      'Ich verlange ausdrücklich, dass ParkShield bereits vor Ablauf der Widerrufsfrist mit der Leistung beginnt.',
    );
    expect(rest).toBe(
      'Mir ist bekannt, dass ich bei einem Widerruf einen anteiligen Betrag (Wertersatz) für die bis dahin erbrachte Leistung zahlen muss.',
    );
    // Word for word: both parts together are the text.
    expect(`${first} ${rest}`).toBe(consent);
  });

  it('keeps everything after the first sentence in the rest', () => {
    expect(firstSentence('Eins. Zwei. Drei.')).toEqual(['Eins.', 'Zwei. Drei.']);
  });

  it('has no rest for a single sentence', () => {
    expect(firstSentence('Ich verlange den sofortigen Beginn.')).toEqual([
      'Ich verlange den sofortigen Beginn.',
      '',
    ]);
    expect(firstSentence('Ohne Punkt')).toEqual(['Ohne Punkt', '']);
    // A full stop with only spaces after it is still one sentence.
    expect(firstSentence('Ein Satz.   ')).toEqual(['Ein Satz.   ', '']);
  });
});
