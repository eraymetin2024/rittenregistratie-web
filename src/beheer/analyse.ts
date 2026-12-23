// Analyse voor het beheerpaneel: wat er gebeurd is, hoe hard het groeit en
// waar het bij deze koers op uitkomt. Net als reken.ts zonder netwerk en zonder
// DOM, zodat het los te testen is.
//
// Twee soorten getallen lopen hier door elkaar en het paneel moet ze uit
// elkaar houden: gemeten (uit de eigen abonnementen) en aangenomen (een
// gangbare waarde, omdat er nog te weinig te meten valt). Elke maat draagt
// daarom `gemeten` en het aantal waarop hij berust.
//
// De teksten van de waarnemingen zijn Turks: het paneel is voor de eigenaar.

import type { Abonnement, Maandcijfer, Rekenkader } from './reken';
import { betaalt, maandSleutel, prijsEur, statusVan } from './reken';

export interface Gebruiker {
  id: string;
  email: string | null;
  aangemaakt_op: string;
  laatst_ingelogd: string | null;
  bevestigd: boolean;
  aanmelding: string | null;
  voertuigen: number;
  ritten: number;
  ritten_7d: number;
  ritten_30d: number;
  ritten_auto: number;
  km: number;
  eerste_rit: string | null;
  laatste_rit: string | null;
  kosten: number;
  laatst_actief: string | null;
  tickets: number;
}

/// Wat admin_analyse() teruggeeft: optellingen over alle ritten.
export interface Gebruiksanalyse {
  gemaakt_op: string;
  maanden: { maand: string; ritten: number; ritten_auto: number; rijders: number; km: number }[];
  karakter_90d: Record<string, number>;
  brandstof: Record<string, number>;
  merken: { merk: string; aantal: number }[];
}

const DAG = 86400000;
const ms = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isFinite(t) ? t : null;
};
const klem = (x: number, laag: number, hoog: number) => Math.min(hoog, Math.max(laag, x));

/// Heeft deze klant ooit betaald? Een proefperiode die nooit betaald werd,
/// een cadeau en een testaankoop tellen niet als verkoop.
export function ooitBetaald(a: Abonnement): boolean {
  return !a.sandbox && a.store !== 'promotional' && a.periode_type !== 'trial' && a.periode_type !== 'promotional';
}

/// Wanneer hield de klant op met betalen. Null: loopt nog (of is eenmalig).
export function eindVan(a: Abonnement, nu: Date): number | null {
  const terug = ms(a.terugbetaald_op);
  if (terug !== null) return terug;
  if (a.periode === 'eenmalig') return null;
  const eind = ms(a.verloopt_op);
  if (eind === null) return null;
  const tot = Math.max(eind, ms(a.respijt_tot) ?? 0);
  return tot <= nu.getTime() ? eind : null;
}

// ---------------------------------------------------------------------------
// Wat er gebeurd is
// ---------------------------------------------------------------------------

export interface MaandStand {
  maand: string;
  /// Nieuwe betalende abonnementen (begonnen in deze maand).
  nieuw: number;
  /// Begonnen met een proefperiode en (nog) niet betaald.
  proef: number;
  /// Gestopt met betalen in deze maand.
  verloren: number;
  /// Automatisch verlengen uitgezet in deze maand.
  opgezegd: number;
  /// Betalend aan het begin en aan het eind van de maand.
  actiefBegin: number;
  actiefEind: number;
  /// De maand is nog bezig.
  lopend: boolean;
}

/// De laatste `n` maanden, de lopende als laatste. Met `periode` alleen de
/// maand- of alleen de jaarabonnementen.
///
/// Een rij bewaart alleen de huidige stand van een abonnement, niet zijn
/// geschiedenis. Wat we terugrekenen is daarom: wanneer begon het, en wanneer
/// hield het op. Een abonnement dat ooit stopte en later opnieuw begon telt als
/// een doorlopend abonnement.
export function geschiedenis(abos: Abonnement[], nu: Date, n = 12, periode?: 'maand' | 'jaar'): MaandStand[] {
  const rijen = abos.filter((a) => !a.sandbox && a.store !== 'promotional' && (!periode || a.periode === periode));
  const uit: MaandStand[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const begin = new Date(nu.getFullYear(), nu.getMonth() - i, 1).getTime();
    const eind = i === 0 ? nu.getTime() : new Date(nu.getFullYear(), nu.getMonth() - i + 1, 1).getTime();
    const stand: MaandStand = {
      maand: maandSleutel(new Date(begin)), nieuw: 0, proef: 0, verloren: 0, opgezegd: 0,
      actiefBegin: 0, actiefEind: 0, lopend: i === 0,
    };
    for (const a of rijen) {
      const start = ms(a.gestart_op);
      const binnen = (t: number | null) => t !== null && t >= begin && t < eind;
      if (!ooitBetaald(a)) {
        if (binnen(start)) stand.proef++;
        continue;
      }
      if (start === null) continue;
      const stop = eindVan(a, nu);
      if (binnen(start)) stand.nieuw++;
      if (binnen(stop)) stand.verloren++;
      if (binnen(ms(a.opgezegd_op))) stand.opgezegd++;
      if (start < begin && (stop === null || stop >= begin)) stand.actiefBegin++;
      if (start < eind && (stop === null || stop >= eind)) stand.actiefEind++;
    }
    uit.push(stand);
  }
  return uit;
}

// ---------------------------------------------------------------------------
// Maten
// ---------------------------------------------------------------------------

export interface Maat {
  waarde: number;
  /// Uit de eigen cijfers. Onwaar: er was te weinig om te meten, dit is een
  /// gangbare waarde voor dit soort apps.
  gemeten: boolean;
  /// Het aantal waarop de meting berust.
  basis: number;
}

