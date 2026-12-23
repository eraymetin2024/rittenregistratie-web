// Het beheerpaneel. Draait in de browser tegen Supabase; de site blijft een
// statische build. Rekenen gebeurt in reken.ts, gegevens ophalen in data.ts,
// hier staat alleen wat je ziet en waar je op klikt.
//
// Alles wat uit de database komt gaat door esc() voor het in de pagina
// belandt: een supportbericht is tekst van een onbekende.

import { kiesBron, type Antwoord, type Bron, type Gebruiker, type StatusRij, type Ticket } from './data';
import * as R from './reken';
import type { Abonnement, Maandcijfer, RcEvent, Status } from './reken';
import { SJABLONEN } from './sjablonen';
import { PRIJZEN } from '../consts';

type View = 'overzicht' | 'abonnementen' | 'inkomsten' | 'support' | 'gebruikers' | 'systeem';

const TITEL: Record<View, string> = {
  overzicht: 'Overzicht',
  abonnementen: 'Abonnementen',
  inkomsten: 'Inkomsten',
  support: 'Support',
  gebruikers: 'Gebruikers',
  systeem: 'Systeem',
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const slaap = (msec: number) => new Promise((r) => setTimeout(r, msec));

const bedrag = (s: string) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
const STANDAARD = { maand: bedrag(PRIJZEN.maand), jaar: bedrag(PRIJZEN.jaar) };

const EUR = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
const euro = (n: number | null | undefined, geschat = false) =>
  n === null || n === undefined || !Number.isFinite(n) ? '-' : (geschat && Math.abs(n) >= 0.005 ? '≈ ' : '') + EUR.format(n);
const dag = (s: string | Date | null | undefined) =>
  s ? new Date(s).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
const dagTijd = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
const maandNaam = (m: string, kort = false) => {
  const [j, mnd] = m.split('-').map(Number);
  return new Date(j, mnd - 1, 1).toLocaleDateString('nl-NL', kort ? { month: 'short' } : { month: 'long', year: 'numeric' });
};
/// "over 3 dagen", "gisteren", "5 dagen geleden"
function afstand(s: string | Date | null | undefined): string {
  if (!s) return '';
  const d = new Date(s);
  const nu = new Date();
  const dagen = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(nu.getFullYear(), nu.getMonth(), nu.getDate()).getTime()) / 86400000,
  );
  if (dagen === 0) return 'vandaag';
  if (dagen === 1) return 'morgen';
  if (dagen === -1) return 'gisteren';
  return dagen > 0 ? `over ${dagen} dagen` : `${-dagen} dagen geleden`;
}

const STATUS_KLEUR: Record<Status, string> = {
  actief: 'bg-emerald-50 text-emerald-800',
  proef: 'bg-sky-50 text-sky-800',
  opgezegd: 'bg-amber-50 text-amber-900',
  betaalprobleem: 'bg-red-50 text-red-800',
  verlopen: 'bg-slate-100 text-slate-600',
  terugbetaald: 'bg-rose-50 text-rose-800',
  eenmalig: 'bg-violet-50 text-violet-800',
  cadeau: 'bg-slate-100 text-slate-600',
};
const badge = (tekst: string, kleur: string) =>
  `<span class="inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${kleur}">${esc(tekst)}</span>`;
const statusBadge = (s: Status) => badge(R.STATUS_NAAM[s], STATUS_KLEUR[s]);

const REDEN: Record<string, string> = {
  UNSUBSCRIBE: 'zelf opgezegd',
  COMMITMENT_UNSUBSCRIBE: 'zelf opgezegd',
  BILLING_ERROR: 'betaling mislukt',
  DEVELOPER_INITIATED: 'door ons beëindigd',
  PRICE_INCREASE: 'prijsverhoging niet geaccepteerd',
  CUSTOMER_SUPPORT: 'terugbetaald door Google',
  SUBSCRIPTION_PAUSED: 'gepauzeerd',
  UNKNOWN: 'reden onbekend',
};

function eventNaam(e: RcEvent): string {
  if (e.type === 'INITIAL_PURCHASE') return e.periode_type === 'trial' ? 'Proefperiode gestart' : 'Nieuwe aankoop';
  if (e.type === 'RENEWAL') return e.proef_conversie ? 'Proef werd betaald' : 'Verlenging';
  if (e.type === 'CANCELLATION') return e.reden === 'CUSTOMER_SUPPORT' || (e.prijs ?? 0) < 0 ? 'Terugbetaling' : 'Opzegging';
  return ({
    UNCANCELLATION: 'Opzegging ingetrokken',
    EXPIRATION: 'Verlopen',
    BILLING_ISSUE: 'Betaling mislukt',
    PRODUCT_CHANGE: 'Ander abonnement gekozen',
    SUBSCRIPTION_PAUSED: 'Gepauzeerd',
    SUBSCRIPTION_EXTENDED: 'Periode verlengd',
    NON_RENEWING_PURCHASE: 'Eenmalige aankoop',
    TRANSFER: 'Overgedragen naar ander account',
    REFUND_REVERSED: 'Terugbetaling teruggedraaid',
    TEST: 'Testbericht',
  } as Record<string, string>)[e.type] ?? e.type;
}

const klantNaam = (a: { email: string | null; klant_id: string }) =>
  a.email ?? (a.klant_id.startsWith('$RCAnonymousID:') ? `Zonder account (${a.klant_id.slice(-6)})` : a.klant_id.slice(0, 13));
const periodeNaam = (p: string | null) =>
  ({ maand: 'Maand', jaar: 'Jaar', week: 'Week', eenmalig: 'Eenmalig' } as Record<string, string>)[p ?? ''] ?? 'Onbekend';

const CATEGORIE: Record<string, string> = {
  hulp: 'Hulp nodig', bug: 'Er gaat iets mis', factuur: 'Facturen & abonnement', idee: 'Idee of verzoek', overig: 'Iets anders',
};
const TICKET_STATUS: Record<string, string> = {
  nieuw: 'Nieuw', in_behandeling: 'In behandeling', beantwoord: 'Beantwoord', gesloten: 'Afgerond',
};
const TICKET_KLEUR: Record<string, string> = {
  nieuw: 'bg-merk/10 text-merk-dark',
  in_behandeling: 'bg-amber-50 text-amber-900',
  beantwoord: 'bg-emerald-50 text-emerald-800',
  gesloten: 'bg-slate-100 text-slate-600',
};

// ---------------------------------------------------------------------------
// Stand
// ---------------------------------------------------------------------------

const S = {
  bron: null as unknown as Bron,
  view: 'overzicht' as View,
  geladen: null as Date | null,
  abos: [] as Abonnement[],
  events: [] as RcEvent[],
  cijfers: [] as Maandcijfer[],
  status: new Map<string, StatusRij>(),
  tickets: [] as Ticket[],
  notities: new Map<string, string>(),
  kerncijfers: null as Record<string, number> | null,
  gebruikers: null as Gebruiker[] | null,
  gebruikersOntbreekt: false,
  fn: null as Antwoord | null,
  rc: null as Antwoord | null,
  ontbreekt: { abonnementen: false, notities: false },
  // afgeleid
  kader: { eurPerUsd: null, standaard: STANDAARD } as R.Rekenkader,
  kern: null as R.Kern | null,
  factor: { factor: 0.7, bron: 'aanname' } as R.NettoFactor,
  verwacht: [] as R.MaandVerwachting[],
  perAbo: new Map<string, RcEvent[]>(),
  // weergave
  af: { status: 'lopend', periode: 'alle', zoek: '', sandbox: false, sorteer: 'volgende' },
  tf: { status: 'open', zoek: '' },
  ticket: null as string | null,
  gz: '',
  hook: null as Antwoord | null,
  sleutelMelding: null as null | { tekst: string; goed: boolean },
  sync: null as null | { verwerkt: number; gevonden: number; fouten: number; klaar: boolean; fout: string | null },
  omzetBezig: false,
};

function herbereken() {
  const nu = new Date();
  S.kader = { eurPerUsd: R.eurPerUsd(S.events), standaard: STANDAARD };
  S.kern = R.kern(S.abos, nu, S.kader);
  S.factor = R.nettoFactor(S.cijfers, S.events, nu);
  S.verwacht = R.verwachting(S.abos, nu, 12, S.kader);
  S.perAbo = new Map();
  for (const e of S.events) {
    if (!e.abonnement_id) continue;
    const lijst = S.perAbo.get(e.abonnement_id) ?? [];
    lijst.push(e);
    S.perAbo.set(e.abonnement_id, lijst);
  }
}

const fnWerkt = () => !!S.fn && !S.fn.fout;
const openTickets = () => S.tickets.filter((t) => t.status === 'nieuw' || t.status === 'in_behandeling').length;

// ---------------------------------------------------------------------------
// Bouwstenen
// ---------------------------------------------------------------------------

const tegel = (label: string, waarde: string, sub = '', nadruk = '') => `
  <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
    <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">${label}</p>
    <p class="mt-1 text-2xl font-extrabold tabular-nums ${nadruk}">${waarde}</p>
    ${sub ? `<p class="mt-1 text-xs leading-snug text-slate-500">${sub}</p>` : ''}
  </div>`;

const blok = (titel: string, inhoud: string, rechts = '') => `
  <section class="min-w-0 rounded-xl border border-slate-200 bg-white">
    <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
      <h2 class="font-bold">${titel}</h2>${rechts ? `<div class="ml-auto">${rechts}</div>` : ''}
    </div>
    ${inhoud}
  </section>`;

const melding = (soort: 'info' | 'let-op' | 'fout', tekst: string) => {
  const kleur = soort === 'fout' ? 'border-red-200 bg-red-50 text-red-900'
    : soort === 'let-op' ? 'border-amber-200 bg-amber-50 text-amber-900'
    : 'border-slate-200 bg-white text-slate-700';
  return `<div class="rounded-xl border px-4 py-3 text-sm ${kleur}">${tekst}</div>`;
};

const leeg = (tekst: string) => `<p class="px-4 py-8 text-center text-sm text-slate-500">${tekst}</p>`;
const knop = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold hover:border-merk hover:text-merk disabled:opacity-50';
const knopVol = 'rounded-lg bg-merk px-3 py-1.5 text-sm font-semibold text-white hover:bg-merk-dark disabled:opacity-50';
const veld = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm';
const naarView = (v: View, tekst: string) => `<button data-actie="view" data-view="${v}" class="font-semibold text-merk underline">${tekst}</button>`;

// ---------------------------------------------------------------------------
// Overzicht
// ---------------------------------------------------------------------------

/// Bovenaan elk scherm: wat er aan de inrichting ontbreekt. Op het overzicht
/// ook wat er vandaag aandacht vraagt.
function meldingen(metVandaag = false): string {
  const uit: string[] = [];
  if (S.ontbreekt.abonnementen) {
    uit.push(melding('let-op', `De database kent nog geen abonnementen. Voer eerst het SQL-script uit; de stappen staan bij ${naarView('systeem', 'Systeem')}.`));
  } else if (!fnWerkt()) {
    uit.push(melding('let-op', `De serverfunctie voor het beheer is niet bereikbaar. Abonnementen en omzet worden daardoor niet bijgewerkt. Zie ${naarView('systeem', 'Systeem')}.`));
  } else if (S.kern && S.abos.length > 0 && !S.status.has('webhook')) {
    uit.push(melding('let-op', `Er is nog geen bericht van RevenueCat binnengekomen. Zonder de webhook zie je verlengingen en opzeggingen pas na een synchronisatie. Zie ${naarView('systeem', 'Systeem')}.`));
  }
  const open = metVandaag ? openTickets() : 0;
  if (open > 0) uit.push(melding('info', `${open} supportbericht${open === 1 ? '' : 'en'} wacht${open === 1 ? '' : 'en'} op antwoord. ${naarView('support', 'Naar support')}`));
  const bp = metVandaag ? S.kern?.status.betaalprobleem ?? 0 : 0;
  if (bp > 0) uit.push(melding('info', `Bij ${bp} abonnement${bp === 1 ? '' : 'en'} is de betaling mislukt. Google probeert het nog een paar dagen opnieuw.`));
  return uit.length ? `<div class="mb-5 space-y-2">${uit.join('')}</div>` : '';
}

