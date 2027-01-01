// Pseudo-eindheffing fossiele personenauto's, zoals de Belastingdienst haar beschrijft in de
// Nieuwsbrief Loonheffingen 2027, uitgave 3 (24 december 2026), onderwerp 2.
// Alleen rekenen, geen scherm: zo zijn de voorbeelden van de Belastingdienst na te rekenen
// met `npm test`.

export const JAAR = 2027;
export const TARIEF = 0.12;
/** Tot en met dit aantal kalenderdagen in een maand geldt de heffing die maand niet. */
export const DAGEN_GRENS = 14;

export const DAGEN_IN_MAAND = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MAANDEN = [
  'januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december',
];

export const MAANDEN_KORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

export interface Invoer {
  brandstof: 'fossiel' | 'elektrisch';
  soort: 'personenauto' | 'bestelauto';
  gebruik: 'prive' | 'zakelijk' | 'onbekend';
  /** Stond de auto al voor 2027 bij deze werkgever ter beschikking van een werknemer? */
  voor2027: 'ja' | 'nee' | 'onbekend';
  situatie: 'geen' | 'lesauto' | 'demo';
  /** Cataloguswaarde, of de waarde in het economische verkeer bij een auto ouder dan 25 jaar. */
  waarde: number;
  /** Kalenderdagen per maand waarop de auto ter beschikking stond, januari eerst. */
  dagen: number[];
}

export type Reden = 'elektrisch' | 'bestelauto' | 'zakelijk' | 'lesauto' | 'demo' | 'overgangsrecht';

export interface Uitkomst {
  /** Waarom de heffing voor deze auto niet geldt, of null. */
  reden: Reden | null;
  jaarbedrag: number;
  maandbedrag: number;
  maanden: { dagen: number; telt: boolean }[];
  aantalMaanden: number;
  /** Heffing over het jaar op basis van de dagen, zonder te letten op `reden`. */
  zonderUitzondering: number;
  totaal: number;
}

const centen = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function redenVan(i: Invoer): Reden | null {
  if (i.brandstof === 'elektrisch') return 'elektrisch';
  if (i.soort === 'bestelauto') return 'bestelauto';
  if (i.gebruik === 'zakelijk') return 'zakelijk';
  if (i.situatie !== 'geen') return i.situatie;
  if (i.voor2027 === 'ja') return 'overgangsrecht';
  return null;
}

export function bereken(i: Invoer): Uitkomst {
  const waarde = Number.isFinite(i.waarde) ? Math.max(0, i.waarde) : 0;
  const maanden = DAGEN_IN_MAAND.map((max, m) => {
    const dagen = Math.min(max, Math.max(0, Math.ceil(Number(i.dagen[m]) || 0)));
    return { dagen, telt: dagen > DAGEN_GRENS };
  });
  const aantalMaanden = maanden.filter((m) => m.telt).length;
  const jaar = waarde * TARIEF;
  const zonderUitzondering = centen((jaar * aantalMaanden) / 12);
  const reden = redenVan(i);
  return {
    reden,
    jaarbedrag: centen(jaar),
    maandbedrag: centen(jaar / 12),
    maanden,
    aantalMaanden,
    zonderUitzondering,
    totaal: reden ? 0 : zonderUitzondering,
  };
}

/**
 * Kalenderdagen per maand in 2027 voor een periode, begin- en einddag meegeteld
 * (een deel van een dag is een hele dag). Datums als jjjj-mm-dd. Null als de periode niet klopt.
 */
export function dagenUitPeriode(van: string, tot: string): number[] | null {
  const dag = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN);
  const a = dag(van);
  const b = dag(tot);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  const DAG = 86_400_000;
  return DAGEN_IN_MAAND.map((lengte, m) => {
    const eerste = Date.UTC(JAAR, m, 1);
    const laatste = Date.UTC(JAAR, m, lengte);
    return Math.max(0, Math.round((Math.min(b, laatste) - Math.max(a, eerste)) / DAG) + 1);
  });
}

// ---------------------------------------------------------------------------
// Open data van de RDW
// ---------------------------------------------------------------------------

export interface RdwGegevens {
  brandstof: Invoer['brandstof'] | null;
  soort: Invoer['soort'] | null;
  catalogusprijs: number | null;
  /** Ouder dan 25 jaar op 1 januari 2027; null als de datum ontbreekt of de grens in 2027 valt. */
  ouder25: boolean | null;
}

const FOSSIEL = ['benzine', 'diesel', 'lpg', 'cng', 'lng'];

export function leesRdw(
  auto: { europese_voertuigcategorie?: string; catalogusprijs?: string; datum_eerste_toelating?: string },
  brandstoffen: { brandstof_omschrijving?: string }[],
): RdwGegevens {
  const soorten = brandstoffen.map((b) => (b.brandstof_omschrijving ?? '').toLowerCase());
  const klasse = (auto.europese_voertuigcategorie ?? '').toUpperCase();
  const d = auto.datum_eerste_toelating ?? '';
  let ouder25: boolean | null = null;
  if (/^\d{8}$/.test(d)) {
    const jarig = `${Number(d.slice(0, 4)) + 25}${d.slice(4)}`;
    if (jarig < `${JAAR}0101`) ouder25 = true;
    else if (jarig > `${JAAR}1231`) ouder25 = false;
  }
  return {
    brandstof: soorten.some((s) => FOSSIEL.includes(s))
      ? 'fossiel'
      : soorten.length && soorten.every((s) => s === 'elektriciteit') ? 'elektrisch' : null,
    soort: klasse.startsWith('M1') ? 'personenauto' : klasse.startsWith('N1') ? 'bestelauto' : null,
    catalogusprijs: Number(auto.catalogusprijs) > 0 ? Number(auto.catalogusprijs) : null,
    ouder25,
  };
}