/// Deel van de maandabonnementen dat per maand stopt, over de laatste drie
/// afgesloten maanden.
export function churnMaand(abos: Abonnement[], nu: Date): Maat {
  const m = geschiedenis(abos, nu, 4, 'maand').slice(0, 3);
  const begin = m.reduce((t, x) => t + x.actiefBegin, 0);
  const weg = m.reduce((t, x) => t + x.verloren, 0);
  if (begin < 10) return { waarde: 0.12, gemeten: false, basis: begin };
  return { waarde: klem(weg / begin, 0.01, 0.6), gemeten: true, basis: begin };
}

/// Deel van de jaarabonnementen dat na een jaar verlengt.
export function verlengJaar(abos: Abonnement[], nu: Date): Maat {
  let toe = 0;
  let verlengd = 0;
  for (const a of abos) {
    if (!ooitBetaald(a) || a.periode !== 'jaar') continue;
    const start = ms(a.gestart_op);
    if (start === null || start > nu.getTime() - 366 * DAG) continue;
    const stop = eindVan(a, nu);
    // Binnen een maand terugbetaald is geen keuze over verlengen.
    if (stop !== null && stop - start < 30 * DAG) continue;
    toe++;
    if (stop === null || stop - start > 380 * DAG) verlengd++;
  }
  if (toe < 5) return { waarde: 0.6, gemeten: false, basis: toe };
  return { waarde: klem(verlengd / toe, 0.05, 0.98), gemeten: true, basis: toe };
}

/// Deel van de proefperiodes dat een betaald abonnement werd. We weten van een
/// betalend abonnement niet of het met een proef begon; de app biedt elke
/// nieuwe klant een proef aan, dus we tellen elk betaald abonnement als een
/// geslaagde proef. Daarmee is dit een schatting.
export function proefConversie(abos: Abonnement[], nu: Date): Maat {
  let betaald = 0;
  let afgehaakt = 0;
  const grens = nu.getTime() - 8 * DAG;
  for (const a of abos) {
    if (a.sandbox || a.store === 'promotional') continue;
    const start = ms(a.gestart_op);
    if (start === null || start > grens) continue;
    if (ooitBetaald(a)) betaald++;
    else if (statusVan(a, nu) === 'verlopen') afgehaakt++;
  }
  const n = betaald + afgehaakt;
  if (n < 10) return { waarde: 0.4, gemeten: false, basis: n };
  return { waarde: betaald / n, gemeten: true, basis: n };
}

/// Welk deel van de nieuwe klanten kiest het jaarabonnement (laatste 90 dagen,
/// anders de verdeling van wie nu betaalt).
export function aandeelJaar(abos: Abonnement[], nu: Date): Maat {
  const tel = (rijen: Abonnement[]) => {
    const jaar = rijen.filter((a) => a.periode === 'jaar').length;
    const maand = rijen.filter((a) => a.periode === 'maand').length;
    return { jaar, n: jaar + maand };
  };
  const grens = nu.getTime() - 90 * DAG;
  const nieuw = tel(abos.filter((a) => ooitBetaald(a) && (ms(a.gestart_op) ?? 0) > grens));
  if (nieuw.n >= 5) return { waarde: nieuw.jaar / nieuw.n, gemeten: true, basis: nieuw.n };
  const nu_ = tel(abos.filter((a) => ooitBetaald(a) && betaalt(statusVan(a, nu))));
  if (nu_.n >= 5) return { waarde: nu_.jaar / nu_.n, gemeten: true, basis: nu_.n };
  return { waarde: 0.3, gemeten: false, basis: nu_.n };
}

/// Nieuwe betalende abonnementen per maand: het gemiddelde van de laatste
/// drie afgesloten maanden waarin al verkocht werd. Zonder afgesloten maand de
/// lopende maand, omgerekend naar een hele.
export function nieuwPerMaand(abos: Abonnement[], nu: Date): Maat {
  const g = geschiedenis(abos, nu, 13);
  const eerste = g.findIndex((x) => x.nieuw > 0 || x.actiefBegin > 0);
  if (eerste < 0) return { waarde: 0, gemeten: false, basis: 0 };
  const af = g.slice(Math.max(eerste, g.length - 4), g.length - 1);
  if (af.length > 0) {
    return { waarde: af.reduce((t, x) => t + x.nieuw, 0) / af.length, gemeten: true, basis: af.length };
  }
  const deel = Math.max(nu.getDate() / 30, 0.1);
  return { waarde: g[g.length - 1].nieuw / deel, gemeten: false, basis: 0 };
}

/// Groei van het aantal nieuwe abonnementen per maand: de laatste drie
/// afgesloten maanden tegenover de drie daarvoor.
export function groeiNieuw(abos: Abonnement[], nu: Date): Maat {
  const g = geschiedenis(abos, nu, 7).slice(0, 6);
  const oud = g.slice(0, 3).reduce((t, x) => t + x.nieuw, 0);
  const jong = g.slice(3).reduce((t, x) => t + x.nieuw, 0);
  if (oud < 3 || jong < 3) return { waarde: 0, gemeten: false, basis: oud + jong };
  return { waarde: klem(Math.cbrt(jong / oud) - 1, -0.1, 0.15), gemeten: true, basis: oud + jong };
}

// ---------------------------------------------------------------------------
// Vooruitkijken
// ---------------------------------------------------------------------------

export interface Startstand {
  /// Betalend en verlengt automatisch.
  maand: number;
  jaar: number;
  /// Jaarabonnementen die verlengen, per maand waarin dat gebeurt. Index 0 is
  /// de rest van de lopende maand, 1 de volgende maand, enzovoort.
  jaarVervalt: number[];
  /// Opgezegd of met een betaalprobleem, maar de betaalde periode loopt nog:
  /// per maand waarin die eindigt.
  aflopend: number[];
  /// Gemiddelde prijs die nu betaald wordt, in euro's.
  prijs: { maand: number; jaar: number };
}