function uitbetalingBlok(): string {
  const rijen = R.uitbetalingen(S.cijfers, new Date()).map((u) => {
    const nogTeKomen = u.lopend ? (S.verwacht[0]?.bruto ?? 0) * S.factor.factor : 0;
    const toelichting = u.lopend
      ? `stand tot nu toe${nogTeKomen > 0 ? `, nog ${euro(nogTeKomen, true)} verwacht deze maand` : ''}`
      : 'maand is afgesloten';
    return `<div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
      <div class="min-w-0 flex-1">
        <p class="font-semibold">Opbrengst ${esc(maandNaam(u.over))}</p>
        <p class="text-xs text-slate-500">Op je rekening rond ${dag(u.rond)} (${afstand(u.rond)}); ${toelichting}</p>
      </div>
      <p class="text-lg font-extrabold tabular-nums">${u.netto === null ? '-' : euro(u.netto)}</p>
    </div>`;
  });
  return blok('Uitbetaling door Google', `<div class="divide-y divide-slate-100">${rijen.join('')}</div>
    <p class="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-500">Netto volgens RevenueCat, na btw en de commissie van Google. Het bedrag dat Google overmaakt kan iets afwijken; het definitieve bedrag staat in de Play Console bij Betalingen.</p>`);
}

function toonOverzicht(): string {
  // Zolang de database nog niet is ingericht valt er niets te tellen. Dan geen
  // rij nullen, alleen wat al wel werkt.
  if (S.ontbreekt.abonnementen) {
    return `${meldingen(true)}<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">${tegel('Open supportberichten', String(openTickets()), `${S.tickets.length} berichten in totaal`)}</div>`;
  }
  const k = S.kern!;
  const nu = new Date();
  const deze = R.maandSleutel(nu);
  const cijfer = S.cijfers.find((c) => c.maand.slice(0, 7) === deze);
  const v0 = S.verwacht[0];
  const v1 = S.verwacht[1];
  const f = S.factor.factor;

  const geld = [
    tegel('Maandomzet (MRR)', euro(k.mrr, k.mrrGeschat), `Per jaar ${euro(k.mrr * 12, k.mrrGeschat)}. Jaarabonnementen tellen voor een twaalfde mee.`),
    tegel('Netto deze maand', cijfer?.netto != null ? euro(cijfer.netto) : '-', cijfer?.bruto != null ? `Bruto ${euro(cijfer.bruto)}, tot en met vandaag` : (S.omzetBezig ? 'Cijfers worden opgehaald' : 'Nog geen cijfers van RevenueCat')),
    tegel('Nog verwacht deze maand', v0 ? euro(v0.bruto * f, true) : '-', v0 ? `${v0.aantal} verlenging${v0.aantal === 1 ? '' : 'en'}, bruto ${euro(v0.bruto)}` : ''),
    tegel('Verwacht volgende maand', v1 ? euro(v1.bruto * f, true) : '-', v1 ? `${v1.aantal} verlenging${v1.aantal === 1 ? '' : 'en'}, bruto ${euro(v1.bruto)}${v1.proefAantal ? `; plus ${euro(v1.proefBruto)} als proefklanten blijven` : ''}` : ''),
  ];
  const zeven = nu.getTime() + 7 * 86400000;
  const proefBijnaKlaar = S.abos.filter((a) => !a.sandbox && R.statusVan(a, nu) === 'proef' && new Date(a.verloopt_op!).getTime() < zeven).length;
  const klanten = [
    tegel('Betalende abonnementen', String(k.betalend), `${k.betalendMaand} per maand, ${k.betalendJaar} per jaar. Nieuw in 30 dagen: ${k.nieuw30}`),
    tegel('Proefperiodes', String(k.status.proef), `${proefBijnaKlaar} lopen binnen een week af`),
    tegel('Opgezegd, loopt nog', String(k.status.opgezegd), `Opgezegd in 30 dagen: ${k.opgezegd30}. Verlopen in 30 dagen: ${k.verlopen30}`),
    tegel('Betaalproblemen', String(k.status.betaalprobleem), 'Betaling mislukt, Google probeert opnieuw', k.status.betaalprobleem > 0 ? 'text-red-700' : ''),
  ];

  const komend = R.afschrijvingen(S.abos, nu, new Date(nu.getTime() + 45 * 86400000), S.kader).slice(0, 8);
  const komendHtml = komend.length === 0 ? leeg('Geen afschrijvingen in de komende 45 dagen.') : `<ul class="divide-y divide-slate-100">${komend.map((x) => `
    <li><button data-actie="abo" data-id="${esc(x.abonnement.id)}" class="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-mist">
      <span class="w-24 flex-none text-sm tabular-nums text-slate-600">${dag(x.datum)}</span>
      <span class="min-w-0 flex-1 truncate text-sm">${esc(klantNaam(x.abonnement))}</span>
      ${x.proef ? badge('na proef', STATUS_KLEUR.proef) : ''}
      <span class="text-sm font-semibold tabular-nums">${euro(x.bedrag, x.geschat)}</span>
    </button></li>`).join('')}</ul>`;

  const laatst = S.events.filter((e) => !e.sandbox && e.type !== 'TEST').slice(0, 8);
  const laatstHtml = laatst.length === 0 ? leeg('Nog geen berichten van RevenueCat.') : `<ul class="divide-y divide-slate-100">${laatst.map((e) => `
    <li><button ${e.abonnement_id ? `data-actie="abo" data-id="${esc(e.abonnement_id)}"` : 'disabled'} class="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-mist">
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-semibold">${esc(eventNaam(e))}</span>
        <span class="block truncate text-xs text-slate-500">${esc(klantNaam({ email: S.abos.find((a) => a.id === e.abonnement_id)?.email ?? null, klant_id: e.klant_id ?? '' }))} · ${dagTijd(e.event_op)}</span>
      </span>
      ${e.prijs ? `<span class="text-sm font-semibold tabular-nums ${e.prijs < 0 ? 'text-red-700' : ''}">${esc(e.valuta === 'EUR' ? euro(e.prijs) : `${e.prijs} ${e.valuta ?? ''}`)}</span>` : ''}
    </button></li>`).join('')}</ul>`;

  const kc = S.kerncijfers;
  const accounts = kc ? `<div class="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    ${tegel('Accounts', String(kc.accounts ?? 0), `Nieuw: ${kc.accounts_7d ?? 0} in 7 dagen, ${kc.accounts_30d ?? 0} in 30 dagen`)}
    ${tegel('Ingelogd in 30 dagen', String(kc.ingelogd_30d ?? 0), 'Accounts die de app met inlog gebruikten')}
    ${tegel('Ritten in de cloud', String(kc.ritten_30d ?? 0), `Laatste 30 dagen, waarvan ${kc.ritten_auto_30d ?? 0} automatisch. Alleen van wie back-up gebruikt.`)}
    ${tegel('Open supportberichten', String(openTickets()), `${S.tickets.length} berichten in totaal`)}
  </div>` : '';

  const rc = S.rc?.cijfers as { id: string; name: string; value: number; unit: string; period: string }[] | undefined;
  const rcHtml = rc && rc.length ? `<div class="mt-5">${blok('Volgens RevenueCat', `<dl class="grid gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-3 xl:grid-cols-6">${rc.map((m) => `
    <div><dt class="text-xs text-slate-500">${esc(m.name)}${m.period === 'P28D' ? ' (28 dagen)' : ''}</dt>
    <dd class="font-bold tabular-nums">${m.unit === '$' ? euro(m.value) : esc(new Intl.NumberFormat('nl-NL').format(m.value))}</dd></div>`).join('')}</dl>
    <p class="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">RevenueCat telt zelf, op basis van alle aankopen. Wijkt een getal af van het paneel, dan is een synchronisatie nodig (Systeem).</p>`)}</div>` : '';

  return `${meldingen(true)}
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">${geld.join('')}</div>
    <div class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">${klanten.join('')}</div>
    <div class="mt-5 grid gap-5 xl:grid-cols-2">
      ${blok('Komende afschrijvingen', komendHtml, naarView('abonnementen', 'Alle abonnementen'))}
      ${blok('Laatste gebeurtenissen', laatstHtml)}
    </div>
    <div class="mt-5">${uitbetalingBlok()}</div>
    ${accounts}${rcHtml}`;
}

// ---------------------------------------------------------------------------
// Abonnementen
// ---------------------------------------------------------------------------

const LOPEND: Status[] = ['actief', 'proef', 'opgezegd', 'betaalprobleem'];

function betaaldDoor(a: Abonnement): { n: number; bruto: number } {
  let n = 0;
  let bruto = 0;
  for (const e of S.perAbo.get(a.id) ?? []) {
    if ((e.prijs ?? 0) > 0 && e.valuta === 'EUR') {
      n++;
      bruto += e.prijs as number;
    }
  }
  return { n, bruto };
}

function gefilterdeAbos(): Abonnement[] {
  const nu = new Date();
  const z = S.af.zoek.trim().toLowerCase();
  const rijen = S.abos.filter((a) => {
    if (a.sandbox && !S.af.sandbox) return false;
    const s = R.statusVan(a, nu);
    if (S.af.status === 'lopend' && !LOPEND.includes(s)) return false;
    if (S.af.status === 'overig' && s !== 'eenmalig' && s !== 'cadeau') return false;
    if (!['lopend', 'overig', 'alle'].includes(S.af.status) && s !== S.af.status) return false;
    if (S.af.periode !== 'alle' && a.periode !== S.af.periode) return false;
    if (z && ![a.email, a.klant_id, a.land, a.store_transactie, a.product, ...a.klant_ids].some((x) => (x ?? '').toLowerCase().includes(z))) return false;
    return true;
  });
  const t = (s: string | null) => (s ? new Date(s).getTime() : 0);
  if (S.af.sorteer === 'nieuwste') rijen.sort((a, b) => t(b.gestart_op ?? b.aangemaakt_op) - t(a.gestart_op ?? a.aangemaakt_op));
  else if (S.af.sorteer === 'omzet') rijen.sort((a, b) => betaaldDoor(b).bruto - betaaldDoor(a).bruto);
  else rijen.sort((a, b) => (t(a.verloopt_op) || Infinity) - (t(b.verloopt_op) || Infinity));
  if (S.af.sorteer === 'volgende' && !['lopend', 'actief', 'proef', 'opgezegd', 'betaalprobleem'].includes(S.af.status)) rijen.reverse();
  return rijen;
}

