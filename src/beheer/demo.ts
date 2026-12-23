// Verzonnen gegevens om het paneel te bekijken zonder in te loggen. Wordt
// alleen geladen tijdens ontwikkelen (astro dev) met ?demo in het adres; in de
// gebouwde site zit dit bestand niet.

import type { Antwoord, Bron, Gebruiker, StatusRij, Ticket } from './data';
import type { Abonnement, Maandcijfer, RcEvent } from './reken';

export function maakDemo(): Bron {
  let zaad = 42;
  const kans = () => {
    zaad = (zaad * 1664525 + 1013904223) % 4294967296;
    return zaad / 4294967296;
  };
  const nu = Date.now();
  const dag = 86400000;
  const iso = (t: number) => new Date(t).toISOString();
  const namen = ['jan', 'sanne', 'pieter', 'fatima', 'koen', 'lotte', 'mehmet', 'anouk', 'ruben', 'eva', 'tom', 'noor'];
  const landen = ['NL', 'NL', 'NL', 'NL', 'NL', 'BE', 'BE', 'DE'];

  const abos: Abonnement[] = [];
  const events: RcEvent[] = [];
  let teller = 0;

  const maak = (o: Partial<Abonnement> & { maanden: number; jaar?: boolean; soort?: string }) => {
    const i = ++teller;
    const jaar = !!o.jaar;
    const prijs = jaar ? 39.99 : 4.99;
    const metAccount = kans() < 0.55;
    const klant = metAccount ? `0000${i}`.slice(-4) + 'aaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' : `$RCAnonymousID:${Math.floor(kans() * 1e15).toString(16)}`;
    const start = nu - o.maanden * 30.4 * dag - kans() * 20 * dag;
    const periode = jaar ? 365 * dag : 30.4 * dag;
    const stappen = Math.max(0, Math.floor((nu - start) / periode));
    const periodeStart = start + stappen * periode;
    const a: Abonnement = {
      id: `abo-${i}`, klant_id: klant, klant_ids: [klant], user_id: metAccount ? klant : null,
      email: metAccount ? `${namen[i % namen.length]}${i}@voorbeeld.nl` : null,
      product: 'premium', plan: jaar ? 'jaar' : 'maand', periode: jaar ? 'jaar' : 'maand', periode_type: 'normal',
      store: 'play_store', sandbox: false, land: landen[i % landen.length],
      gestart_op: iso(start), periode_start: iso(periodeStart), verloopt_op: iso(periodeStart + periode),
      opgezegd_op: null, opzegreden: null, betaalprobleem_op: null, respijt_tot: null, terugbetaald_op: null,
      laatste_prijs: prijs, valuta: 'EUR', laatste_prijs_usd: prijs * 1.08,
      store_transactie: `GPA.33${i}0-1234-5678-9${i}000`, beheer_url: 'https://play.google.com/store/account/subscriptions',
      bron: i % 3 === 0 ? 'sync' : 'webhook', laatste_event: stappen > 0 ? 'RENEWAL' : 'INITIAL_PURCHASE',
      laatste_event_op: iso(periodeStart), status_op: iso(periodeStart), gesynchroniseerd_op: null,
      aangemaakt_op: iso(start), bijgewerkt_op: iso(periodeStart), ...o,
    };
    for (let n = 0; n <= stappen; n++) {
      events.push({
        id: `ev-${i}-${n}`, type: n === 0 ? 'INITIAL_PURCHASE' : 'RENEWAL', event_op: iso(start + n * periode + 60000),
        klant_id: klant, product: 'premium', plan: a.plan, periode_type: 'normal', store: 'play_store', sandbox: false,
        land: a.land, valuta: 'EUR', prijs, prijs_usd: prijs * 1.08, btw_deel: 0.1736, commissie_deel: 0.124,
        reden: null, proef_conversie: null, vernieuwing_nr: n || null, gekocht_op: iso(start + n * periode),
        verloopt_op: iso(start + (n + 1) * periode), abonnement_id: a.id,
      });
    }
    abos.push(a);
    return a;
  };

  for (let i = 0; i < 16; i++) maak({ maanden: 1 + Math.floor(kans() * 10) });
  for (let i = 0; i < 9; i++) maak({ maanden: 1 + Math.floor(kans() * 11), jaar: true });
  // opgezegd, loopt nog
  for (let i = 0; i < 3; i++) {
    const a = maak({ maanden: 3 + i });
    a.opgezegd_op = iso(nu - (2 + i) * dag);
    a.opzegreden = 'UNSUBSCRIBE';
    a.laatste_event = 'CANCELLATION';
    events.push({ ...events[events.length - 1], id: `ev-opz-${i}`, type: 'CANCELLATION', event_op: a.opgezegd_op, prijs: 0, prijs_usd: 0, reden: 'UNSUBSCRIBE' });
  }
  // proefperiodes
  for (let i = 0; i < 4; i++) {
    const a = maak({ maanden: 0, jaar: i === 3 });
    a.periode_type = 'trial';
    a.gestart_op = iso(nu - (1 + i) * dag);
    a.periode_start = a.gestart_op;
    a.verloopt_op = iso(nu + (6 - i) * dag);
    a.laatste_prijs = null;
    a.laatste_prijs_usd = null;
    events.splice(events.findIndex((e) => e.abonnement_id === a.id), 1);
    events.push({ ...events[0], id: `ev-proef-${i}`, type: 'INITIAL_PURCHASE', event_op: a.gestart_op, klant_id: a.klant_id, periode_type: 'trial', prijs: 0, prijs_usd: 0, abonnement_id: a.id, land: a.land });
  }
  // betaalprobleem
  const bp = maak({ maanden: 5 });
  bp.verloopt_op = iso(nu - dag);
  bp.respijt_tot = iso(nu + 2 * dag);
  bp.betaalprobleem_op = iso(nu - dag);
  bp.laatste_event = 'BILLING_ISSUE';
  // verlopen en terugbetaald
  for (let i = 0; i < 5; i++) {
    const a = maak({ maanden: 6 + i });
    a.verloopt_op = iso(nu - (5 + i * 12) * dag);
    a.opgezegd_op = iso(nu - (20 + i * 12) * dag);
    a.opzegreden = i === 4 ? 'BILLING_ERROR' : 'UNSUBSCRIBE';
    a.laatste_event = 'EXPIRATION';
    a.status_op = a.verloopt_op;
  }
  const terug = maak({ maanden: 0, jaar: true });
  terug.terugbetaald_op = iso(nu - 3 * dag);
  terug.opgezegd_op = terug.terugbetaald_op;
  terug.opzegreden = 'CUSTOMER_SUPPORT';
  events.push({ ...events[events.length - 1], id: 'ev-terug', type: 'CANCELLATION', event_op: terug.terugbetaald_op, prijs: -39.99, prijs_usd: -43.19, reden: 'CUSTOMER_SUPPORT', abonnement_id: terug.id, klant_id: terug.klant_id });
  // cadeau en een sandboxtest
  const cadeau = maak({ maanden: 2 });
  cadeau.store = 'promotional';
  cadeau.product = 'rc_promo_premium_monthly';
  cadeau.laatste_prijs = null;
  maak({ maanden: 0, sandbox: true });

  // maandcijfers uit de betalingen
  const perMaand = new Map<string, number>();
  for (const e of events) {
    if (!e.prijs || e.sandbox) continue;
    const m = e.event_op.slice(0, 7);
    perMaand.set(m, (perMaand.get(m) ?? 0) + e.prijs);
  }
  const cijfers: Maandcijfer[] = [...perMaand.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 12)
    .map(([m, bruto]) => ({ maand: `${m}-01`, valuta: 'EUR', bruto, na_btw: bruto / 1.21, netto: (bruto / 1.21) * 0.85, bijgewerkt_op: iso(nu) }));

  const metMail = abos.filter((a) => a.email);
  const tickets: Ticket[] = [
    { onderwerp: 'Tweede voertuig toevoegen lukt niet', categorie: 'hulp', bericht: 'Ik heb Premium maar zie nergens waar ik mijn bestelbus kan toevoegen. Kunnen jullie helpen?', status: 'nieuw', email: metMail[0].email!, user_id: metMail[0].user_id, dagen: 0.2 },
    { onderwerp: 'Factuur voor mijn boekhouder', categorie: 'factuur', bericht: 'Graag ontvang ik een factuur op naam van mijn bedrijf met btw-nummer.', status: 'nieuw', email: metMail[1].email!, user_id: metMail[1].user_id, dagen: 1.1 },
    { onderwerp: 'Rit start niet vanzelf', categorie: 'bug', bericht: 'Sinds gisteren worden mijn ritten niet meer automatisch vastgelegd. Telefoon: Samsung A54.', status: 'in_behandeling', email: 'wim@voorbeeld.nl', user_id: null, dagen: 2.4 },
    { onderwerp: 'Komt er een iPhone-versie?', categorie: 'idee', bericht: 'Mijn collega heeft een iPhone en wil de app ook gebruiken.', status: 'beantwoord', email: 'ilse@voorbeeld.nl', user_id: null, dagen: 6, antwoord: 'De app is er nu alleen voor Android. Aan de iPhone-versie wordt gewerkt.' },
    { onderwerp: 'Wachtwoord vergeten', categorie: 'hulp', bericht: 'Ik kan niet meer inloggen.', status: 'gesloten', email: metMail[0].email!, user_id: metMail[0].user_id, dagen: 21, antwoord: 'In het inlogscherm staat "Wachtwoord vergeten".' },
    { onderwerp: '0612345678', categorie: 'overig', bericht: 'bel mij', status: 'nieuw', email: 'x@x.xx', user_id: null, dagen: 3 },
  ].map((t, i) => ({
    id: `ticket-${i}`, created_at: iso(nu - t.dagen * dag), bijgewerkt_op: iso(nu - t.dagen * dag), user_id: t.user_id, email: t.email,
    categorie: t.categorie, onderwerp: t.onderwerp, bericht: t.bericht, app_versie: i % 2 ? '1.4.0' : '1.3.2', platform: 'android',
    land: 'NL', taal: 'nl', status: t.status, antwoord: t.antwoord ?? null, beantwoord_op: t.antwoord ? iso(nu - t.dagen * dag + 3600000) : null,
  }));
  const notities = new Map<string, string>([['ticket-2', 'Vermoedelijk accubesparing van Samsung. Vragen naar instellingen.']]);

  const gebruikers: Gebruiker[] = metMail.map((a, i) => ({
    id: a.user_id!, email: a.email, aangemaakt_op: a.gestart_op!, laatst_ingelogd: iso(nu - kans() * 40 * dag), bevestigd: true,
    voertuigen: 1 + (i % 3 === 0 ? 1 : 0), ritten: Math.floor(kans() * 400), laatste_rit: iso(nu - kans() * 9 * dag),
    tickets: tickets.filter((t) => t.email === a.email).length, totaal: metMail.length,
  }));

  const status: StatusRij[] = [
    { sleutel: 'webhook', waarde: { type: 'RENEWAL', event_op: iso(nu - 3600000 * 5), sandbox: false }, bijgewerkt_op: iso(nu - 3600000 * 5) },
    { sleutel: 'sync', waarde: { bron: 'revenuecat', klaar_op: iso(nu - 2 * dag) }, bijgewerkt_op: iso(nu - 2 * dag) },
  ];

  // ?demo=leeg: zo ziet het paneel eruit zolang de migratie niet is uitgevoerd
  // en de functie niet op de server staat. Alleen support werkt dan.
  const variant = new URLSearchParams(location.search).get('demo');
  const leeg = variant === 'leeg';
  // ?demo=sleutel: database en functie staan er, maar RevenueCat is nog niet
  // gekoppeld. Zo ziet Systeem eruit op het moment dat je de sleutel invult.
  const nieuw = variant === 'sleutel';
  let gekoppeld = !nieuw;
  let hook = !nieuw;
  let syncRonde = 0;
  const lijst = <T>(rijen: T[]) => Promise.resolve({ rijen, ontbreekt: false });
  const mist = <T>() => Promise.resolve({ rijen: [] as T[], ontbreekt: true, fout: 'bestaat niet' });
  const wacht = (msec: number) => new Promise((r) => setTimeout(r, msec));

  return {
    demo: true,
    sessie: () => Promise.resolve('demo@voorbeeld.nl'),
    inloggen: () => Promise.resolve(null),
    uitloggen: () => Promise.resolve(),
    isBeheerder: () => Promise.resolve(true),
    abonnementen: () => (leeg ? mist() : lijst(nieuw ? [] : abos)),
    events: () => leeg ? mist() : nieuw ? lijst([]) : lijst([...events].sort((a, b) => (a.event_op < b.event_op ? 1 : -1))),
    maandcijfers: () => (leeg ? mist() : lijst(nieuw ? [] : cijfers)),
    status: () => (leeg ? mist() : lijst(nieuw ? [] : status)),
    tickets: () => lijst(tickets),
    notities: () => leeg ? mist() : lijst([...notities.entries()].map(([ticket_id, notitie]) => ({ ticket_id, notitie }))),
    bewaarTicket(id, velden) {
      const t = tickets.find((x) => x.id === id);
      if (t) {
        if (velden.antwoord !== undefined) {
          t.antwoord = velden.antwoord;
          t.beantwoord_op = iso(Date.now());
        }
        if (velden.status) t.status = velden.status;
      }
      return Promise.resolve(null);
    },
    bewaarNotitie(id, tekst) {
      notities.set(id, tekst);
      return Promise.resolve(null);
    },
    verwijderTicket(id) {
      const i = tickets.findIndex((x) => x.id === id);
      if (i >= 0) tickets.splice(i, 1);
      return Promise.resolve(null);
    },
    kerncijfers: () => leeg ? Promise.resolve(null) : Promise.resolve({ accounts: 214, accounts_7d: 9, accounts_30d: 41, ingelogd_30d: 96, voertuigen: 131, ritten: 18422, ritten_30d: 2310, ritten_auto_30d: 1984, rijders_30d: 58, tickets_open: 4, tickets_totaal: tickets.length }),
    gebruikers: (zoek) => leeg ? mist() : lijst(gebruikers.filter((g) => !zoek || (g.email ?? '').includes(zoek.toLowerCase()))),
    async functie(actie, extra): Promise<Antwoord> {
      await wacht(250);
      if (leeg) return { fout: 'niet-uitgerold' };
      if (actie === 'status') {
        return {
          env: { v1: true, v2: gekoppeld, project: gekoppeld, webhook: hook, database: true },
          bron: { v2: gekoppeld ? 'paneel' : null, project: gekoppeld ? 'paneel' : null, webhook: hook ? 'paneel' : null },
          revenuecat_v2: gekoppeld ? 200 : null,
        };
      }
      if (actie === 'instellen') {
        if (String(extra?.v2 ?? '').length < 10) return { fout: 'sleutel-ongeldig' };
        if (String(extra?.v2).includes('fout')) return { fout: 'sleutel-geweigerd' };
        gekoppeld = true;
        return { ok: true, omzet_mag: true };
      }
      if (actie === 'webhookgeheim') {
        hook = true;
        return { url: 'https://api.rittenregistratie.app/functions/v1/beheer', bron: 'paneel', geheim: 'demo0000demo0000demo0000demo0000demo0000demo0000demo0000demo0000' };
      }
      if (actie === 'sync') {
        syncRonde++;
        return { bron: 'revenuecat', verwerkt: 40, met_aankoop: 3, aankopen: 3, fouten: 0, volgende: syncRonde % 4 ? 'x' : null, klaar: syncRonde % 4 === 0 };
      }
      if (actie === 'ververs') return { verwerkt: 1, met_aankoop: 1, aankopen: 1, fouten: 0 };
      if (actie === 'omzet') return { rijen: [] };
      if (actie === 'overzicht') {
        return {
          valuta: 'EUR',
          cijfers: [
            { id: 'active_subscriptions', name: 'Active Subscriptions', value: 29, unit: '#', period: 'P0D' },
            { id: 'active_trials', name: 'Active Trials', value: 4, unit: '#', period: 'P0D' },
            { id: 'mrr', name: 'MRR', value: 121.4, unit: '$', period: 'P0D' },
            { id: 'revenue', name: 'Revenue', value: 188.2, unit: '$', period: 'P28D' },
            { id: 'new_customers', name: 'New Customers', value: 312, unit: '#', period: 'P28D' },
          ],
        };
      }
      return { fout: 'onbekende-actie' };
    },
  };
}