export function startstand(abos: Abonnement[], nu: Date, k: Rekenkader, horizon = 36): Startstand {
  const uit: Startstand = {
    maand: 0, jaar: 0,
    jaarVervalt: new Array(horizon + 1).fill(0),
    aflopend: new Array(horizon + 1).fill(0),
    prijs: { maand: k.standaard.maand ?? 0, jaar: k.standaard.jaar ?? 0 },
  };
  const index = (s: string | null) => {
    const d = s ? new Date(s) : nu;
    const i = (d.getFullYear() - nu.getFullYear()) * 12 + d.getMonth() - nu.getMonth();
    return klem(i, 0, horizon);
  };
  const som = { maand: 0, jaar: 0 };
  const n = { maand: 0, jaar: 0 };
  for (const a of abos) {
    if (!ooitBetaald(a) || (a.periode !== 'maand' && a.periode !== 'jaar')) continue;
    const s = statusVan(a, nu);
    if (!betaalt(s)) continue;
    if (s === 'actief') {
      uit[a.periode]++;
      if (a.periode === 'jaar') uit.jaarVervalt[index(a.verloopt_op)]++;
    } else {
      uit.aflopend[index(a.verloopt_op)]++;
    }
    const p = prijsEur(a, k);
    if (p.bedrag !== null && !p.geschat) {
      som[a.periode] += p.bedrag;
      n[a.periode]++;
    }
  }
  if (n.maand >= 3) uit.prijs.maand = som.maand / n.maand;
  if (n.jaar >= 3) uit.prijs.jaar = som.jaar / n.jaar;
  return uit;
}

export interface Aannames {
  /// Nieuwe betalende abonnementen in de eerste maand.
  nieuw: number;
  /// Groei van dat aantal per maand (0,05 = vijf procent).
  groei: number;
  /// Deel van de nieuwe klanten dat het jaarabonnement kiest.
  aandeelJaar: number;
  /// Deel van de maandabonnementen dat per maand stopt.
  churn: number;
  /// Deel van de jaarabonnementen dat verlengt.
  verleng: number;
}

export interface ProjMaand {
  maand: string;
  nieuw: number;
  verloren: number;
  maandAbo: number;
  jaarAbo: number;
  /// Betalende abonnementen aan het eind van de maand.
  totaal: number;
  /// Wat klanten in deze maand betalen, en wat wij daarvan overhouden.
  bruto: number;
  netto: number;
  /// Terugkerende omzet per maand aan het eind (jaar telt voor een twaalfde).
  mrr: number;
}

/// Rekent maand voor maand door wat er gebeurt als de aannames blijven kloppen.
/// De eerste rij is de volgende kalendermaand. Verlengingen van jaarabonnementen
/// die nog in de lopende maand vallen, tellen bij die eerste maand.
export function projectie(st: Startstand, a: Aannames, factor: number, maanden: number, nu: Date): ProjMaand[] {
  const vervalt = [...st.jaarVervalt];
  while (vervalt.length < maanden + 14) vervalt.push(0);
  vervalt[1] += vervalt[0];
  let m = st.maand;
  let j = st.jaar;
  // Wie al heeft opgezegd betaalt niets meer, maar is nog abonnee tot het eind.
  let aflopend = st.aflopend.reduce((t, x) => t + x, 0) - (st.aflopend[0] ?? 0);
  const churn = klem(a.churn, 0, 1);
  const verleng = klem(a.verleng, 0, 1);
  const deelJaar = klem(a.aandeelJaar, 0, 1);
  const uit: ProjMaand[] = [];
  for (let t = 1; t <= maanden; t++) {
    const nieuw = Math.max(0, a.nieuw) * (1 + a.groei) ** (t - 1);
    const nieuwJaar = nieuw * deelJaar;
    const nieuwMaand = nieuw - nieuwJaar;

    const wegMaand = m * churn;
    const blijftMaand = m - wegMaand;
    m = blijftMaand + nieuwMaand;

    const toe = vervalt[t] ?? 0;
    const verlengd = toe * verleng;
    const wegJaar = toe - verlengd;
    j = j - wegJaar + nieuwJaar;
    // Wie nu verlengt of begint, is over twaalf maanden weer aan de beurt.
    vervalt[t + 12] = (vervalt[t + 12] ?? 0) + verlengd + nieuwJaar;

    const klaar = st.aflopend[t] ?? 0;
    aflopend = Math.max(0, aflopend - klaar);

    const bruto = (blijftMaand + nieuwMaand) * st.prijs.maand + (verlengd + nieuwJaar) * st.prijs.jaar;
    uit.push({
      maand: maandSleutel(new Date(nu.getFullYear(), nu.getMonth() + t, 1)),
      nieuw, verloren: wegMaand + wegJaar + klaar,
      maandAbo: m, jaarAbo: j, totaal: m + j + aflopend,
      bruto, netto: bruto * factor,
      mrr: m * st.prijs.maand + (j * st.prijs.jaar) / 12,
    });
  }
  return uit;
}

/// Over hoeveel maanden staat de teller op `doel`. Null: niet binnen `max`.
export function maandenTotDoel(st: Startstand, a: Aannames, doel: number, nu: Date, max = 120): number | null {
  const p = projectie(st, a, 1, max, nu);
  const i = p.findIndex((x) => x.totaal >= doel);
  return i < 0 ? null : i + 1;
}

/// Hoeveel nieuwe abonnementen per maand zijn nodig om `doel` te halen binnen
/// `maanden`, bij gelijkblijvende instroom.
export function nodigPerMaand(st: Startstand, a: Aannames, doel: number, maanden: number, nu: Date): number {
  let laag = 0;
  let hoog = Math.max(doel, 10);
  for (let i = 0; i < 40; i++) {
    const midden = (laag + hoog) / 2;
    const p = projectie(st, { ...a, nieuw: midden, groei: 0 }, 1, maanden, nu);
    if (p[p.length - 1].totaal >= doel) hoog = midden;
    else laag = midden;
  }
  return hoog;
}