function aboTabel(): string {
  const nu = new Date();
  const rijen = gefilterdeAbos();
  if (rijen.length === 0) return leeg('Geen abonnementen in deze weergave.');
  const toon = rijen.slice(0, 500);
  return `<div class="overflow-x-auto"><table class="w-full min-w-[820px] text-sm">
    <thead><tr class="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
      <th class="px-4 py-2 font-semibold">Klant</th><th class="px-3 py-2 font-semibold">Abonnement</th>
      <th class="px-3 py-2 font-semibold">Status</th><th class="px-3 py-2 font-semibold">Sinds</th>
      <th class="px-3 py-2 font-semibold">Volgende afschrijving</th><th class="px-4 py-2 text-right font-semibold">Betaald</th>
    </tr></thead>
    <tbody class="divide-y divide-slate-100">${toon.map((a) => {
      const s = R.statusVan(a, nu);
      const p = R.prijsEur(a, S.kader);
      const b = betaaldDoor(a);
      let volgende = '-';
      if (a.verloopt_op) {
        if (R.verlengt(a, nu)) volgende = `${dag(a.verloopt_op)}<span class="block text-xs text-slate-500">${afstand(a.verloopt_op)}</span>`;
        else if (s === 'betaalprobleem') volgende = `<span class="text-red-700">mislukt op ${dag(a.betaalprobleem_op ?? a.verloopt_op)}</span>`;
        else if (LOPEND.includes(s)) volgende = `<span class="text-slate-500">geen, eindigt ${dag(a.verloopt_op)}</span>`;
        else volgende = `<span class="text-slate-500">geen, liep af ${dag(a.verloopt_op)}</span>`;
      }
      return `<tr data-actie="abo" data-id="${esc(a.id)}" class="cursor-pointer hover:bg-mist">
        <td class="px-4 py-2.5"><span class="block max-w-[260px] truncate font-semibold">${esc(klantNaam(a))}</span>
          <span class="text-xs text-slate-500">${esc(a.land ?? 'land onbekend')}${a.sandbox ? ' · test' : ''}</span></td>
        <td class="px-3 py-2.5">${esc(periodeNaam(a.periode))}<span class="block text-xs text-slate-500">${p.bedrag === null ? '' : euro(p.bedrag, p.geschat)}</span></td>
        <td class="px-3 py-2.5">${statusBadge(s)}</td>
        <td class="px-3 py-2.5 tabular-nums">${dag(a.gestart_op)}</td>
        <td class="px-3 py-2.5 tabular-nums">${volgende}</td>
        <td class="px-4 py-2.5 text-right tabular-nums">${b.n ? `${euro(b.bruto)}<span class="block text-xs text-slate-500">${b.n} betaling${b.n === 1 ? '' : 'en'}</span>` : '<span class="text-slate-400">-</span>'}</td>
      </tr>`;
    }).join('')}</tbody></table></div>
    <p class="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">${rijen.length} abonnement${rijen.length === 1 ? '' : 'en'}${rijen.length > toon.length ? `, de eerste ${toon.length} getoond; het CSV-bestand bevat ze allemaal` : ''}. "Betaald" telt de betalingen die via de webhook zijn binnengekomen.</p>`;
}

function toonAbonnementen(): string {
  if (S.ontbreekt.abonnementen) return meldingen();
  const nu = new Date();
  const tel = { lopend: 0, overig: 0, alle: 0 } as Record<string, number>;
  for (const a of S.abos) {
    if (a.sandbox && !S.af.sandbox) continue;
    const s = R.statusVan(a, nu);
    tel[s] = (tel[s] ?? 0) + 1;
    tel.alle++;
    if (LOPEND.includes(s)) tel.lopend++;
    if (s === 'eenmalig' || s === 'cadeau') tel.overig++;
  }
  const chips: [string, string][] = [
    ['lopend', 'Lopend'], ['actief', 'Actief'], ['proef', 'Proef'], ['opgezegd', 'Opgezegd'],
    ['betaalprobleem', 'Betaalprobleem'], ['verlopen', 'Verlopen'], ['terugbetaald', 'Terugbetaald'],
    ['overig', 'Eenmalig en cadeau'], ['alle', 'Alle'],
  ];
  return `${meldingen()}
    <div class="flex flex-wrap gap-2">${chips.map(([id, naam]) => `
      <button data-actie="abo-status" data-status="${id}" class="rounded-full border px-3 py-1 text-sm font-semibold ${S.af.status === id ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white hover:border-merk'}">${naam} <span class="tabular-nums opacity-70">${tel[id] ?? 0}</span></button>`).join('')}
    </div>
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <input data-invoer="abo-zoek" value="${esc(S.af.zoek)}" type="search" placeholder="Zoek op e-mail, klantnummer, land of ordernummer" class="${veld} w-full sm:w-96" />
      <select data-keuze="abo-periode" class="${veld}" aria-label="Looptijd">
        ${[['alle', 'Maand en jaar'], ['maand', 'Alleen maand'], ['jaar', 'Alleen jaar']].map(([v, n]) => `<option value="${v}"${S.af.periode === v ? ' selected' : ''}>${n}</option>`).join('')}
      </select>
      <select data-keuze="abo-sorteer" class="${veld}" aria-label="Sorteren">
        ${[['volgende', 'Op volgende afschrijving'], ['nieuwste', 'Nieuwste eerst'], ['omzet', 'Meeste betaald eerst']].map(([v, n]) => `<option value="${v}"${S.af.sorteer === v ? ' selected' : ''}>${n}</option>`).join('')}
      </select>
      <label class="flex items-center gap-2 text-sm text-slate-600"><input data-keuze="abo-sandbox" type="checkbox"${S.af.sandbox ? ' checked' : ''} /> Testaankopen tonen</label>
      <button data-actie="abo-csv" class="${knop} ml-auto">Download als CSV</button>
    </div>
    <div id="abo-tabel" class="mt-4 rounded-xl border border-slate-200 bg-white">${aboTabel()}</div>`;
}

function toonLade(id: string) {
  const a = S.abos.find((x) => x.id === id);
  if (!a) return;
  const nu = new Date();
  const s = R.statusVan(a, nu);
  const p = R.prijsEur(a, S.kader);
  const ev = S.perAbo.get(a.id) ?? [];
  const b = betaaldDoor(a);
  const tickets = S.tickets.filter((t) => (a.user_id && t.user_id === a.user_id) || (a.email && t.email.toLowerCase() === a.email.toLowerCase()));
  const rij = (label: string, waarde: string) => `<div class="flex gap-3 py-1.5"><dt class="w-40 flex-none text-slate-500">${label}</dt><dd class="min-w-0 flex-1 break-words">${waarde}</dd></div>`;
  let einde = '';
  if (a.verloopt_op) {
    einde = R.verlengt(a, nu)
      ? rij('Volgende afschrijving', `${dag(a.verloopt_op)} (${afstand(a.verloopt_op)}), ${euro(p.bedrag, p.geschat)}`)
      : rij(s === 'betaalprobleem' ? 'Betaalde periode tot' : LOPEND.includes(s) ? 'Eindigt op' : 'Liep af op', `${dag(a.verloopt_op)} (${afstand(a.verloopt_op)})`);
  }
  $('lade-inhoud').innerHTML = `
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="break-words text-lg font-extrabold">${esc(klantNaam(a))}</h2>
        <p class="mt-1">${statusBadge(s)} <span class="text-sm text-slate-600">${esc(periodeNaam(a.periode))}abonnement${a.sandbox ? ', testaankoop' : ''}</span></p>
      </div>
      <button data-actie="lade-dicht" class="${knop}">Sluiten</button>
    </div>
    <dl class="mt-5 divide-y divide-slate-100 text-sm">
      ${rij('Prijs per periode', `${euro(p.bedrag, p.geschat)}${p.geschat && p.bedrag !== null ? ' <span class="text-slate-500">(schatting: nog geen betaling in euro ontvangen)</span>' : ''}`)}
      ${rij('Gestart op', dag(a.gestart_op))}
      ${rij('Lopende periode vanaf', dag(a.periode_start))}
      ${einde}
      ${a.opgezegd_op ? rij('Opgezegd op', `${dag(a.opgezegd_op)}${a.opzegreden ? `, ${esc(REDEN[a.opzegreden] ?? a.opzegreden)}` : ''}`) : ''}
      ${a.betaalprobleem_op ? rij('Betaling mislukt op', `${dag(a.betaalprobleem_op)}${a.respijt_tot ? `, toegang tot ${dag(a.respijt_tot)}` : ''}`) : ''}
      ${a.terugbetaald_op ? rij('Terugbetaald op', dag(a.terugbetaald_op)) : ''}
      ${rij('Betaald tot nu toe', b.n ? `${euro(b.bruto)} in ${b.n} betaling${b.n === 1 ? '' : 'en'}, netto ongeveer ${euro(b.bruto * S.factor.factor)}` : 'Geen betalingen via de webhook ontvangen')}
      ${rij('Land', esc(a.land ?? 'onbekend'))}
      ${rij('Winkel', esc(a.store === 'play_store' ? 'Google Play' : a.store ?? 'onbekend'))}
      ${rij('Product', `${esc(a.product)}${a.plan ? ` (${esc(a.plan)})` : ''}`)}
      ${rij('Ordernummer', a.store_transactie ? `<span class="font-mono text-xs">${esc(a.store_transactie)}</span>` : '-')}
      ${rij('Account', a.email ? `<a class="text-merk underline" href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : 'Geen account: gekocht zonder in te loggen')}
      ${rij('Klantnummer', `<span class="break-all font-mono text-xs">${esc(a.klant_id)}</span>`)}
      ${rij('Gegevens van', `${dagTijd(a.status_op)} (${a.gesynchroniseerd_op ? 'synchronisatie' : 'webhook'})`)}
    </dl>
    <div class="mt-4 flex flex-wrap items-center gap-2">
      <button data-actie="abo-ververs" data-id="${esc(a.id)}" class="${knop}"${fnWerkt() ? '' : ' disabled'}>Opnieuw ophalen bij RevenueCat</button>
      <span id="lade-melding" class="text-sm text-slate-500"></span>
    </div>
    <h3 class="mt-7 font-bold">Geschiedenis</h3>
    ${ev.length === 0 ? '<p class="mt-2 text-sm text-slate-500">Nog geen berichten. De geschiedenis begint bij het eerste bericht na het instellen van de webhook.</p>' : `<ol class="mt-2 divide-y divide-slate-100 text-sm">${ev.map((e) => `
      <li class="flex items-baseline gap-3 py-2">
        <span class="w-36 flex-none text-xs tabular-nums text-slate-500">${dagTijd(e.event_op)}</span>
        <span class="min-w-0 flex-1">${esc(eventNaam(e))}${e.reden && e.type !== 'CANCELLATION' ? `<span class="text-slate-500">, ${esc(REDEN[e.reden] ?? e.reden)}</span>` : ''}</span>
        ${e.prijs ? `<span class="font-semibold tabular-nums ${e.prijs < 0 ? 'text-red-700' : ''}">${esc(e.valuta === 'EUR' ? euro(e.prijs) : `${e.prijs} ${e.valuta ?? ''}`)}</span>` : ''}
      </li>`).join('')}</ol>`}
    ${tickets.length ? `<h3 class="mt-7 font-bold">Supportberichten</h3><ul class="mt-2 divide-y divide-slate-100 text-sm">${tickets.map((t) => `
      <li><button data-actie="ticket-open" data-id="${esc(t.id)}" class="flex w-full items-center gap-3 py-2 text-left hover:text-merk">
        <span class="min-w-0 flex-1 truncate">${esc(t.onderwerp)}</span>${badge(TICKET_STATUS[t.status] ?? t.status, TICKET_KLEUR[t.status] ?? '')}
        <span class="text-xs text-slate-500">${dag(t.created_at)}</span></button></li>`).join('')}</ul>` : ''}`;
  $('lade').classList.remove('hidden');
}

function downloadCsv() {
  const nu = new Date();
  const kop = ['Klant', 'E-mail', 'Klantnummer', 'Land', 'Looptijd', 'Status', 'Prijs (EUR)', 'Gestart op', 'Volgende afschrijving of einde', 'Verlengt', 'Opgezegd op', 'Betaald bruto (EUR)', 'Betalingen', 'Ordernummer', 'Testaankoop'];
  const cel = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const datum = (s: string | null) => (s ? new Date(s).toISOString().slice(0, 10) : '');
  const nl = (n: number | null) => (n === null ? '' : n.toFixed(2).replace('.', ','));
  const regels = gefilterdeAbos().map((a) => {
    const b = betaaldDoor(a);
    return [klantNaam(a), a.email ?? '', a.klant_id, a.land ?? '', periodeNaam(a.periode), R.STATUS_NAAM[R.statusVan(a, nu)],
      nl(R.prijsEur(a, S.kader).bedrag), datum(a.gestart_op), datum(a.verloopt_op), R.verlengt(a, nu) ? 'ja' : 'nee',
      datum(a.opgezegd_op), nl(b.bruto), b.n, a.store_transactie ?? '', a.sandbox ? 'ja' : 'nee'].map(cel).join(';');
  });
  const blob = new Blob(['\ufeff' + [kop.map(cel).join(';'), ...regels].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `abonnementen-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------------------
