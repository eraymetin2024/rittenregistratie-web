// Rekenwerk voor het beheerpaneel. Geen netwerk en geen DOM: alles hier is een
// functie van gegevens naar een uitkomst, zodat het los te testen is.
//
// De database bewaart feiten (wanneer gekocht, wanneer loopt het af, wanneer
// opgezegd). Of een abonnement "actief" is hangt af van de dag waarop je kijkt,
// dus dat rekenen we hier uit en slaan we nergens op.

export interface Abonnement {
  id: string;
  klant_id: string;
  klant_ids: string[];
  user_id: string | null;
  email: string | null;
  product: string;
  plan: string | null;
  periode: string | null;
  periode_type: string | null;
  store: string | null;
  sandbox: boolean;
  land: string | null;
  gestart_op: string | null;
  periode_start: string | null;
  verloopt_op: string | null;
  opgezegd_op: string | null;
  opzegreden: string | null;
  betaalprobleem_op: string | null;
  respijt_tot: string | null;
  terugbetaald_op: string | null;
  laatste_prijs: number | null;
  valuta: string | null;
  laatste_prijs_usd: number | null;
  store_transactie: string | null;
  beheer_url: string | null;
  bron: string;
  laatste_event: string | null;
  laatste_event_op: string | null;
  status_op: string | null;
  gesynchroniseerd_op: string | null;
  aangemaakt_op: string;
  bijgewerkt_op: string;
}

export interface RcEvent {
  id: string;
  type: string;
  event_op: string;
  klant_id: string | null;
  product: string | null;
  plan: string | null;
  periode_type: string | null;
  store: string | null;
  sandbox: boolean;
  land: string | null;
  valuta: string | null;
  prijs: number | null;
  prijs_usd: number | null;
  btw_deel: number | null;
  commissie_deel: number | null;
  reden: string | null;
  proef_conversie: boolean | null;
  vernieuwing_nr: number | null;
  gekocht_op: string | null;
  verloopt_op: string | null;
  abonnement_id: string | null;
}

export interface Maandcijfer {
  maand: string;
  valuta: string;
  bruto: number | null;
  na_btw: number | null;
  netto: number | null;
  bijgewerkt_op: string;
}

export type Status =
  | 'actief'
  | 'proef'
  | 'opgezegd'
  | 'betaalprobleem'
  | 'verlopen'
  | 'terugbetaald'
  | 'eenmalig'
  | 'cadeau';

/// Turks: het paneel is voor de eigenaar.
export const STATUS_NAAM: Record<Status, string> = {
  actief: 'Aktif',
  proef: 'Deneme',
  opgezegd: 'İptal edildi',
  betaalprobleem: 'Ödeme sorunu',
  verlopen: 'Süresi doldu',
  terugbetaald: 'İade edildi',
  eenmalig: 'Tek seferlik',
  cadeau: 'Hediye',
};

const ms = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isFinite(t) ? t : null;
};

/// De stand van een abonnement op een gegeven moment.
export function statusVan(a: Abonnement, nu: Date): Status {
  const t = nu.getTime();
  if (a.terugbetaald_op) return 'terugbetaald';
  const eind = ms(a.verloopt_op);
  if (a.periode === 'eenmalig' || (eind === null && a.gestart_op !== null)) {
    return a.store === 'promotional' ? 'cadeau' : 'eenmalig';
  }
  const respijt = ms(a.respijt_tot);
  const loopt = (eind !== null && eind > t) || (respijt !== null && respijt > t);
  if (!loopt) return 'verlopen';
  if (a.store === 'promotional') return 'cadeau';
  if (a.betaalprobleem_op) return 'betaalprobleem';
  if (a.periode_type === 'trial') return 'proef';
  if (a.opgezegd_op) return 'opgezegd';
  return 'actief';
}

/// Betaalt deze klant op dit moment? Een opgezegd abonnement telt mee tot het
/// afloopt: de lopende periode is betaald.
export function betaalt(s: Status): boolean {
  return s === 'actief' || s === 'opgezegd' || s === 'betaalprobleem';
}

/// Wordt er aan het eind van de periode opnieuw afgeschreven?
export function verlengt(a: Abonnement, nu: Date): boolean {
  const s = statusVan(a, nu);
  return (s === 'actief' || s === 'proef') && !a.opgezegd_op;
}