/// Waar blijft de teller hangen als er elke maand evenveel bijkomt: instroom
/// en uitstroom zijn dan gelijk.
export function plafond(a: Aannames): number {
  const maand = a.churn > 0 ? (a.nieuw * (1 - a.aandeelJaar)) / a.churn : Infinity;
  const jaar = a.verleng < 1 ? (a.nieuw * a.aandeelJaar * 12) / (1 - a.verleng) : Infinity;
  return maand + jaar;
}

export type Scenario = 'temkinli' | 'mevcut' | 'iyimser';

export function scenario(basis: Aannames, s: Scenario): Aannames {
  if (s === 'temkinli') {
    return { ...basis, nieuw: basis.nieuw * 0.7, groei: Math.min(basis.groei, 0), churn: klem(basis.churn * 1.25, 0, 1), verleng: basis.verleng * 0.85 };
  }
  if (s === 'iyimser') {
    return { ...basis, nieuw: basis.nieuw * 1.3, groei: basis.groei + 0.03, churn: basis.churn * 0.8, verleng: klem(basis.verleng * 1.15, 0, 0.95) };
  }
  return { ...basis };
}

// ---------------------------------------------------------------------------
// Klanten en gebruik
// ---------------------------------------------------------------------------

export type Gebruik = 'yogun' | 'aktif' | 'pasif' | 'bos';

export const GEBRUIK_NAAM: Record<Gebruik, string> = {
  yogun: 'Yoğun kullanıcı',
  aktif: 'Kullanıyor',
  pasif: 'Pasif',
  bos: 'Yolculuk yok',
};

/// Hoe intensief gebruikt dit account de app. Alleen voor wie cloudback-up
/// gebruikt: van de rest staan er geen ritten in de database.
export function gebruikVan(g: Gebruiker): Gebruik {
  if (g.ritten_30d >= 20) return 'yogun';
  if (g.ritten_30d >= 1) return 'aktif';
  return g.ritten > 0 ? 'pasif' : 'bos';
}

/// Het abonnement dat bij een account hoort: bij voorkeur een dat nu loopt.
export function aboVan(abos: Abonnement[], userId: string, nu: Date): Abonnement | undefined {
  let beste: Abonnement | undefined;
  let score = -1;
  for (const a of abos) {
    if (a.sandbox || a.user_id !== userId) continue;
    const s = statusVan(a, nu);
    const punten = betaalt(s) ? 3 : s === 'proef' ? 2 : s === 'eenmalig' || s === 'cadeau' ? 1 : 0;
    if (punten > score) {
      beste = a;
      score = punten;
    }
  }
  return beste;
}

export interface Trechter {
  accounts: number;
  bevestigd: number;
  metVoertuig: number;
  metRit: number;
  actief30: number;
  premium: number;
}

export function trechter(gebruikers: Gebruiker[], abos: Abonnement[], nu: Date): Trechter {
  const premium = new Set<string>();
  for (const a of abos) {
    if (a.sandbox || !a.user_id) continue;
    const s = statusVan(a, nu);
    if (betaalt(s) || s === 'proef' || s === 'eenmalig') premium.add(a.user_id);
  }
  return {
    accounts: gebruikers.length,
    bevestigd: gebruikers.filter((g) => g.bevestigd).length,
    metVoertuig: gebruikers.filter((g) => g.voertuigen > 0).length,
    metRit: gebruikers.filter((g) => g.ritten > 0).length,
    actief30: gebruikers.filter((g) => g.ritten_30d > 0).length,
    premium: gebruikers.filter((g) => premium.has(g.id)).length,
  };
}

/// Nieuwe accounts per maand, de lopende maand als laatste.
export function accountsPerMaand(gebruikers: Gebruiker[], nu: Date, n = 12): { maand: string; nieuw: number }[] {
  const per = new Map<string, number>();
  for (const g of gebruikers) {
    const m = maandSleutel(new Date(g.aangemaakt_op));
    per.set(m, (per.get(m) ?? 0) + 1);
  }
  const uit: { maand: string; nieuw: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const m = maandSleutel(new Date(nu.getFullYear(), nu.getMonth() - i, 1));
    uit.push({ maand: m, nieuw: per.get(m) ?? 0 });
  }
  return uit;
}

export interface Segmenten {
  /// Betaalt en legde eerder ritten vast, maar in de laatste 30 dagen niet.
  /// Wie nooit een rit in de cloud had telt niet mee: die gebruikt misschien
  /// gewoon geen back-up.
  risico: { abo: Abonnement; g: Gebruiker }[];
  /// Gebruikt de app volop zonder lopend abonnement.
  kandidaten: Gebruiker[];
  /// Abonnement eindigde in de laatste 90 dagen en er is een e-mailadres.
  terug: { abo: Abonnement; g: Gebruiker | undefined }[];
}