// Inkomsten
// ---------------------------------------------------------------------------

/// Gestapelde staven per maand: wat wij houden, wat naar Google gaat, wat
/// belasting is. Samen de hoogte van de staaf: wat klanten betaalden.
function grafiek(): string {
  const rijen = [...S.cijfers]
    .filter((c) => c.bruto !== null && c.na_btw !== null && c.netto !== null)
    .sort((a, b) => (a.maand < b.maand ? -1 : 1))
    .slice(-12);
  if (rijen.length === 0) return '';
  const B = 720, H = 250, links = 58, onder = 28, boven = 22;
  const hoogste = Math.max(...rijen.map((c) => c.bruto as number), 1);
  const stap = [1, 2, 2.5, 5, 10].map((m) => m * 10 ** Math.floor(Math.log10(hoogste / 3))).find((s) => hoogste / s <= 4) ?? hoogste;
  const top = Math.ceil(hoogste / stap) * stap;
  const y = (v: number) => boven + (H - boven - onder) * (1 - v / top);
  const vak = (B - links - 8) / rijen.length;
  const breed = Math.min(34, vak * 0.62);
  const lijnen: string[] = [];
  for (let v = 0; v <= top + 1e-9; v += stap) {
    lijnen.push(`<line x1="${links}" x2="${B - 4}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94a3b8' : '#e2e8f0'}" stroke-width="1"/>
      <text x="${links - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#64748b">€ ${esc(new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }).format(v))}</text>`);
  }
  const staven = rijen.map((c, i) => {
    const x = links + vak * i + (vak - breed) / 2;
    const delen: [number, string][] = [
      [c.netto as number, 'var(--reeks-1)'],
      [(c.na_btw as number) - (c.netto as number), 'var(--reeks-2)'],
      [(c.bruto as number) - (c.na_btw as number), 'var(--reeks-3)'],
    ];
    let onderkant = 0;
    const blokken = delen.map(([waarde, kleur], n) => {
      const w = Math.max(0, waarde);
      const y1 = y(onderkant + w);
      // twee pixels wit tussen de delen, zodat ze ook zonder kleur te scheiden zijn
      const h = Math.max(0, y(onderkant) - y1 - (n > 0 ? 2 : 0));
      onderkant += w;
      if (h <= 0) return '';
      const laatste = n === delen.length - 1;
      return laatste && h >= 6
        ? `<path d="M${x},${y1 + h} V${y1 + 4} Q${x},${y1} ${x + 4},${y1} H${x + breed - 4} Q${x + breed},${y1} ${x + breed},${y1 + 4} V${y1 + h} Z" fill="${kleur}"/>`
        : `<rect x="${x}" y="${y1}" width="${breed}" height="${h}" fill="${kleur}"/>`;
    }).join('');
    const tip = `${maandNaam(c.maand.slice(0, 7))}|${euro(c.bruto)}|${euro((c.bruto as number) - (c.na_btw as number))}|${euro((c.na_btw as number) - (c.netto as number))}|${euro(c.netto)}`;
    return `<g class="staaf" tabindex="0" data-tip="${esc(tip)}" data-x="${x + breed / 2}">
      <rect x="${links + vak * i}" y="${boven}" width="${vak}" height="${H - boven - onder}" fill="transparent"/>
      ${blokken}
      <text x="${x + breed / 2}" y="${H - 9}" text-anchor="middle" font-size="11" fill="#64748b">${esc(maandNaam(c.maand.slice(0, 7), true))}</text>
      ${i === rijen.length - 1 ? `<text x="${x + breed / 2}" y="${y(c.bruto as number) - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#0B1020">${esc(euro(c.bruto))}</text>` : ''}
    </g>`;
  }).join('');
  const sleutel = (kleur: string, naam: string) => `<span class="inline-flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-sm" style="background:${kleur}"></span>${naam}</span>`;
  return `<div class="grafiek relative px-4 pb-3 pt-4">
    <div class="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
      ${sleutel('var(--reeks-1)', 'Netto voor ons')}${sleutel('var(--reeks-2)', 'Commissie Google')}${sleutel('var(--reeks-3)', 'Btw')}
    </div>
    <svg viewBox="0 0 ${B} ${H}" class="w-full" role="img" aria-label="Omzet per maand, verdeeld in netto, commissie en btw. De cijfers staan in de tabel eronder.">${lijnen.join('')}${staven}</svg>
    <div id="tip" class="pointer-events-none absolute z-10 hidden rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-soft"></div>
  </div>`;
}

function toonInkomsten(): string {
  if (S.ontbreekt.abonnementen) return meldingen();
  const nu = new Date();
  const deze = R.maandSleutel(nu);
  const vorige = R.maandSleutel(new Date(nu.getFullYear(), nu.getMonth() - 1, 1));
  const cijfer = (m: string) => S.cijfers.find((c) => c.maand.slice(0, 7) === m);
  const uitBerichten = R.omzetUitBerichten(S.events, S.kader);
  const f = S.factor;
  const factorUitleg = f.bron === 'revenuecat' ? 'gemeten over de laatste afgesloten maand bij RevenueCat'
    : f.bron === 'berichten' ? 'gemeten over de betalingen die via de webhook binnenkwamen'
    : 'aanname voor Nederland: 21% btw in de prijs en 15% commissie voor Google';

  const tegels = [
    tegel(`Netto ${maandNaam(deze)}`, cijfer(deze)?.netto != null ? euro(cijfer(deze)!.netto) : '-', cijfer(deze)?.bruto != null ? `Bruto ${euro(cijfer(deze)!.bruto)}, tot en met vandaag` : 'Nog geen cijfers'),
    tegel(`Netto ${maandNaam(vorige)}`, cijfer(vorige)?.netto != null ? euro(cijfer(vorige)!.netto) : '-', cijfer(vorige)?.bruto != null ? `Bruto ${euro(cijfer(vorige)!.bruto)}` : 'Nog geen cijfers'),
    tegel('Verwacht volgende maand', S.verwacht[1] ? euro(S.verwacht[1].bruto * f.factor, true) : '-', S.verwacht[1] ? `Netto, uit ${S.verwacht[1].aantal} verlengingen` : ''),
    tegel('Wij houden over', `${(f.factor * 100).toFixed(1).replace('.', ',')}%`, `Van elke betaalde euro; ${factorUitleg}`),
  ];

  const maanden = [...new Set([...S.cijfers.map((c) => c.maand.slice(0, 7)), ...uitBerichten.keys()])].sort().reverse().slice(0, 14);
  const cel = 'px-3 py-2 text-right tabular-nums';
  const maandTabel = maanden.length === 0 ? leeg(S.omzetBezig ? 'De cijfers worden opgehaald bij RevenueCat.' : 'Nog geen omzetcijfers. Die komen van RevenueCat zodra de koppeling werkt (Systeem).') : `
    <div class="overflow-x-auto"><table class="w-full min-w-[680px] text-sm">
      <thead><tr class="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
        <th class="px-4 py-2 text-left font-semibold">Maand</th><th class="${cel} font-semibold">Bruto</th><th class="${cel} font-semibold">Btw</th>
        <th class="${cel} font-semibold">Commissie Google</th><th class="${cel} font-semibold">Netto</th><th class="${cel} font-semibold">Betalingen</th><th class="${cel} pr-4 font-semibold">Terugbetaald</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">${maanden.map((m) => {
        const c = cijfer(m);
        const e = uitBerichten.get(m);
        const heeft = c && c.bruto !== null && c.na_btw !== null && c.netto !== null;
        return `<tr>
          <td class="whitespace-nowrap px-4 py-2 font-semibold">${esc(maandNaam(m))}${m === deze ? ' <span class="font-normal text-slate-500">(loopt nog)</span>' : ''}</td>
          <td class="${cel}">${heeft ? euro(c!.bruto) : e ? euro(e.bruto + e.terug, true) : '-'}</td>
          <td class="${cel}">${heeft ? euro((c!.bruto as number) - (c!.na_btw as number)) : '-'}</td>
          <td class="${cel}">${heeft ? euro((c!.na_btw as number) - (c!.netto as number)) : '-'}</td>
          <td class="${cel} font-bold">${heeft ? euro(c!.netto) : e?.netto != null ? euro(e.netto, true) : '-'}</td>
          <td class="${cel}">${e ? e.betalingen : '-'}</td>
          <td class="${cel} pr-4">${e && e.terugbetalingen ? `${e.terugbetalingen} (${euro(e.terug)})` : '-'}</td>
        </tr>`;
      }).join('')}</tbody></table></div>
      <p class="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-500">Bedragen komen van RevenueCat, omgerekend naar euro. Aantallen betalingen komen uit de berichten van de webhook en beginnen dus op de dag dat die is ingesteld. Een bedrag met ≈ is opgeteld uit losse berichten omdat het maandcijfer ontbreekt.</p>`;

  const totaal = S.verwacht.reduce((t, v) => ({ aantal: t.aantal + v.aantal, bruto: t.bruto + v.bruto, proef: t.proef + v.proefBruto }), { aantal: 0, bruto: 0, proef: 0 });
  const verwachtTabel = `<div class="overflow-x-auto"><table class="w-full min-w-[600px] text-sm">
      <thead><tr class="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
        <th class="px-4 py-2 text-left font-semibold">Maand</th><th class="${cel} font-semibold">Verlengingen</th><th class="${cel} font-semibold">Bruto</th>
        <th class="${cel} font-semibold">Netto</th><th class="${cel} pr-4 font-semibold">Extra als proefklanten blijven</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">${S.verwacht.map((v, i) => `<tr>
        <td class="whitespace-nowrap px-4 py-2 font-semibold">${esc(maandNaam(v.maand))}${i === 0 ? ' <span class="font-normal text-slate-500">(vanaf vandaag)</span>' : ''}</td>
        <td class="${cel}">${v.aantal}</td><td class="${cel}">${euro(v.bruto, v.geschat && v.bruto > 0)}</td>
        <td class="${cel} font-bold">${euro(v.bruto * f.factor, v.bruto > 0)}</td>
        <td class="${cel} pr-4">${v.proefAantal ? `${euro(v.proefBruto * f.factor, true)} (${v.proefAantal})` : '-'}</td></tr>`).join('')}
        <tr class="bg-mist font-bold"><td class="px-4 py-2">Twaalf maanden</td><td class="${cel}">${totaal.aantal}</td><td class="${cel}">${euro(totaal.bruto)}</td>
        <td class="${cel}">${euro(totaal.bruto * f.factor, true)}</td><td class="${cel} pr-4">${totaal.proef ? euro(totaal.proef * f.factor, true) : '-'}</td></tr>
      </tbody></table></div>
      <p class="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-500">Dit is wat binnenkomt als iedereen die nu betaalt en niet heeft opgezegd blijft, en er niemand bijkomt. Opgezegde abonnementen en abonnementen met een betaalprobleem tellen niet mee. Een maandabonnement telt elke maand, een jaarabonnement in de maand van verlenging.</p>`;

  const betalingen = S.events.filter((e) => !e.sandbox && e.prijs).slice(0, 60);
  const betalingenHtml = betalingen.length === 0 ? leeg('Nog geen betalingen via de webhook ontvangen.') : `<div class="overflow-x-auto"><table class="w-full min-w-[640px] text-sm">
      <thead><tr class="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
        <th class="px-4 py-2 font-semibold">Datum</th><th class="px-3 py-2 font-semibold">Klant</th><th class="px-3 py-2 font-semibold">Soort</th>
        <th class="${cel} font-semibold">Betaald</th><th class="${cel} pr-4 font-semibold">Netto</th></tr></thead>
      <tbody class="divide-y divide-slate-100">${betalingen.map((e) => {
        const a = S.abos.find((x) => x.id === e.abonnement_id);
        const netto = e.valuta === 'EUR' && e.btw_deel !== null && e.commissie_deel !== null ? (e.prijs as number) * (1 - e.btw_deel - e.commissie_deel) : null;
        return `<tr${a ? ` data-actie="abo" data-id="${esc(a.id)}" class="cursor-pointer hover:bg-mist"` : ''}>
          <td class="px-4 py-2 tabular-nums">${dagTijd(e.event_op)}</td>
          <td class="px-3 py-2"><span class="block max-w-[220px] truncate">${esc(klantNaam({ email: a?.email ?? null, klant_id: e.klant_id ?? '' }))}</span></td>
          <td class="px-3 py-2">${esc(eventNaam(e))}</td>
          <td class="${cel} ${(e.prijs as number) < 0 ? 'text-red-700' : ''}">${esc(e.valuta === 'EUR' ? euro(e.prijs) : `${e.prijs} ${e.valuta ?? ''}`)}</td>
          <td class="${cel} pr-4">${netto === null ? '-' : euro(netto, true)}</td></tr>`;
      }).join('')}</tbody></table></div>`;

  const g = grafiek();
  return `${meldingen()}
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">${tegels.join('')}</div>
    <div class="mt-5">${uitbetalingBlok()}</div>
    <div class="mt-5">${blok('Omzet per maand', `${g}${maandTabel}`, S.omzetBezig ? '<span class="text-xs text-slate-500">Cijfers worden opgehaald</span>' : '')}</div>
    <div class="mt-5">${blok('Verwachte inkomsten', verwachtTabel)}</div>
    <div class="mt-5">${blok('Laatste betalingen', betalingenHtml)}</div>`;
}