/// De einddatum is voorbij, er is niet opgezegd, en we hebben daarna niets meer
/// gehoord. Dan is het abonnement waarschijnlijk gewoon verlengd en lopen onze
/// gegevens achter. Het paneel vraagt deze klanten opnieuw op.
export function verouderd(a: Abonnement, nu: Date): boolean {
  const eind = ms(a.verloopt_op);
  if (eind === null || eind > nu.getTime()) return false;
  if (a.opgezegd_op || a.terugbetaald_op || a.periode === 'eenmalig') return false;
  if (a.laatste_event === 'EXPIRATION') return false;
  const gezien = ms(a.status_op);
  return gezien === null || gezien < eind;
}

export interface Rekenkader {
  /// Hoeveel euro een dollar waard is, afgeleid uit echte betalingen. Null als
  /// er nog geen betaling in euro's is binnengekomen.
  eurPerUsd: number | null;
  /// Prijzen uit de winkel, voor abonnementen waarvan we de betaalde prijs niet kennen.
  standaard: Record<string, number>;
}

/// Wisselkoers uit de berichten zelf: elke betaling in euro's draagt ook het
/// bedrag in dollars. De middelste waarde, zodat een enkele uitschieter niets doet.
export function eurPerUsd(events: RcEvent[]): number | null {
  const koersen = events
    .filter((e) => e.valuta === 'EUR' && (e.prijs ?? 0) > 0 && (e.prijs_usd ?? 0) > 0)
    .map((e) => (e.prijs as number) / (e.prijs_usd as number))
    .sort((a, b) => a - b);
  if (koersen.length === 0) return null;
  return koersen[Math.floor(koersen.length / 2)];
}

/// Wat deze klant per periode betaalt, in euro's. `geschat` is waar als het
/// bedrag niet uit een echte betaling in euro's komt.
export function prijsEur(a: Abonnement, k: Rekenkader): { bedrag: number | null; geschat: boolean } {
  if ((a.laatste_prijs ?? 0) > 0 && a.valuta === 'EUR') {
    return { bedrag: a.laatste_prijs as number, geschat: false };
  }
  if ((a.laatste_prijs_usd ?? 0) > 0 && k.eurPerUsd) {
    return { bedrag: (a.laatste_prijs_usd as number) * k.eurPerUsd, geschat: true };
  }
  const st = a.periode ? k.standaard[a.periode] : undefined;
  return { bedrag: st ?? null, geschat: true };
}

const PER_MAAND: Record<string, number> = { maand: 1, jaar: 1 / 12, week: 52 / 12 };

export interface Kern {
  status: Record<Status, number>;
  betalend: number;
  betalendMaand: number;
  betalendJaar: number;
  mrr: number;
  mrrGeschat: boolean;
  nieuw30: number;
  opgezegd30: number;
  verlopen30: number;
  landen: [string, number][];
}

export function kern(abos: Abonnement[], nu: Date, k: Rekenkader): Kern {
  const status = {
    actief: 0, proef: 0, opgezegd: 0, betaalprobleem: 0,
    verlopen: 0, terugbetaald: 0, eenmalig: 0, cadeau: 0,
  } as Record<Status, number>;
  const dertig = nu.getTime() - 30 * 86400000;
  const landen = new Map<string, number>();
  const uit: Kern = {
    status, betalend: 0, betalendMaand: 0, betalendJaar: 0, mrr: 0, mrrGeschat: false,
    nieuw30: 0, opgezegd30: 0, verlopen30: 0, landen: [],
  };
  for (const a of abos) {
    if (a.sandbox) continue;
    const s = statusVan(a, nu);
    status[s]++;
    if (betaalt(s)) {
      uit.betalend++;
      if (a.periode === 'jaar') uit.betalendJaar++;
      if (a.periode === 'maand') uit.betalendMaand++;
      const p = prijsEur(a, k);
      const factor = a.periode ? PER_MAAND[a.periode] : undefined;
      if (p.bedrag !== null && factor !== undefined) {
        uit.mrr += p.bedrag * factor;
        if (p.geschat) uit.mrrGeschat = true;
      }
      const land = a.land ?? '?';
      landen.set(land, (landen.get(land) ?? 0) + 1);
    }
    if (s !== 'cadeau' && (ms(a.gestart_op) ?? 0) > dertig) uit.nieuw30++;
    if ((ms(a.opgezegd_op) ?? 0) > dertig) uit.opgezegd30++;
    if (s === 'verlopen' && (ms(a.verloopt_op) ?? 0) > dertig) uit.verlopen30++;
  }
  uit.landen = [...landen.entries()].sort((a, b) => b[1] - a[1]);
  return uit;
}

