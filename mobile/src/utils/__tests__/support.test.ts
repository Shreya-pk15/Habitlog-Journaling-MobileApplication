import {
  getSupportCountry,
  parseSupportCountry,
  shouldOfferSupportPrompt,
  SUPPORT_PROMPT_MESSAGE,
} from '../support';

describe('optional support prompt matcher', () => {
  test('matches local support terms without needing an exact full-text phrase', () => {
    expect(shouldOfferSupportPrompt('Lately I have felt hopeless about everything.')).toBe(true);
    expect(shouldOfferSupportPrompt("I can't go on like this.")).toBe(true);
    expect(shouldOfferSupportPrompt('I want to hurt myself.')).toBe(true);
  });

  test('does not match unrelated text or partial words', () => {
    expect(shouldOfferSupportPrompt('I had a difficult day at work.')).toBe(false);
    expect(shouldOfferSupportPrompt('The word hopelessly is in this sentence.')).toBe(false);
  });

  test('allows a false-positive prompt without describing it as a diagnosis', () => {
    expect(shouldOfferSupportPrompt("I'm dying for coffee.")).toBe(true);
    expect(SUPPORT_PROMPT_MESSAGE).toBe('That sounds like a hard time. Want to see some support options?');
    expect(SUPPORT_PROMPT_MESSAGE.toLowerCase()).not.toContain('diagnos');
    expect(SUPPORT_PROMPT_MESSAGE.toLowerCase()).not.toContain('crisis');
  });
});

describe('support country selection', () => {
  test('accepts each available selection and rejects missing or unknown values', () => {
    expect(parseSupportCountry('india')).toBe('india');
    expect(parseSupportCountry('us_canada')).toBe('us_canada');
    expect(parseSupportCountry('uk')).toBe('uk');
    expect(parseSupportCountry(null)).toBeNull();
    expect(parseSupportCountry('australia')).toBeNull();
  });

  test('returns helplines for the selected country', () => {
    expect(getSupportCountry('india').lines[0].number).toBe('14416');
    expect(getSupportCountry('us_canada').lines[0].number).toBe('988');
    expect(getSupportCountry('uk').lines[0].number).toBe('116 123');
  });
});