// ---------------------------------------------------------------------------
// Support
// ---------------------------------------------------------------------------

function gefilterdeTickets(): Ticket[] {
  const z = S.tf.zoek.trim().toLowerCase();
  return S.tickets.filter((t) => {
    if (S.tf.status === 'open' && !(t.status === 'nieuw' || t.status === 'in_behandeling')) return false;
    if (S.tf.status !== 'open' && S.tf.status !== 'alle' && t.status !== S.tf.status) return false;
    if (z && ![t.onderwerp, t.email, t.bericht, t.antwoord].some((x) => (x ?? '').toLowerCase().includes(z))) return false;
    return true;
  });
}

function ticketLijst(): string {
  const rijen = gefilterdeTickets();
  if (rijen.length === 0) return leeg('Geen berichten in deze weergave.');
  return `<ul class="divide-y divide-slate-100">${rijen.map((t) => `
    <li><button data-actie="ticket" data-id="${esc(t.id)}" class="block w-full px-4 py-3 text-left hover:bg-mist ${S.ticket === t.id ? 'bg-mist' : ''}">
      <span class="flex items-center gap-2"><span class="min-w-0 flex-1 truncate font-semibold">${esc(t.onderwerp)}</span>${badge(TICKET_STATUS[t.status] ?? t.status, TICKET_KLEUR[t.status] ?? '')}</span>
      <span class="mt-0.5 block truncate text-xs text-slate-500">${esc(t.email)} · ${esc(CATEGORIE[t.categorie] ?? t.categorie)} · ${afstand(t.created_at)}</span>
    </button></li>`).join('')}</ul>`;
}

function ticketDetail(): string {
  const t = S.tickets.find((x) => x.id === S.ticket);
  if (!t) return leeg('Kies links een bericht.');
  const nu = new Date();
  const abo = S.abos.filter((a) => !a.sandbox && ((t.user_id && a.user_id === t.user_id) || (a.email && a.email.toLowerCase() === t.email.toLowerCase())))
    .sort((a, b) => (LOPEND.includes(R.statusVan(a, nu)) ? 0 : 1) - (LOPEND.includes(R.statusVan(b, nu)) ? 0 : 1))[0];
  const eerder = S.tickets.filter((x) => x.id !== t.id && x.email.toLowerCase() === t.email.toLowerCase());
  const klant = abo
    ? `<button data-actie="abo" data-id="${esc(abo.id)}" class="text-left hover:text-merk">${statusBadge(R.statusVan(abo, nu))} ${esc(periodeNaam(abo.periode))}abonnement sinds ${dag(abo.gestart_op)}</button>`
    : S.ontbreekt.abonnementen ? 'Abonnementen zijn nog niet gekoppeld' : `Geen abonnement gevonden bij dit e-mailadres${t.user_id ? '' : '. Het bericht is zonder account verstuurd, dus een aankoop zonder account vinden we zo niet terug'}`;
  return `<div class="p-5">
    <div class="flex flex-wrap items-start gap-2">
      <h2 class="min-w-0 flex-1 break-words text-lg font-extrabold">${esc(t.onderwerp)}</h2>
      ${badge(CATEGORIE[t.categorie] ?? t.categorie, 'bg-slate-100 text-slate-700')}
    </div>
    <p class="mt-1 text-sm text-slate-500">
      <a class="text-merk underline" href="mailto:${esc(t.email)}?subject=${encodeURIComponent('Re: ' + t.onderwerp)}">${esc(t.email)}</a>
      · ${dagTijd(t.created_at)} · versie ${esc(t.app_versie ?? '?')} · ${esc(t.platform ?? '?')} · ${esc(t.land ?? '?')}/${esc(t.taal ?? '?')}
    </p>
    <div class="mt-3 rounded-lg bg-mist px-3 py-2 text-sm">
      <p><span class="text-slate-500">Abonnement:</span> ${klant}</p>
      ${eerder.length ? `<p class="mt-1"><span class="text-slate-500">Eerdere berichten:</span> ${eerder.map((x) => `<button data-actie="ticket" data-id="${esc(x.id)}" class="mr-2 text-merk underline">${esc(x.onderwerp)}</button>`).join('')}</p>` : ''}
    </div>
    <p class="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed">${esc(t.bericht)}</p>

    <div class="mt-6 flex flex-wrap items-center gap-2">
      <label for="antwoord" class="font-bold">Antwoord</label>
      <select data-keuze="sjabloon" class="${veld} ml-auto" aria-label="Standaardantwoord invoegen">
        <option value="">Standaardantwoord invoegen</option>
        ${SJABLONEN.map((s) => `<option value="${esc(s.id)}">${esc(s.naam)}</option>`).join('')}
      </select>
    </div>
    <textarea id="antwoord" rows="8" class="mt-2 w-full rounded-lg border border-slate-300 p-3 text-[15px] leading-relaxed" placeholder="Je antwoord. De gebruiker leest het in de app.">${esc(t.antwoord ?? '')}</textarea>
    ${t.beantwoord_op ? `<p class="mt-1 text-xs text-slate-500">Laatst beantwoord op ${dagTijd(t.beantwoord_op)}</p>` : ''}
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <button data-actie="ticket-verstuur" class="${knopVol}">${t.antwoord ? 'Antwoord bijwerken' : 'Antwoord versturen'}</button>
      <select id="ticket-status" class="${veld}" aria-label="Status">
        ${Object.entries(TICKET_STATUS).map(([k, v]) => `<option value="${k}"${k === t.status ? ' selected' : ''}>${v}</option>`).join('')}
      </select>
      <button data-actie="ticket-status" class="${knop}">Alleen status opslaan</button>
      <button data-actie="ticket-weg" class="ml-auto text-sm text-slate-500 underline hover:text-red-700">Verwijderen</button>
    </div>
    <p id="ticket-melding" class="mt-2 min-h-[1.25rem] text-sm text-emerald-700"></p>

    ${S.ontbreekt.notities ? '' : `<div class="mt-4 border-t border-slate-100 pt-4">
      <label for="notitie" class="font-bold">Interne notitie</label>
      <p class="text-xs text-slate-500">Alleen zichtbaar in dit paneel, nooit voor de gebruiker.</p>
      <textarea id="notitie" rows="3" class="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm">${esc(S.notities.get(t.id) ?? '')}</textarea>
      <button data-actie="notitie" class="${knop} mt-2">Notitie opslaan</button>
      <span id="notitie-melding" class="ml-2 text-sm text-emerald-700"></span>
    </div>`}
  </div>`;
}

