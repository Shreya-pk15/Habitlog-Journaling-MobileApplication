import supportData from '../data/support-helplines.json';

export const SUPPORT_COUNTRIES = [
  { value: 'india', label: supportData.countries.india.label },
  { value: 'us_canada', label: supportData.countries.us_canada.label },
  { value: 'uk', label: supportData.countries.uk.label },
] as const;

export type SupportCountry = (typeof SUPPORT_COUNTRIES)[number]['value'];

export const SUPPORT_PROMPT_MESSAGE = 'That sounds like a hard time. Want to see some support options?';

const SUPPORT_PROMPT_TERMS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'kill myself',
  'hurt myself',
  'hopeless',
  "can't go on",
  'cannot go on',
  'want to die',
  'wish i were dead',
  'dying',
];

export function parseSupportCountry(value: string | null): SupportCountry | null {
  if (value === 'india' || value === 'us_canada' || value === 'uk') return value;
  return null;
}

export function getSupportCountry(country: SupportCountry) {
  return supportData.countries[country];
}

export function shouldOfferSupportPrompt(text: string): boolean {
  const normalizedText = text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'-]+/g, ' ')
    .replace(/[\s-]+/g, ' ')
    .trim();
  const searchableText = ` ${normalizedText} `;

  return SUPPORT_PROMPT_TERMS.some((term) => {
    const normalizedTerm = term.replace(/[\s-]+/g, ' ');
    return searchableText.includes(` ${normalizedTerm} `);
  });
}