export function segmenten(abos: Abonnement[], gebruikers: Gebruiker[], nu: Date): Segmenten {
  const per = new Map(gebruikers.map((g) => [g.id, g]));
  const loopt = new Set<string>();
  const uit: Segmenten = { risico: [], kandidaten: [], terug: [] };
  const grens = nu.getTime() - 90 * DAG;
  for (const a of abos) {
    if (a.sandbox) continue;
    const s = statusVan(a, nu);
    const g = a.user_id ? per.get(a.user_id) : undefined;
    if (betaalt(s) || s === 'proef' || s === 'eenmalig' || s === 'cadeau') {
      if (a.user_id) loopt.add(a.user_id);
      const oud = g && new Date(g.aangemaakt_op).getTime() < nu.getTime() - 14 * DAG;
      if (g && oud && betaalt(s) && ooitBetaald(a) && g.ritten > 0 && g.ritten_30d === 0) uit.risico.push({ abo: a, g });
    } else if (ooitBetaald(a) && a.email) {
      const stop = eindVan(a, nu);
      if (stop !== null && stop > grens) uit.terug.push({ abo: a, g });
    }
  }
  uit.terug = uit.terug.filter((x) => !x.abo.user_id || !loopt.has(x.abo.user_id));
  uit.kandidaten = gebruikers.filter((g) => !loopt.has(g.id) && g.ritten_30d >= 5).sort((a, b) => b.ritten_30d - a.ritten_30d);
  uit.risico.sort((a, b) => (ms(a.abo.verloopt_op) ?? Infinity) - (ms(b.abo.verloopt_op) ?? Infinity));
  uit.terug.sort((a, b) => (ms(b.abo.verloopt_op) ?? 0) - (ms(a.abo.verloopt_op) ?? 0));
  return uit;
}

/// Hoeveel dagen zat er tussen het aanmaken van het account en de aankoop.
export function dagenTotAankoop(abos: Abonnement[], gebruikers: Gebruiker[]): [string, number][] {
  const per = new Map(gebruikers.map((g) => [g.id, g]));
  const vakken: [string, number][] = [['Hesaptan önce', 0], ['Aynı gün', 0], ['1-7 gün', 0], ['8-30 gün', 0], ['30 günden sonra', 0]];
  for (const a of abos) {
    if (a.sandbox || a.store === 'promotional' || !a.user_id) continue;
    const g = per.get(a.user_id);
    const start = ms(a.gestart_op);
    if (!g || start === null) continue;
    const d = (start - new Date(g.aangemaakt_op).getTime()) / DAG;
    vakken[d < -0.02 ? 0 : d < 1 ? 1 : d <= 7 ? 2 : d <= 30 ? 3 : 4][1]++;
  }
  return vakken;
}

/// Hoe lang bleven de klanten die inmiddels weg zijn.
export function levensduur(abos: Abonnement[], nu: Date): [string, number][] {
  const vakken: [string, number][] = [['1 aydan kısa', 0], ['1-3 ay', 0], ['3-6 ay', 0], ['6-12 ay', 0], ['12 aydan uzun', 0]];
  for (const a of abos) {
    if (!ooitBetaald(a)) continue;
    const start = ms(a.gestart_op);
    const stop = eindVan(a, nu);
    if (start === null || stop === null) continue;
    const maanden = (stop - start) / (30.44 * DAG);
    vakken[maanden < 1 ? 0 : maanden < 3 ? 1 : maanden < 6 ? 2 : maanden < 12 ? 3 : 4][1]++;
  }
  return vakken;
}

export interface LandRij {
  land: string;
  betalend: number;
  nieuw90: number;
  mrr: number;
}

export function perLand(abos: Abonnement[], nu: Date, k: Rekenkader): LandRij[] {
  const per = new Map<string, LandRij>();
  const grens = nu.getTime() - 90 * DAG;
  for (const a of abos) {
    if (!ooitBetaald(a)) continue;
    const land = a.land ?? '?';
    const rij = per.get(land) ?? { land, betalend: 0, nieuw90: 0, mrr: 0 };
    if (betaalt(statusVan(a, nu))) {
      rij.betalend++;
      const p = prijsEur(a, k).bedrag;
      if (p !== null) rij.mrr += a.periode === 'jaar' ? p / 12 : a.periode === 'maand' ? p : 0;
    }
    if ((ms(a.gestart_op) ?? 0) > grens) rij.nieuw90++;
    per.set(land, rij);
  }
  return [...per.values()].filter((r) => r.betalend > 0 || r.nieuw90 > 0).sort((a, b) => b.betalend - a.betalend || b.nieuw90 - a.nieuw90);
}

/// Waarom stopten klanten (alle opzeggingen en beeindigingen).
export function opzegredenen(abos: Abonnement[]): [string, number][] {
  const per = new Map<string, number>();
  for (const a of abos) {
    if (!ooitBetaald(a) || !a.opzegreden) continue;
    per.set(a.opzegreden, (per.get(a.opzegreden) ?? 0) + 1);
  }
  return [...per.entries()].sort((a, b) => b[1] - a[1]);
}

// ---------------------------------------------------------------------------
// Alles bij elkaar
// ---------------------------------------------------------------------------

export interface Analyse {
  historie: MaandStand[];
  betalend: number;
  betalendMaand: number;
  betalendJaar: number;
  proeven: number;
  mrr: number;
  /// Betalend zonder account: niet te bereiken per e-mail.
  zonderAccount: number;
  /// Opgezegd maar loopt nog: aantal en de maandomzet die daarmee wegvalt.
  aflopend: { aantal: number; mrr: number };
  betaalprobleem: { aantal: number; mrr: number };
  churn: Maat;
  verleng: Maat;
  conversie: Maat;
  jaarDeel: Maat;
  nieuw: Maat;
  groei: Maat;
  /// Netto per betalend abonnement per maand.
  arpu: number | null;
  /// Wat een nieuwe klant naar verwachting netto oplevert.
  ltv: number;
  start: Startstand;
  basis: Aannames;
  factor: number;
  trechter: Trechter | null;
  accounts: { maand: string; nieuw: number }[];
  accounts30: number;
  accountsVorige30: number;
  segmenten: Segmenten;
  landen: LandRij[];
  redenen: [string, number][];
  levensduur: [string, number][];
  totAankoop: [string, number][];
  gebruik: Record<Gebruik, number>;
}