function toonSupport(): string {
  const tel = (f: (t: Ticket) => boolean) => S.tickets.filter(f).length;
  const tabs: [string, string, number][] = [
    ['open', 'Openstaand', openTickets()],
    ['beantwoord', 'Beantwoord', tel((t) => t.status === 'beantwoord')],
    ['gesloten', 'Afgerond', tel((t) => t.status === 'gesloten')],
    ['alle', 'Alles', S.tickets.length],
  ];
  return `<div class="flex flex-wrap items-center gap-2">
      ${tabs.map(([id, naam, n]) => `<button data-actie="ticket-filter" data-status="${id}" class="rounded-full border px-3 py-1 text-sm font-semibold ${S.tf.status === id ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white hover:border-merk'}">${naam} <span class="tabular-nums opacity-70">${n}</span></button>`).join('')}
      <input data-invoer="ticket-zoek" value="${esc(S.tf.zoek)}" type="search" placeholder="Zoek in berichten" class="${veld} ml-auto w-full sm:w-72" />
    </div>
    <div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div id="ticket-lijst" class="min-w-0 rounded-xl border border-slate-200 bg-white lg:max-h-[78vh] lg:overflow-y-auto">${ticketLijst()}</div>
      <div id="ticket-detail" class="min-w-0 rounded-xl border border-slate-200 bg-white">${ticketDetail()}</div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Gebruikers
// ---------------------------------------------------------------------------

function gebruikersTabel(): string {
  if (S.gebruikersOntbreekt) return leeg('De gebruikerslijst komt beschikbaar na het uitvoeren van het SQL-script (Systeem).');
  if (S.gebruikers === null) return leeg('Laden.');
  if (S.gebruikers.length === 0) return leeg('Geen accounts gevonden.');
  const nu = new Date();
  const totaal = S.gebruikers[0]?.totaal ?? S.gebruikers.length;
  return `<div class="overflow-x-auto"><table class="w-full min-w-[760px] text-sm">
    <thead><tr class="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
      <th class="px-4 py-2 font-semibold">E-mail</th><th class="px-3 py-2 font-semibold">Premium</th><th class="px-3 py-2 font-semibold">Aangemaakt</th>
      <th class="px-3 py-2 font-semibold">Laatst ingelogd</th><th class="px-3 py-2 text-right font-semibold">Voertuigen</th>
      <th class="px-3 py-2 text-right font-semibold">Ritten</th><th class="px-3 py-2 font-semibold">Laatste rit</th><th class="px-4 py-2 text-right font-semibold">Berichten</th>
    </tr></thead>
    <tbody class="divide-y divide-slate-100">${S.gebruikers.map((g) => {
      const abo = S.abos.filter((a) => !a.sandbox && a.user_id === g.id).sort((a, b) => (LOPEND.includes(R.statusVan(a, nu)) ? 0 : 1) - (LOPEND.includes(R.statusVan(b, nu)) ? 0 : 1))[0];
      return `<tr${abo ? ` data-actie="abo" data-id="${esc(abo.id)}" class="cursor-pointer hover:bg-mist"` : ''}>
        <td class="px-4 py-2"><span class="block max-w-[280px] truncate font-semibold">${esc(g.email ?? '(geen e-mail)')}</span>${g.bevestigd ? '' : '<span class="text-xs text-amber-800">e-mail niet bevestigd</span>'}</td>
        <td class="px-3 py-2">${abo ? statusBadge(R.statusVan(abo, nu)) : '<span class="text-slate-400">nee</span>'}</td>
        <td class="px-3 py-2 tabular-nums">${dag(g.aangemaakt_op)}</td>
        <td class="px-3 py-2 tabular-nums">${g.laatst_ingelogd ? afstand(g.laatst_ingelogd) : 'nooit'}</td>
        <td class="px-3 py-2 text-right tabular-nums">${g.voertuigen}</td>
        <td class="px-3 py-2 text-right tabular-nums">${g.ritten}</td>
        <td class="px-3 py-2 tabular-nums">${g.laatste_rit ? afstand(g.laatste_rit) : '-'}</td>
        <td class="px-4 py-2 text-right tabular-nums">${g.tickets || '-'}</td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-500">${S.gebruikers.length} van ${totaal} accounts. Voertuigen en ritten staan alleen in de database bij wie cloudback-up gebruikt; de app werkt ook zonder account, die gebruikers staan hier niet.</p>`;
}

function toonGebruikers(): string {
  return `<input data-invoer="gebruiker-zoek" value="${esc(S.gz)}" type="search" placeholder="Zoek op e-mailadres" class="${veld} w-full sm:w-96" />
    <div id="gebruikers-tabel" class="mt-4 rounded-xl border border-slate-200 bg-white">${gebruikersTabel()}</div>`;
}

async function laadGebruikers() {
  const r = await S.bron.gebruikers(S.gz.trim());
  S.gebruikersOntbreekt = r.ontbreekt || (!!r.fout && r.rijen.length === 0);
  S.gebruikers = r.rijen;
  const el = document.getElementById('gebruikers-tabel');
  if (el) el.innerHTML = gebruikersTabel();
}

// ---------------------------------------------------------------------------
// Systeem
// ---------------------------------------------------------------------------

function syncTekst(): string {
  const s = S.sync;
  if (!s) return '';
  if (s.fout) return `Gestopt: ${esc(foutUitleg(s.fout))}. ${s.verwerkt} klanten nagelopen.`;
  return `${s.klaar ? 'Klaar.' : 'Bezig.'} ${s.verwerkt} klanten nagelopen, ${s.gevonden} met een aankoop${s.fouten ? `, ${s.fouten} mislukt` : ''}.`;
}

function foutUitleg(f: string): string {
  return ({
    'niet-uitgerold': 'de functie staat niet op de server of is niet herstart',
    'niet-ingelogd': 'je sessie is verlopen, log opnieuw in',
    'geen-beheerder': 'dit account staat niet in de tabel admins',
    'sleutel-ontbreekt': 'een sleutel van RevenueCat ontbreekt op de server',
    'revenuecat': 'RevenueCat weigerde het verzoek; controleer de sleutel en de rechten',
    'revenuecat-onbereikbaar': 'RevenueCat was niet bereikbaar',
    'sleutel-ongeldig': 'dit lijkt geen sleutel: plak hem in zijn geheel, zonder spaties',
    'project-ongeldig': 'het project-id klopt niet: alleen letters en cijfers, zonder spaties',
    'sleutel-geweigerd': 'RevenueCat kent deze sleutel niet. Is het een sleutel voor API v2, en is hij volledig gekopieerd?',
    'sleutel-rechten': 'RevenueCat accepteert de sleutel maar hij mag geen klanten lezen. Zet bij de sleutel "Customer information" op lezen',
    'project-onbekend': 'RevenueCat kent dit project-id niet bij deze sleutel',
    'tabel-ontbreekt': 'de database mist een tabel. Voer het SQL-script opnieuw uit in Supabase Studio',
    'opslag-mislukt': 'opslaan in de database is mislukt',
    'staat-op-server': 'deze instellingen staan al op de server en gaan voor',
    'onbekende-actie': 'op de server staat nog een oudere versie van de functie. Zet het nieuwe bestand erop en herstart',
  } as Record<string, string>)[f] ?? f;
}

/// De twee dingen die je zelf moet doen om RevenueCat te koppelen: de sleutel
/// hier invullen, en het adres met het geheim in RevenueCat plakken. De sleutel
/// gaat rechtstreeks naar de server en komt niet meer terug in het paneel.
function koppelBlok(env: Record<string, boolean>, bron: Record<string, string | null>): string {
  const opServer = bron.v2 === 'server' && bron.project === 'server';
  const klaar = !!env.v2 && !!env.project;
  const stap1 = opServer
    ? '<p class="text-slate-600">De sleutel en het project-id staan als omgevingsvariabele op de server. Aanpassen kan alleen daar.</p>'
    : `<ol class="list-decimal space-y-1 pl-5 text-slate-600">
        <li>Open RevenueCat, kies het project en ga naar <strong>API keys</strong>.</li>
        <li>Maak een nieuwe <strong>secret API key</strong>, versie <strong>V2</strong>. Zet alleen <em>Customer information</em> en <em>Charts metrics</em> op lezen (read only); de rest mag dicht blijven.</li>
        <li>Kopieer de sleutel en plak hem hieronder. Het project-id staat in de adresbalk van RevenueCat, direct na <code>projects/</code>.</li>
      </ol>
      <div class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
        <label class="block"><span class="block font-semibold">Sleutel (API v2)</span>
          <input id="rc-sleutel" type="password" autocomplete="off" spellcheck="false" placeholder="${klaar ? 'Leeg laten om de huidige te houden' : 'sk_...'}" class="${veld} mt-1 w-full font-mono" /></label>
        <label class="block"><span class="block font-semibold">Project-id</span>
          <input id="rc-project" type="text" autocomplete="off" spellcheck="false" class="${veld} mt-1 w-full font-mono" /></label>
        <button data-actie="rc-opslaan" class="${knopVol}">Testen en opslaan</button>
      </div>
      <p id="rc-melding" class="mt-2 min-h-[1.25rem] font-semibold ${S.sleutelMelding && !S.sleutelMelding.goed ? 'text-red-700' : 'text-emerald-700'}" role="status">${S.sleutelMelding ? esc(S.sleutelMelding.tekst) : klaar ? 'Er is al een werkende sleutel opgeslagen. Invullen hoeft alleen als je hem wilt vervangen.' : ''}</p>`;

  const h = S.hook;
  let stap2: string;
  if (bron.webhook === 'server') {
    stap2 = '<p class="text-slate-600">Het geheim staat als omgevingsvariabele op de server (REVENUECAT_WEBHOOK_SECRET). Vul in RevenueCat dezelfde tekst in.</p>';
  } else if (h && h.geheim) {
    const kopie = (id: string, label: string, waarde: string) => `<label class="block"><span class="block font-semibold">${label}</span>
      <span class="mt-1 flex gap-2"><input id="${id}" readonly value="${esc(waarde)}" class="${veld} min-w-0 flex-1 font-mono" />
      <button data-actie="kopieer" data-doel="${id}" class="${knop}">Kopieer</button></span></label>`;
    stap2 = `<ol class="list-decimal space-y-1 pl-5 text-slate-600">
        <li>Open RevenueCat, ga naar <strong>Integrations</strong>, kies <strong>Webhooks</strong> en voeg een nieuwe toe.</li>
        <li>Plak het adres bij <strong>Webhook URL</strong> en het geheim bij <strong>Authorization header value</strong>.</li>
        <li>Laat de overige keuzes staan (alle berichten, productie en sandbox), sla op en stuur een testbericht.</li>
      </ol>
      <div class="mt-3 space-y-3">${kopie('hook-url', 'Webhook URL', String(h.url ?? ''))}${kopie('hook-geheim', 'Authorization header value', String(h.geheim))}</div>
      <p id="hook-melding" class="mt-2 min-h-[1.25rem] text-slate-600" role="status">Daarna hier op Verversen klikken: bij "Berichten van RevenueCat" hoort dan het testbericht te staan.</p>`;
  } else {
    stap2 = `<p class="text-slate-600">RevenueCat meldt elke aankoop, verlenging en opzegging aan het paneel. Daarvoor heeft het een adres en een geheim nodig.</p>
      <button data-actie="hook-toon" class="${knopVol} mt-3">${env.webhook ? 'Toon adres en geheim' : 'Maak geheim en toon de gegevens'}</button>
      <p id="hook-melding" class="mt-2 min-h-[1.25rem] font-semibold text-red-700" role="status"></p>`;
  }
  const stap3 = `<p class="text-slate-600">Als stap 1 gelukt is: haal alle bestaande abonnementen op met de knop <strong>Alle abonnementen synchroniseren</strong> hieronder.</p>`;
  const deel = (nr: number, titel: string, inhoud: string) => `<div class="px-4 py-4"><h3 class="font-bold">Stap ${nr}. ${titel}</h3><div class="mt-2">${inhoud}</div></div>`;
  return blok('RevenueCat koppelen', `<div class="divide-y divide-slate-100 text-sm">${deel(1, 'Sleutel van RevenueCat', stap1)}${deel(2, 'Webhook in RevenueCat', stap2)}${deel(3, 'Eerste keer ophalen', stap3)}</div>`);
}

async function bewaarSleutel() {
  const meld = (tekst: string, goed = false) => {
    S.sleutelMelding = { tekst, goed };
    const el = document.getElementById('rc-melding');
    if (el) {
      el.textContent = tekst;
      el.className = `mt-2 min-h-[1.25rem] font-semibold ${goed ? 'text-emerald-700' : 'text-red-700'}`;
    }
  };
  const sleutelEl = $<HTMLInputElement>('rc-sleutel');
  const v2 = sleutelEl.value.trim();
  const project = ($<HTMLInputElement>('rc-project')).value.trim();
  if (!v2 || !project) {
    meld('Vul de sleutel en het project-id allebei in.');
    return;
  }
  meld('Bezig met testen bij RevenueCat.', true);
  const r = await S.bron.functie('instellen', { v2, project });
  if (r.fout || !r.ok) {
    const uitleg = foutUitleg(String(r.fout ?? 'onbekend'));
    meld(r.wacht_ms ? 'RevenueCat vraagt even te wachten. Probeer het over een minuut opnieuw.' : `Niet opgeslagen: ${uitleg}${/[.?!]$/.test(uitleg) ? '' : '.'}`);
    return;
  }
  // De sleutel hoort na het opslaan nergens meer in de pagina te staan.
  sleutelEl.value = '';
  S.fn = await S.bron.functie('status');
  teken();
  meld(r.omzet_mag === false
    ? 'Opgeslagen. Let op: deze sleutel mag geen omzetcijfers lezen. Zet bij de sleutel in RevenueCat ook "Charts metrics" op lezen, anders blijft Inkomsten leeg.'
    : 'Opgeslagen en getest. Ga door met stap 2.', r.omzet_mag !== false);
  void achtergrond();
}

async function toonHook() {
  const r = await S.bron.functie('webhookgeheim');
  if (r.fout) {
    const el = document.getElementById('hook-melding');
    if (el) el.textContent = `Mislukt: ${foutUitleg(String(r.fout))}.`;
    return;
  }
  S.hook = r;
  S.fn = await S.bron.functie('status');
  teken();
}

function toonSysteem(): string {
  const env = (S.fn?.env ?? {}) as Record<string, boolean>;
  const hook = S.status.get('webhook');
  const sync = S.status.get('sync');
  const bron = (S.fn?.bron ?? {}) as Record<string, string | null>;
  const v2 = S.fn?.revenuecat_v2 as number | null | undefined;
  const regel = (goed: boolean | null, titel: string, uitleg: string) => `
    <li class="flex gap-3 px-4 py-3">
      <span class="mt-0.5 w-20 flex-none">${goed === null ? badge('Onbekend', 'bg-slate-100 text-slate-600') : goed ? badge('In orde', 'bg-emerald-50 text-emerald-800') : badge('Ontbreekt', 'bg-amber-50 text-amber-900')}</span>
      <span class="min-w-0 flex-1"><span class="block break-words font-semibold">${titel}</span><span class="block break-words text-sm text-slate-600">${uitleg}</span></span>
    </li>`;
  const fn = fnWerkt();
  const regels = [
    regel(!S.ontbreekt.abonnementen, 'Database', S.ontbreekt.abonnementen
      ? 'De tabellen voor abonnementen bestaan nog niet. Voer <code>backend/migration_2026-12-23_beheer.sql</code> uit in Supabase Studio (SQL Editor).'
      : 'De tabellen voor abonnementen, omzet en notities bestaan.'),
    regel(fn, 'Serverfunctie "beheer"', fn ? 'Bereikbaar en je bent herkend als beheerder.' : `Niet bereikbaar: ${esc(foutUitleg(String(S.fn?.fout ?? 'niet-uitgerold')))}. Zet <code>backend/edge/beheer/index.ts</code> op de server in <code>volumes/functions/beheer/</code> en herstart de functions-container.`),
    regel(fn ? !!env.v1 : null, 'Sleutel REVENUECAT_SECRET_KEY', 'Nodig om per klant de aankopen op te halen. Dit is de sleutel die het maandrapport al gebruikt.'),
    regel(fn ? !!env.v2 && !!env.project : null, 'Leessleutel van RevenueCat en project-id', fn && env.v2 && env.project
      ? (v2 === 200 ? `Ingevuld${bron.v2 === 'server' ? ' op de server' : ''}, en RevenueCat accepteert ze.` : `Ingevuld, maar RevenueCat antwoordt met ${esc(v2 ?? 'geen verbinding')}. ${v2 === 401 ? 'De sleutel klopt niet.' : v2 === 403 ? 'De sleutel mag geen klanten lezen.' : v2 === 404 ? 'Het project-id klopt niet.' : ''} Vul ze hieronder opnieuw in.`)
      : 'Nodig voor de omzetcijfers en om ook klanten zonder account te vinden. Vul ze hieronder in bij stap 1.'),
    regel(fn ? !!env.webhook : null, 'Geheim voor de webhook', fn && env.webhook
      ? 'Aangemaakt. RevenueCat moet hetzelfde geheim meesturen; zie stap 2 hieronder.'
      : 'Wordt aangemaakt zodra je hieronder bij stap 2 op de knop klikt.'),
    regel(hook ? true : (S.ontbreekt.abonnementen ? null : false), 'Berichten van RevenueCat', hook
      ? `Laatste bericht: ${esc(String(hook.waarde.type ?? ''))}, ${dagTijd(hook.bijgewerkt_op)}.`
      : 'Nog niets ontvangen. Vul in RevenueCat de gegevens van stap 2 in en stuur een testbericht.'),
    regel(sync ? true : (S.ontbreekt.abonnementen ? null : false), 'Synchronisatie', sync
      ? `Laatste volledige ronde: ${dagTijd(sync.bijgewerkt_op)}, via ${sync.waarde.bron === 'revenuecat' ? 'de klantenlijst van RevenueCat' : 'de accounts (alleen klanten met een account)'}.`
      : 'Nog niet gedaan. De eerste keer haalt alle bestaande abonnementen op; daarna houdt de webhook het bij.'),
  ];
  return `${S.bron.demo ? `<div class="mb-4">${melding('info', 'Dit is de demoweergave met verzonnen gegevens.')}</div>` : ''}
    ${blok('Koppeling met RevenueCat', `<ul class="divide-y divide-slate-100">${regels.join('')}</ul>`)}
    ${fn ? `<div class="mt-5">${koppelBlok(env, bron)}</div>` : ''}
    <div class="mt-5">${blok('Handmatig bijwerken', `<div class="space-y-4 px-4 py-4 text-sm">
      <div>
        <button data-actie="sync" class="${knopVol}"${fn && env.v1 && !(S.sync && !S.sync.klaar && !S.sync.fout) ? '' : ' disabled'}>Alle abonnementen synchroniseren</button>
        <p class="mt-2 text-slate-600">Loopt alle klanten van RevenueCat na en zet hun aankopen in het paneel. Doe dit een keer na het instellen, en daarna alleen als cijfers niet lijken te kloppen. Bij een paar duizend klanten duurt het enkele minuten; laat dit tabblad open.</p>
        <p id="sync-status" class="mt-1 font-semibold">${syncTekst()}</p>
      </div>
      <div class="border-t border-slate-100 pt-4">
        <button data-actie="omzet" class="${knop}"${fn && env.v2 && env.project && !S.omzetBezig ? '' : ' disabled'}>Omzetcijfers opnieuw ophalen</button>
        <p class="mt-2 text-slate-600">Haalt de laatste twaalf maanden opnieuw op bij RevenueCat. Gebeurt normaal vanzelf: de lopende maand elk uur, de vorige eens per dag.</p>
        <p id="omzet-status" class="mt-1 font-semibold">${S.omzetBezig ? 'Bezig.' : ''}</p>
      </div>
    </div>`)}</div>
    <div class="mt-5">${blok('Goed om te weten', `<ul class="list-disc space-y-2 px-8 py-4 text-sm leading-relaxed text-slate-700">
      <li>De bedragen komen van RevenueCat, die ze afleidt uit de aankopen bij Google. Wat Google werkelijk overmaakt staat in de Play Console bij Betalingen en kan een paar euro afwijken door wisselkoersen en late terugbetalingen.</li>
      <li>De sleutel van RevenueCat en het geheim van de webhook staan in de database in een tabel die alleen de serverfunctie kan lezen. Het paneel krijgt de sleutel nooit terug.</li>
      <li>De volledige stappen voor het inrichten staan in <code>backend/EDGE_FUNCTIES.md</code> in de app-repository.</li>
      <li>Wie geen beheerder is ziet niets, ook niet met het adres van deze pagina: de database geeft alleen gegevens aan accounts in de tabel <code>admins</code>.</li>
    </ul>`)}</div>`;
}

async function synchroniseer() {
  S.sync = { verwerkt: 0, gevonden: 0, fouten: 0, klaar: false, fout: null };
  const toon = () => {
    const el = document.getElementById('sync-status');
    if (el) el.textContent = syncTekst().replace(/<[^>]+>/g, '');
  };
  if (S.view === 'systeem') teken();
  let cursor: string | null = null;
  for (let ronde = 0; ronde < 5000; ronde++) {
    const r = await S.bron.functie('sync', { cursor });
    if (r.fout) {
      S.sync.fout = String(r.fout);
      break;
    }
    if (r.wacht_ms) {
      toon();
      await slaap(Math.min(Number(r.wacht_ms) || 5000, 60000) + 500);
      continue;
    }
    S.sync.verwerkt += Number(r.verwerkt) || 0;
    S.sync.gevonden += Number(r.met_aankoop) || 0;
    S.sync.fouten += Number(r.fouten) || 0;
    toon();
    if (r.klaar || !r.volgende) {
      S.sync.klaar = true;
      break;
    }
    cursor = String(r.volgende);
  }
  await laadAbonnementen();
  if (S.view === 'systeem' || S.view === 'overzicht') teken();
}

async function haalOmzet(alles: boolean) {
  if (S.omzetBezig || !fnWerkt() || !S.fn?.env?.v2 || !S.fn?.env?.project || S.ontbreekt.abonnementen) return;
  const nu = new Date();
  let rij = alles ? R.teVerversen([], nu, 12) : R.teVerversen(S.cijfers, nu, 12);
  if (rij.length === 0) return;
  S.omzetBezig = true;
  veiligTeken();
  for (let ronde = 0; ronde < 40 && rij.length > 0; ronde++) {
    const r = await S.bron.functie('omzet', { maanden: rij.slice(0, 3) });
    const klaar = new Set<string>();
    for (const n of (r.rijen ?? []) as Maandcijfer[]) {
      klaar.add(n.maand.slice(0, 7));
      S.cijfers = [...S.cijfers.filter((c) => c.maand.slice(0, 7) !== n.maand.slice(0, 7)), n];
    }
    rij = rij.filter((m) => !klaar.has(m));
    if (r.fout) break;
    if (r.wacht_ms) await slaap(Math.min(Number(r.wacht_ms) || 5000, 60000) + 500);
    else if (klaar.size === 0) break;
    herbereken();
    veiligTeken();
  }
  S.omzetBezig = false;
  herbereken();
  veiligTeken();
}

// ---------------------------------------------------------------------------
// Laden en tekenen
// ---------------------------------------------------------------------------

async function laadAbonnementen() {
  const [abos, events, status] = await Promise.all([S.bron.abonnementen(), S.bron.events(), S.bron.status()]);
  S.ontbreekt.abonnementen = abos.ontbreekt;
  S.abos = abos.rijen;
  S.events = events.rijen;
  S.status = new Map(status.rijen.map((r) => [r.sleutel, r]));
  herbereken();
}

async function laad() {
  $('ververs').setAttribute('disabled', '');
  S.hook = null;
  S.sleutelMelding = null;
  const [, cijfers, tickets, notities, kerncijfers, fn] = await Promise.all([
    laadAbonnementen(), S.bron.maandcijfers(), S.bron.tickets(), S.bron.notities(), S.bron.kerncijfers(), S.bron.functie('status'),
  ]);
  S.cijfers = cijfers.rijen;
  S.tickets = tickets.rijen;
  S.ontbreekt.notities = notities.ontbreekt || !!notities.fout;
  S.notities = new Map(notities.rijen.map((n) => [n.ticket_id, n.notitie]));
  S.kerncijfers = kerncijfers;
  S.fn = fn;
  S.geladen = new Date();
  herbereken();
  $('ververs').removeAttribute('disabled');
  teken();
  void achtergrond();
}

/// Wat na het laden nog moet gebeuren en even mag duren.
async function achtergrond() {
  if (!fnWerkt() || S.ontbreekt.abonnementen) return;
  const env = (S.fn?.env ?? {}) as Record<string, boolean>;
  const nu = new Date();
  const oud = [...new Set(S.abos.filter((a) => R.verouderd(a, nu)).map((a) => a.klant_id))].slice(0, 40);
  if (oud.length > 0 && env.v1) {
    const r = await S.bron.functie('ververs', { klanten: oud });
    if (!r.fout) {
      await laadAbonnementen();
      veiligTeken();
    }
  }
  if (env.v2 && env.project) {
    void S.bron.functie('overzicht').then((r) => {
      if (!r.fout && Array.isArray(r.cijfers)) {
        S.rc = r;
        if (S.view === 'overzicht') teken();
      }
    });
    await haalOmzet(false);
  }
}

/// Opnieuw tekenen zonder iets weg te gooien wat iemand aan het typen is. Op de
/// schermen met een antwoordveld of zoekveld verversen we alleen het deel
/// zonder invoer, of niets.
function veiligTeken() {
  if (S.view === 'overzicht' || S.view === 'inkomsten') teken();
  else if (S.view === 'abonnementen') {
    const el = document.getElementById('abo-tabel');
    if (el) el.innerHTML = aboTabel();
  } else if (S.view === 'systeem' && !(S.sync && !S.sync.klaar && !S.sync.fout)) {
    const bezig = document.activeElement instanceof HTMLInputElement
      || !!(document.getElementById('rc-sleutel') as HTMLInputElement | null)?.value
      || !!(document.getElementById('rc-project') as HTMLInputElement | null)?.value;
    if (!bezig) teken();
  }
}

function teken() {
  const v = S.view;
  $('titel').textContent = TITEL[v];
  $('bijgewerkt').textContent = S.geladen ? `Bijgewerkt om ${S.geladen.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}` : '';
  document.querySelectorAll<HTMLElement>('#menu [data-view]').forEach((b) => b.setAttribute('data-actief', String(b.dataset.view === v)));
  const open = openTickets();
  const badgeEl = $('badge-support');
  badgeEl.textContent = String(open);
  badgeEl.classList.toggle('hidden', open === 0);
  $('inhoud').innerHTML = !S.geladen ? leeg('Laden.')
    : v === 'overzicht' ? toonOverzicht()
    : v === 'abonnementen' ? toonAbonnementen()
    : v === 'inkomsten' ? toonInkomsten()
    : v === 'support' ? toonSupport()
    : v === 'gebruikers' ? toonGebruikers()
    : toonSysteem();
  if (v === 'gebruikers' && S.gebruikers === null && S.geladen) void laadGebruikers();
}

function naar(v: View) {
  S.view = v;
  if (location.hash !== `#${v}`) history.replaceState(null, '', `#${v}`);
  $('lade').classList.add('hidden');
  teken();
  window.scrollTo(0, 0);
}

function tekenTickets() {
  const lijst = document.getElementById('ticket-lijst');
  const detail = document.getElementById('ticket-detail');
  if (lijst) lijst.innerHTML = ticketLijst();
  if (detail) detail.innerHTML = ticketDetail();
}

// ---------------------------------------------------------------------------
// Bediening
// ---------------------------------------------------------------------------

async function bewaarTicket(metAntwoord: boolean) {
  const t = S.tickets.find((x) => x.id === S.ticket);
  if (!t) return;
  const meldingEl = $('ticket-melding');
  const status = ($<HTMLSelectElement>('ticket-status')).value;
  const tekst = ($<HTMLTextAreaElement>('antwoord')).value.trim();
  const velden: { antwoord?: string | null; status?: string } = {};
  if (metAntwoord) {
    if (!tekst) {
      meldingEl.textContent = 'Typ eerst een antwoord.';
      meldingEl.className = 'mt-2 min-h-[1.25rem] text-sm text-red-700';
      return;
    }
    velden.antwoord = tekst;
    // Wie het keuzevak niet aanraakt bedoelt: dit is beantwoord.
    velden.status = status === t.status && (status === 'nieuw' || status === 'in_behandeling') ? 'beantwoord' : status;
  } else {
    velden.status = status;
  }
  const fout = await S.bron.bewaarTicket(t.id, velden);
  if (fout) {
    meldingEl.textContent = `Opslaan mislukt: ${fout}`;
    meldingEl.className = 'mt-2 min-h-[1.25rem] text-sm text-red-700';
    return;
  }
  if (velden.antwoord !== undefined) {
    t.antwoord = velden.antwoord;
    t.beantwoord_op = new Date().toISOString();
  }
  if (velden.status) t.status = velden.status;
  tekenTickets();
  const badgeEl = $('badge-support');
  badgeEl.textContent = String(openTickets());
  badgeEl.classList.toggle('hidden', openTickets() === 0);
  const na = document.getElementById('ticket-melding');
  if (na) na.textContent = metAntwoord ? 'Opgeslagen. De gebruiker ziet het antwoord in de app.' : 'Status opgeslagen.';
}

let wegBevestigd: string | null = null;
let zoekTimer: number | undefined;

document.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-actie]');
  if (!el) return;
  const d = el.dataset;
  switch (d.actie) {
    case 'view':
      naar(d.view as View);
      break;
    case 'abo':
      toonLade(d.id!);
      break;
    case 'lade-dicht':
      $('lade').classList.add('hidden');
      break;
    case 'abo-status':
      S.af.status = d.status!;
      teken();
      break;
    case 'abo-csv':
      downloadCsv();
      break;
    case 'abo-ververs': {
      const a = S.abos.find((x) => x.id === d.id);
      if (!a) break;
      $('lade-melding').textContent = 'Bezig.';
      void S.bron.functie('ververs', { klanten: [a.klant_id] }).then(async (r) => {
        if (r.fout) {
          $('lade-melding').textContent = `Mislukt: ${foutUitleg(String(r.fout))}`;
          return;
        }
        await laadAbonnementen();
        veiligTeken();
        toonLade(a.id);
        $('lade-melding').textContent = 'Bijgewerkt.';
      });
      break;
    }
    case 'ticket':
      S.ticket = d.id!;
      wegBevestigd = null;
      tekenTickets();
      break;
    case 'ticket-open':
      S.ticket = d.id!;
      S.tf.status = 'alle';
      naar('support');
      break;
    case 'ticket-filter':
      S.tf.status = d.status!;
      teken();
      break;
    case 'ticket-verstuur':
      void bewaarTicket(true);
      break;
    case 'ticket-status':
      void bewaarTicket(false);
      break;
    case 'ticket-weg': {
      // Twee keer klikken in plaats van een dialoogvenster.
      if (wegBevestigd !== S.ticket) {
        wegBevestigd = S.ticket;
        el.textContent = 'Nog een keer klikken om definitief te verwijderen';
        el.classList.add('text-red-700');
        break;
      }
      const id = S.ticket!;
      void S.bron.verwijderTicket(id).then((fout) => {
        if (fout) {
          $('ticket-melding').textContent = fout;
          $('ticket-melding').className = 'mt-2 min-h-[1.25rem] text-sm text-red-700';
          return;
        }
        S.tickets = S.tickets.filter((t) => t.id !== id);
        S.ticket = null;
        teken();
      });
      break;
    }
    case 'notitie': {
      const id = S.ticket;
      if (!id) break;
      const tekst = ($<HTMLTextAreaElement>('notitie')).value;
      void S.bron.bewaarNotitie(id, tekst).then((fout) => {
        if (!fout) S.notities.set(id, tekst);
        $('notitie-melding').textContent = fout ? `Mislukt: ${fout}` : 'Opgeslagen.';
      });
      break;
    }
    case 'sync':
      void synchroniseer();
      break;
    case 'rc-opslaan':
      void bewaarSleutel();
      break;
    case 'hook-toon':
      void toonHook();
      break;
    case 'kopieer': {
      const bronEl = document.getElementById(d.doel ?? '') as HTMLInputElement | null;
      if (!bronEl) break;
      void navigator.clipboard.writeText(bronEl.value).then(
        () => { el.textContent = 'Gekopieerd'; },
        () => { bronEl.select(); el.textContent = 'Selecteer en kopieer zelf'; },
      );
      break;
    }
    case 'omzet':
      void haalOmzet(true);
      break;
  }
});