export interface NettoFactor {
  factor: number;
  bron: 'revenuecat' | 'berichten' | 'aanname';
}

/// Welk deel van wat de klant betaalt houden wij over, na btw en de commissie
/// van Google. Bij voorkeur gemeten: eerst uit de maandcijfers van RevenueCat,
/// anders uit de losse betalingen. Pas als er niets te meten valt de aanname
/// voor Nederland: 21% btw in de prijs en 15% commissie over de rest.
export function nettoFactor(cijfers: Maandcijfer[], events: RcEvent[], nu: Date): NettoFactor {
  const dezeMaand = maandSleutel(nu);
  const afgesloten = cijfers
    .filter((c) => c.maand.slice(0, 7) < dezeMaand && (c.bruto ?? 0) > 0 && c.netto !== null)
    .sort((a, b) => (a.maand < b.maand ? 1 : -1));
  const meting = afgesloten[0] ?? cijfers.find((c) => (c.bruto ?? 0) > 0 && c.netto !== null);
  if (meting) {
    return { factor: (meting.netto as number) / (meting.bruto as number), bron: 'revenuecat' };
  }
  const delen = events.filter((e) => (e.prijs ?? 0) > 0 && e.btw_deel !== null && e.commissie_deel !== null);
  if (delen.length > 0) {
    const som = delen.reduce((t, e) => t + (1 - (e.btw_deel as number) - (e.commissie_deel as number)), 0);
    return { factor: som / delen.length, bron: 'berichten' };
  }
  return { factor: (1 / 1.21) * 0.85, bron: 'aanname' };
}