export function analyseer(
  abos: Abonnement[], gebruikers: Gebruiker[] | null, nu: Date, k: Rekenkader, factor: number,
): Analyse {
  const echte = abos.filter((a) => !a.sandbox);
  const mrrVan = (a: Abonnement) => {
    const p = prijsEur(a, k).bedrag;
    return p === null ? 0 : a.periode === 'jaar' ? p / 12 : a.periode === 'maand' ? p : 0;
  };
  const uit = {
    betalend: 0, betalendMaand: 0, betalendJaar: 0, proeven: 0, mrr: 0, zonderAccount: 0,
    aflopend: { aantal: 0, mrr: 0 }, betaalprobleem: { aantal: 0, mrr: 0 },
  };
  for (const a of echte) {
    const s = statusVan(a, nu);
    if (s === 'proef') uit.proeven++;
    if (!betaalt(s) || !ooitBetaald(a)) continue;
    uit.betalend++;
    if (a.periode === 'maand') uit.betalendMaand++;
    if (a.periode === 'jaar') uit.betalendJaar++;
    uit.mrr += mrrVan(a);
    if (!a.user_id) uit.zonderAccount++;
    if (s === 'opgezegd') {
      uit.aflopend.aantal++;
      uit.aflopend.mrr += mrrVan(a);
    }
    if (s === 'betaalprobleem') {
      uit.betaalprobleem.aantal++;
      uit.betaalprobleem.mrr += mrrVan(a);
    }
  }
  const churn = churnMaand(echte, nu);
  const verleng = verlengJaar(echte, nu);
  const jaarDeel = aandeelJaar(echte, nu);
  const nieuw = nieuwPerMaand(echte, nu);
  const groei = groeiNieuw(echte, nu);
  const start = startstand(echte, nu, k);
  const basis: Aannames = { nieuw: nieuw.waarde, groei: groei.waarde, aandeelJaar: jaarDeel.waarde, churn: churn.waarde, verleng: verleng.waarde };
  // Een maandklant blijft gemiddeld 1/churn maanden; een jaarklant betaalt
  // 1/(1 - verlenging) keer.
  const ltv = (1 - jaarDeel.waarde) * ((start.prijs.maand * factor) / Math.max(churn.waarde, 0.01))
    + jaarDeel.waarde * ((start.prijs.jaar * factor) / Math.max(1 - verleng.waarde, 0.02));
  const lijst = gebruikers ?? [];
  const sinds = (dagen: number) => nu.getTime() - dagen * DAG;
  const gebruik: Record<Gebruik, number> = { yogun: 0, aktif: 0, pasif: 0, bos: 0 };
  for (const g of lijst) gebruik[gebruikVan(g)]++;
  return {
    historie: geschiedenis(echte, nu, 12),
    ...uit,
    churn, verleng, conversie: proefConversie(echte, nu), jaarDeel, nieuw, groei,
    arpu: uit.betalend > 0 ? (uit.mrr * factor) / uit.betalend : null,
    ltv, start, basis, factor,
    trechter: gebruikers ? trechter(lijst, echte, nu) : null,
    accounts: accountsPerMaand(lijst, nu, 12),
    accounts30: lijst.filter((g) => new Date(g.aangemaakt_op).getTime() > sinds(30)).length,
    accountsVorige30: lijst.filter((g) => {
      const t = new Date(g.aangemaakt_op).getTime();
      return t > sinds(60) && t <= sinds(30);
    }).length,
    segmenten: segmenten(echte, lijst, nu),
    landen: perLand(echte, nu, k),
    redenen: opzegredenen(echte),
    levensduur: levensduur(echte, nu),
    totAankoop: dagenTotAankoop(echte, lijst),
    gebruik,
  };
}

// ---------------------------------------------------------------------------
// Waarnemingen: wat de cijfers zeggen, in gewone taal
// ---------------------------------------------------------------------------

export interface Waarneming {
  soort: 'goed' | 'let-op' | 'info';
  tekst: string;
}

const pct = (x: number, decimalen = 0) => `%${(x * 100).toFixed(decimalen).replace('.', ',')}`;
const heel = (x: number) => new Intl.NumberFormat('tr-TR').format(x);
const rond = (x: number) => (x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace('.', ','));