document.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement;
  const soort = el.dataset?.invoer;
  if (!soort) return;
  if (soort === 'abo-zoek') {
    S.af.zoek = el.value;
    $('abo-tabel').innerHTML = aboTabel();
  } else if (soort === 'ticket-zoek') {
    S.tf.zoek = el.value;
    $('ticket-lijst').innerHTML = ticketLijst();
  } else if (soort === 'gebruiker-zoek') {
    S.gz = el.value;
    window.clearTimeout(zoekTimer);
    zoekTimer = window.setTimeout(() => void laadGebruikers(), 350);
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target as HTMLSelectElement & HTMLInputElement;
  const soort = el.dataset?.keuze;
  if (!soort) return;
  if (soort === 'abo-periode') S.af.periode = el.value;
  else if (soort === 'abo-sorteer') S.af.sorteer = el.value;
  else if (soort === 'abo-sandbox') S.af.sandbox = el.checked;
  else if (soort === 'sjabloon') {
    const s = SJABLONEN.find((x) => x.id === el.value);
    const veldEl = $<HTMLTextAreaElement>('antwoord');
    if (s) veldEl.value = veldEl.value.trim() ? `${veldEl.value.trim()}\n\n${s.tekst}` : s.tekst;
    el.value = '';
    veldEl.focus();
    return;
  }
  if (soort === 'abo-sandbox') teken();
  else $('abo-tabel').innerHTML = aboTabel();
});