/// "2026-12" in de tijd van de kijker. Afschrijvingen horen bij de maand
/// waarin ze voor ons vallen, niet bij de maand in UTC.
export function maandSleutel(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function plusPeriode(d: Date, periode: string, n: number): Date | null {
  const uit = new Date(d.getTime());
  if (periode === 'week') {
    uit.setDate(uit.getDate() + 7 * n);
    return uit;
  }
  const maanden = periode === 'jaar' ? 12 * n : periode === 'maand' ? n : null;
  if (maanden === null) return null;
  // 31 januari plus een maand is 28 februari, niet 3 maart.
  const dag = uit.getDate();
  uit.setDate(1);
  uit.setMonth(uit.getMonth() + maanden);
  const laatste = new Date(uit.getFullYear(), uit.getMonth() + 1, 0).getDate();
  uit.setDate(Math.min(dag, laatste));
  return uit;
}

export interface Afschrijving {
  abonnement: Abonnement;
  datum: Date;
  bedrag: number;
  geschat: boolean;
  /// Eerste betaling na een proefperiode: komt alleen als de klant blijft.
  proef: boolean;
}

/// Alle afschrijvingen die we tot en met de horizon verwachten, op datum.
/// Alleen abonnementen die verlengen: wie heeft opgezegd of een betaalprobleem
/// heeft, telt niet mee.
export function afschrijvingen(abos: Abonnement[], nu: Date, tot: Date, k: Rekenkader): Afschrijving[] {
  const uit: Afschrijving[] = [];
  for (const a of abos) {
    if (a.sandbox || !a.periode || !a.verloopt_op || !verlengt(a, nu)) continue;
    const p = prijsEur(a, k);
    if (p.bedrag === null) continue;
    const proef = statusVan(a, nu) === 'proef';
    const eerste = new Date(a.verloopt_op);
    for (let n = 0; n < 600; n++) {
      const datum = plusPeriode(eerste, a.periode, n);
      if (!datum || datum.getTime() > tot.getTime()) break;
      if (datum.getTime() < nu.getTime()) continue;
      uit.push({ abonnement: a, datum, bedrag: p.bedrag, geschat: p.geschat, proef });
    }
  }
  return uit.sort((a, b) => a.datum.getTime() - b.datum.getTime());
}

export interface MaandVerwachting {
  maand: string;
  aantal: number;
  bruto: number;
  proefAantal: number;
  proefBruto: number;
  geschat: boolean;
}

/// De verwachte afschrijvingen opgeteld per maand, voor de komende `maanden`
/// maanden te beginnen bij de lopende. Proefperiodes staan apart: die omzet is
/// er pas als de klant na de proef blijft.
export function verwachting(abos: Abonnement[], nu: Date, maanden: number, k: Rekenkader): MaandVerwachting[] {
  const tot = new Date(nu.getFullYear(), nu.getMonth() + maanden, 0, 23, 59, 59);
  const per = new Map<string, MaandVerwachting>();
  for (let i = 0; i < maanden; i++) {
    const m = maandSleutel(new Date(nu.getFullYear(), nu.getMonth() + i, 1));
    per.set(m, { maand: m, aantal: 0, bruto: 0, proefAantal: 0, proefBruto: 0, geschat: false });
  }
  for (const x of afschrijvingen(abos, nu, tot, k)) {
    const rij = per.get(maandSleutel(x.datum));
    if (!rij) continue;
    if (x.proef) {
      rij.proefAantal++;
      rij.proefBruto += x.bedrag;
    } else {
      rij.aantal++;
      rij.bruto += x.bedrag;
    }
    if (x.geschat) rij.geschat = true;
  }
  return [...per.values()];
}

export interface MaandOmzet {
  maand: string;
  betalingen: number;
  terugbetalingen: number;
  bruto: number;
  terug: number;
  /// Netto volgens de losse berichten; null als het aandeel bij een betaling ontbrak.
  netto: number | null;
}

/// Omzet per maand, opgeteld uit de losse betalingen. Dit is de aanvulling op
/// de maandcijfers van RevenueCat: daar staan de bedragen, hier de aantallen.
export function omzetUitBerichten(events: RcEvent[], k: Rekenkader): Map<string, MaandOmzet> {
  const per = new Map<string, MaandOmzet>();
  for (const e of events) {
    if (e.sandbox || e.prijs === null || e.prijs === 0) continue;
    let bedrag: number | null = null;
    if (e.valuta === 'EUR') bedrag = e.prijs;
    else if (e.prijs_usd !== null && k.eurPerUsd) bedrag = e.prijs_usd * k.eurPerUsd;
    if (bedrag === null) continue;
    const m = maandSleutel(new Date(e.event_op));
    const rij = per.get(m) ?? { maand: m, betalingen: 0, terugbetalingen: 0, bruto: 0, terug: 0, netto: 0 };
    if (bedrag > 0) {
      rij.betalingen++;
      rij.bruto += bedrag;
    } else {
      rij.terugbetalingen++;
      rij.terug += bedrag;
    }
    if (e.btw_deel !== null && e.commissie_deel !== null && rij.netto !== null) {
      rij.netto += bedrag * (1 - e.btw_deel - e.commissie_deel);
    } else {
      rij.netto = null;
    }
    per.set(m, rij);
  }
  return per;
}

export interface Uitbetaling {
  /// De maand waarover wordt uitbetaald, "2026-11".
  over: string;
  /// Rond deze dag staat het op de rekening.
  rond: Date;
  netto: number | null;
  /// De maand is nog niet voorbij; het bedrag loopt nog op.
  lopend: boolean;
}

/// Google betaalt de opbrengst van een maand uit in de maand erna, meestal
/// rond de vijftiende. Geeft de uitbetaling over de vorige maand en die over
/// de lopende maand.
export function uitbetalingen(cijfers: Maandcijfer[], nu: Date): Uitbetaling[] {
  const netto = (m: string) => cijfers.find((c) => c.maand.slice(0, 7) === m)?.netto ?? null;
  const vorige = maandSleutel(new Date(nu.getFullYear(), nu.getMonth() - 1, 1));
  const deze = maandSleutel(nu);
  return [
    { over: vorige, rond: new Date(nu.getFullYear(), nu.getMonth(), 15), netto: netto(vorige), lopend: false },
    { over: deze, rond: new Date(nu.getFullYear(), nu.getMonth() + 1, 15), netto: netto(deze), lopend: true },
  ];
}

/// Welke maanden moeten we bij RevenueCat (opnieuw) opvragen. De lopende maand
/// verandert elk uur, de vorige nog af en toe (terugbetalingen), oudere maanden
/// staan vast en halen we alleen op als ze ontbreken.
export function teVerversen(cijfers: Maandcijfer[], nu: Date, terug = 12): string[] {
  const uit: string[] = [];
  const bekend = new Map(cijfers.map((c) => [c.maand.slice(0, 7), ms(c.bijgewerkt_op) ?? 0]));
  for (let i = 0; i < terug; i++) {
    const m = maandSleutel(new Date(nu.getFullYear(), nu.getMonth() - i, 1));
    const sinds = bekend.get(m);
    const leeftijd = sinds === undefined ? Infinity : nu.getTime() - sinds;
    const grens = i === 0 ? 3600000 : i === 1 ? 86400000 : Infinity;
    if (sinds === undefined || leeftijd > grens) uit.push(m);
  }
  return uit;
}
