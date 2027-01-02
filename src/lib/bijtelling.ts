// Bijtelling voor privégebruik van een auto van de zaak in 2027. Alleen rekenen, geen scherm:
// zo zijn de voorbeelden na te rekenen met `npm test`. Dezelfde regels als in de app
// (lib/core/bijtelling.dart), maar hier per maand, omdat het percentage van een elektrische
// auto halverwege het jaar kan wisselen.

export const JAAR = 2027;
export const TARIEF = 0.22;
/** Auto's op fossiele brandstof die voor 2017 voor het eerst zijn toegelaten. */
export const TARIEF_VOOR_2017 = 0.25;
export const TARIEF_YOUNGTIMER = 0.35;
export const YOUNGTIMER_LEEFTIJD = 17;

/** Volledig elektrisch: laag percentage en de grens waartoe het geldt, per jaar van eerste toelating. */
export const ELEKTRISCH: Record<number, [number, number]> = {
  2022: [0.16, 35000],
  2023: [0.16, 30000],
  2024: [0.16, 30000],
  2025: [0.17, 30000],
  2026: [0.18, 30000],
  2027: [0.2, 30000],
};

export interface Invoer {
  brandstof: 'fossiel' | 'elektrisch';
  /** Eerste toelating: jaar, en maand van 1 tot en met 12. */
  jaar: number;
  maand: number;
  /** Cataloguswaarde, of bij een youngtimer de waarde in het economisch verkeer. */
  waarde: number;
}

/** Waarom we geen bedrag noemen: er lopen twee regels door elkaar, of er geldt overgangsrecht. */
export type GeenBedrag = 'wordt-youngtimer' | 'oud-elektrisch';

export interface Uitkomst {
  geenBedrag: GeenBedrag | null;
  youngtimer: boolean;
  /** Bijtelling per maand, januari eerst. Nul voor maanden voordat de auto er was. */
  maanden: number[];
  totaal: number;
  /** Eerste maand (1 tot 12) waarin na 60 maanden het percentage van 2027 geldt, of null. */
  wisselt: number | null;
}

const elektrisch = (waarde: number, [laag, grens]: [number, number]) =>
  Math.min(waarde, grens) * laag + Math.max(0, waarde - grens) * TARIEF;

export const isYoungtimer = (jaar: number) => JAAR - jaar > YOUNGTIMER_LEEFTIJD;

export function bereken({ brandstof, jaar, maand, waarde }: Invoer): Uitkomst {
  const youngtimer = isYoungtimer(jaar);
  const leeg = { youngtimer, maanden: Array(12).fill(0), totaal: 0, wisselt: null };
  if (JAAR - jaar === YOUNGTIMER_LEEFTIJD) return { ...leeg, geenBedrag: 'wordt-youngtimer' };
  if (!youngtimer && brandstof === 'elektrisch' && jaar < 2017) return { ...leeg, geenBedrag: 'oud-elektrisch' };

  // Het percentage van de eerste toelating blijft 60 maanden staan, geteld vanaf de maand erna.
  const laatsteMaand = (jaar + 5 - JAAR) * 12 + maand;
  const perJaar = (m: number) => {
    if (youngtimer) return waarde * TARIEF_YOUNGTIMER;
    if (brandstof === 'fossiel') return waarde * (jaar < 2017 ? TARIEF_VOOR_2017 : TARIEF);
    return elektrisch(waarde, ELEKTRISCH[m <= laatsteMaand ? jaar : JAAR] ?? ELEKTRISCH[JAAR]);
  };
  const eerste = jaar === JAAR ? maand : 1;
  const maanden = Array.from({ length: 12 }, (_, i) => (i + 1 < eerste ? 0 : perJaar(i + 1) / 12));
  return {
    geenBedrag: null,
    youngtimer,
    maanden,
    totaal: maanden.reduce((a, b) => a + b, 0),
    wisselt: brandstof === 'elektrisch' && laatsteMaand >= 1 && laatsteMaand < 12 ? laatsteMaand + 1 : null,
  };
}