// Aanwijzen of met het toetsenbord langs een staaf: de bedragen van die maand.
function toonTip(el: Element | null) {
  const tip = document.getElementById('tip');
  if (!tip) return;
  const staaf = el?.closest<SVGGElement>('.staaf');
  if (!staaf) {
    tip.classList.add('hidden');
    return;
  }
  const [maand, bruto, btw, commissie, netto] = (staaf.dataset.tip ?? '').split('|');
  tip.innerHTML = `<p class="font-bold">${esc(maand)}</p>
    <p class="mt-1 flex justify-between gap-6"><span>Betaald door klanten</span><span class="font-semibold tabular-nums">${esc(bruto)}</span></p>
    <p class="flex justify-between gap-6"><span>Btw</span><span class="tabular-nums">${esc(btw)}</span></p>
    <p class="flex justify-between gap-6"><span>Commissie Google</span><span class="tabular-nums">${esc(commissie)}</span></p>
    <p class="flex justify-between gap-6"><span>Netto voor ons</span><span class="font-semibold tabular-nums">${esc(netto)}</span></p>`;
  tip.classList.remove('hidden');
  const kader = tip.parentElement!.getBoundingClientRect();
  const r = staaf.getBoundingClientRect();
  const links = Math.min(Math.max(r.left + r.width / 2 - kader.left - tip.offsetWidth / 2, 8), kader.width - tip.offsetWidth - 8);
  tip.style.left = `${links}px`;
  tip.style.top = `${Math.max(r.top - kader.top - tip.offsetHeight + 24, 0)}px`;
}
document.addEventListener('mouseover', (ev) => toonTip(ev.target as Element));
document.addEventListener('focusin', (ev) => toonTip(ev.target as Element));
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') $('lade').classList.add('hidden');
});

// ---------------------------------------------------------------------------
// Inloggen
// ---------------------------------------------------------------------------

function toon(wat: 'laden' | 'inlog' | 'paneel') {
  $('laden').classList.toggle('hidden', wat !== 'laden');
  $('inlog').classList.toggle('hidden', wat !== 'inlog');
  $('paneel').classList.toggle('hidden', wat !== 'paneel');
}

async function binnen(email: string) {
  // Een gewoon app-account kan hier ook inloggen. Het ziet niets (de database
  // geeft niets terug), maar een leeg paneel is verwarrend: meteen weer uit.
  if (!(await S.bron.isBeheerder())) {
    await S.bron.uitloggen();
    $('inlogfout').textContent = 'Dit account heeft geen toegang tot het beheer.';
    toon('inlog');
    return;
  }
  $('wie').textContent = email;
  $('demo').classList.toggle('hidden', !S.bron.demo);
  toon('paneel');
  const uitHash = location.hash.slice(1) as View;
  if (uitHash in TITEL) S.view = uitHash;
  teken();
  await laad();
}

$('inlogformulier').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const knopEl = $<HTMLButtonElement>('inlogknop');
  $('inlogfout').textContent = '';
  knopEl.disabled = true;
  const email = ($<HTMLInputElement>('email')).value;
  const fout = await S.bron.inloggen(email, ($<HTMLInputElement>('wachtwoord')).value);
  knopEl.disabled = false;
  if (fout) {
    $('inlogfout').textContent = 'Inloggen mislukt. Controleer je e-mailadres en wachtwoord.';
    return;
  }
  ($<HTMLInputElement>('wachtwoord')).value = '';
  await binnen(email.trim());
});

for (const id of ['uitloggen', 'uitloggen-mobiel']) {
  $(id).addEventListener('click', async () => {
    await S.bron.uitloggen();
    location.hash = '';
    location.reload();
  });
}
$('ververs').addEventListener('click', () => void laad());
$('menu').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-view]');
  if (b) naar(b.dataset.view as View);
});
window.addEventListener('hashchange', () => {
  const v = location.hash.slice(1) as View;
  if (v in TITEL && v !== S.view && !$('paneel').classList.contains('hidden')) naar(v);
});

(async () => {
  S.bron = await kiesBron();
  const email = await S.bron.sessie();
  if (email) await binnen(email);
  else toon('inlog');
})();