export function waarnemingen(a: Analyse, gebruik: Gebruiksanalyse | null, doel: number, nu: Date): Waarneming[] {
  const uit: Waarneming[] = [];
  const zeg = (soort: Waarneming['soort'], tekst: string) => uit.push({ soort, tekst });
  const b = a.basis;

  if (a.betalend === 0 && a.historie.every((m) => m.nieuw === 0)) {
    zeg('info', 'Henüz ücretli abonelik verisi yok. Ayarlar sayfasından senkronizasyonu çalıştırınca bu sayfa dolar.');
    return uit;
  }

  // Koers en doel
  const tot = maandenTotDoel(a.start, b, doel, nu, 120);
  const top = plafond({ ...b, groei: 0 });
  if (a.betalend >= doel) {
    zeg('goed', `${heel(doel)} abone hedefi aşıldı: şu an ${a.betalend} ücretli abone var.`);
  } else if (b.nieuw <= 0) {
    zeg('let-op', 'Son aylarda yeni ücretli abone gelmedi. Bu gidişle abone sayısı yalnızca azalır.');
  } else if (tot !== null) {
    zeg(tot <= 24 ? 'goed' : 'info', `Mevcut gidişatla ${heel(doel)} aboneye yaklaşık ${tot} ayda ulaşılır (ayda ${rond(b.nieuw)} yeni abone, aylık ${pct(b.churn, 1)} kayıp).`);
  } else {
    const nodig = nodigPerMaand(a.start, b, doel, 24, nu);
    zeg('let-op', `Bu hızla ${heel(doel)} aboneye ulaşılmıyor: ayda ${rond(b.nieuw)} yeni aboneyle sayı yaklaşık ${Number.isFinite(top) ? Math.round(top) : '?'} civarında durur. Hedefe iki yılda varmak için ayda yaklaşık ${Math.ceil(nodig)} yeni abone gerekir.`);
  }

  // Verloop
  if (a.churn.gemeten) {
    const maanden = 1 / a.churn.waarde;
    if (a.churn.waarde > 0.1) {
      zeg('let-op', `Aylık planda her ay abonelerin ${pct(a.churn.waarde, 1)} kadarı ayrılıyor; bir aylık abone ortalama ${rond(maanden)} ay kalıyor. Kaybı azaltmak, aynı sayıda yeni abone bulmaktan ucuzdur.`);
    } else {
      zeg('goed', `Aylık planda kayıp ${pct(a.churn.waarde, 1)}: bir aylık abone ortalama ${rond(maanden)} ay kalıyor.`);
    }
  } else {
    zeg('info', `Aylık kayıp oranı henüz ölçülemiyor (yeterli geçmiş yok, ${a.churn.basis} abone-ay). Tahminde ${pct(a.churn.waarde)} varsayıldı; aşağıdan değiştirebilirsin.`);
  }

  // Proef naar betaald
  if (a.conversie.gemeten) {
    const c = a.conversie.waarde;
    zeg(c < 0.3 ? 'let-op' : c >= 0.5 ? 'goed' : 'info',
      `Denemeye başlayan her 100 kişiden yaklaşık ${Math.round(c * 100)} kişi ücretli aboneliğe geçiyor (${a.conversie.basis} deneme üzerinden, tahmini).${c < 0.3 ? ' Deneme süresince Premium özelliklerini gösteren hatırlatmalar bu oranı yükseltir.' : ''}`);
  }
  if (a.proeven > 0) {
    zeg('info', `Şu an ${a.proeven} deneme sürüyor. Bu oranla yaklaşık ${rond(a.proeven * a.conversie.waarde)} tanesi ücretliye dönecek.`);
  }

  // Jaar of maand
  if (a.jaarDeel.gemeten && a.jaarDeel.waarde < 0.3) {
    zeg('info', `Yeni abonelerin yalnızca ${pct(a.jaarDeel.waarde)} kadarı yıllık planı seçiyor. Yıllık abone parayı peşin öder ve bir yıl kalır; fiyat ekranında yıllık planı öne çıkarmak geliri öne çeker.`);
  } else if (a.jaarDeel.gemeten && a.jaarDeel.waarde >= 0.5) {
    zeg('goed', `Yeni abonelerin ${pct(a.jaarDeel.waarde)} kadarı yıllık planı seçiyor: gelir peşin geliyor ve kayıp daha az.`);
  }

  // Wat er aankomt
  if (a.aflopend.aantal > 0) {
    zeg('let-op', `${a.aflopend.aantal} abonelik iptal edildi ama süresi devam ediyor. Süreleri dolunca aylık gelir yaklaşık €${a.aflopend.mrr.toFixed(2).replace('.', ',')} düşer. Bunlara süre bitmeden yazmak geri kazanmanın en kolay yolu.`);
  }
  if (a.betaalprobleem.aantal > 0) {
    zeg('let-op', `${a.betaalprobleem.aantal} abonelikte ödeme alınamadı. Google birkaç gün tekrar dener; kart güncellenmezse abonelik biter.`);
  }
  if (a.segmenten.risico.length > 0) {
    zeg('let-op', `${a.segmenten.risico.length} ücretli abone eskiden yolculuk kaydediyordu ama son 30 günde hiç kaydetmedi. Kullanmayan abone genelde yenilemez; liste aşağıda.`);
  }
  if (a.segmenten.kandidaten.length > 0) {
    zeg('info', `${a.segmenten.kandidaten.length} hesap uygulamayı düzenli kullanıyor ama aboneliği yok. Premium için en yakın adaylar bunlar.`);
  }
  if (a.segmenten.terug.length > 0) {
    zeg('info', `Son 90 günde aboneliği biten ${a.segmenten.terug.length} kişinin e-postası var: geri kazanma mesajı gönderilebilir.`);
  }

  // Bereikbaarheid
  if (a.betalend >= 5 && a.zonderAccount / a.betalend > 0.3) {
    zeg('info', `Ücretli abonelerin ${pct(a.zonderAccount / a.betalend)} kadarının hesabı yok. Bu kişilere e-postayla ulaşılamıyor; uygulamada hesap açmaya teşvik etmek (yedekleme, ikinci cihaz) hem ulaşmayı hem bağlılığı artırır.`);
  }

  // Accounts
  if (a.trechter && a.trechter.accounts >= 10) {
    const t = a.trechter;
    if (a.accountsVorige30 >= 5) {
      const d = a.accounts30 / a.accountsVorige30 - 1;
      zeg(d >= 0 ? 'goed' : 'let-op', `Son 30 günde ${a.accounts30} yeni hesap açıldı; önceki 30 güne göre ${d >= 0 ? '+' : '-'}${pct(Math.abs(d))}.`);
    }
    const zonder = 1 - t.metVoertuig / t.accounts;
    if (zonder > 0.4) {
      zeg('let-op', `Hesap açanların ${pct(zonder)} kadarı buluta hiç araç kaydetmedi. Hesap açtıktan sonraki ilk adım (araç ekleme, yedeği açma) kullanıcıyı kaybediyor olabilir.`);
    }
    zeg('info', `Hesapların ${pct(t.premium / t.accounts)} kadarı şu an Premium (${t.premium} / ${t.accounts}).`);
  }

  // Landen
  if (a.landen.length > 0 && a.betalend >= 5) {
    const eerste = a.landen[0];
    const deel = eerste.betalend / a.betalend;
    if (deel > 0.8 && a.landen.length > 1) {
      zeg('info', `Abonelerin ${pct(deel)} kadarı tek ülkeden (${eerste.land}). Diğer ülkelerdeki mağaza sayfaları henüz satışa dönmüyor.`);
    }
  }

  // Gebruik
  if (gebruik) {
    const laatste = gebruik.maanden.filter((m) => m.maand < maandSleutel(nu)).slice(-1)[0];
    if (laatste && laatste.ritten >= 20) {
      zeg('info', `Geçen ay kaydedilen yolculukların ${pct(laatste.ritten_auto / laatste.ritten)} kadarı otomatik algılandı (${heel(laatste.ritten)} yolculuk, ${laatste.rijders} sürücü).`);
    }
  }
  return uit;
}

// ---------------------------------------------------------------------------
// Wat er naar de AI gaat
// ---------------------------------------------------------------------------

/// De cijfers voor het advies. Alleen optellingen: geen e-mailadressen, geen
/// klantnummers, geen gegevens van een enkele gebruiker.
export function adviesInvoer(
  a: Analyse, gebruik: Gebruiksanalyse | null, cijfers: Maandcijfer[], tickets: { categorie: string; created_at: string }[],
  doel: number, nu: Date,
): Record<string, unknown> {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const maat = (m: Maat) => ({ deger: r3(m.waarde), olculdu: m.gemeten, ornek: m.basis });
  const p = projectie(a.start, a.basis, a.factor, 12, nu);
  const grens = nu.getTime() - 90 * DAG;
  const perCategorie: Record<string, number> = {};
  for (const t of tickets) {
    if (new Date(t.created_at).getTime() > grens) perCategorie[t.categorie] = (perCategorie[t.categorie] ?? 0) + 1;
  }
  const omzet = [...cijfers]
    .sort((x, y) => (x.maand < y.maand ? -1 : 1))
    .slice(-6)
    .map((c) => ({ ay: c.maand.slice(0, 7), brut: c.bruto === null ? null : r2(c.bruto), net: c.netto === null ? null : r2(c.netto) }));
  return {
    tarih: nu.toISOString().slice(0, 10),
    fiyat: { aylik_eur: r2(a.start.prijs.maand), yillik_eur: r2(a.start.prijs.jaar), bize_kalan_oran: r3(a.factor) },
    hedef_abone: doel,
    simdi: {
      ucretli_abone: a.betalend, aylik_plan: a.betalendMaand, yillik_plan: a.betalendJaar, suren_deneme: a.proeven,
      mrr_brut_eur: r2(a.mrr), hesabi_olmayan_ucretli: a.zonderAccount,
      iptal_edilmis_suresi_devam_eden: a.aflopend.aantal, odeme_sorunu: a.betaalprobleem.aantal,
    },
    son_aylar: a.historie.slice(-7).map((m) => ({
      ay: m.maand, yeni_ucretli: m.nieuw, donusmeyen_deneme: m.proef, kaybedilen: m.verloren, iptal: m.opgezegd,
      ay_sonu_ucretli: m.actiefEind, ay_bitmedi: m.lopend,
    })),
    oranlar: {
      aylik_kayip: maat(a.churn), yillik_yenileme: maat(a.verleng), deneme_ucretli_donusum: maat(a.conversie),
      yeni_abonede_yillik_payi: maat(a.jaarDeel), aylik_yeni_abone: maat(a.nieuw), yeni_abone_aylik_buyume: maat(a.groei),
      abone_basi_aylik_net_eur: a.arpu === null ? null : r2(a.arpu), tahmini_omur_degeri_eur: r2(a.ltv),
    },
    tahmin_mevcut_gidisat: {
      on_iki_ay_sonra_abone: Math.round(p[p.length - 1].totaal),
      on_iki_ay_net_gelir_eur: r2(p.reduce((t, x) => t + x.netto, 0)),
      hedefe_kac_ay: maandenTotDoel(a.start, a.basis, doel, nu, 120),
      iki_yilda_hedef_icin_aylik_yeni_abone: Math.ceil(nodigPerMaand(a.start, a.basis, doel, 24, nu)),
    },
    gelir_son_aylar: omzet,
    ulkeler: a.landen.slice(0, 8).map((l) => ({ ulke: l.land, ucretli: l.betalend, son_90_gun_yeni: l.nieuw90 })),
    iptal_nedenleri: Object.fromEntries(a.redenen),
    ayrilanlar_ne_kadar_kaldi: Object.fromEntries(a.levensduur),
    hesaplar: a.trechter && {
      toplam: a.trechter.accounts, eposta_onayli: a.trechter.bevestigd, arac_ekleyen: a.trechter.metVoertuig,
      yolculuk_kaydeden: a.trechter.metRit, son_30_gun_aktif: a.trechter.actief30, premium: a.trechter.premium,
      son_30_gun_yeni: a.accounts30, onceki_30_gun_yeni: a.accountsVorige30,
      aylik_yeni: a.accounts.slice(-6).map((m) => ({ ay: m.maand, yeni: m.nieuw })),
      hesap_acilisindan_satin_almaya: Object.fromEntries(a.totAankoop),
    },
    kullanim: {
      yogun: a.gebruik.yogun, aktif: a.gebruik.aktif, pasif: a.gebruik.pasif, yolculuksuz: a.gebruik.bos,
      odeyip_kullanmayan: a.segmenten.risico.length, abonesiz_duzenli_kullanan: a.segmenten.kandidaten.length,
      son_90_gunde_ayrilan_ulasilabilir: a.segmenten.terug.length,
      aylik: gebruik?.maanden.slice(-6).map((m) => ({ ay: m.maand, yolculuk: m.ritten, otomatik: m.ritten_auto, surucu: m.rijders })) ?? null,
      yolculuk_turu_90_gun: gebruik?.karakter_90d ?? null,
      yakit: gebruik?.brandstof ?? null,
      markalar: gebruik?.merken.slice(0, 6).map((m) => ({ marka: m.merk, adet: m.aantal })) ?? null,
    },
    destek_son_90_gun: perCategorie,
  };
}
