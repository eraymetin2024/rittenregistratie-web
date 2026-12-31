// Verzonnen gegevens om het paneel te bekijken zonder in te loggen. Wordt
// alleen geladen tijdens ontwikkelen (astro dev) met ?demo in het adres; in de
// gebouwde site zit dit bestand niet.

import type { Antwoord, Bericht, Bron, Melding, Gebruiker, Gebruiksanalyse, StatusRij, Ticket } from './data';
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
  // proef die niet betaald werd
  for (let i = 0; i < 14; i++) {
    const a = maak({ maanden: 0 });
    a.periode_type = 'trial';
    a.gestart_op = iso(nu - (15 + i * 9) * dag);
    a.periode_start = a.gestart_op;
    a.verloopt_op = iso(nu - (8 + i * 9) * dag);
    a.opgezegd_op = iso(nu - (10 + i * 9) * dag);
    a.opzegreden = 'UNSUBSCRIBE';
    a.laatste_event = 'EXPIRATION';
    a.status_op = a.verloopt_op;
    a.laatste_prijs = null;
    a.laatste_prijs_usd = null;
    for (let n = events.length - 1; n >= 0; n--) if (events[n].abonnement_id === a.id) events.splice(n, 1);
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
  // ?demo=leeg heeft de berichtenmigratie niet; daar kent een ticket geen gesprek.
  const zonderGesprek = new URLSearchParams(location.search).get('demo') === 'leeg';
  const gesprekken = new Map<string, Bericht[]>(tickets.map((t) => [t.id, [
    { id: `${t.id}-a`, created_at: t.created_at, van: 'klant' as const, tekst: t.bericht, push_op: null },
    ...(t.antwoord ? [{ id: `${t.id}-b`, created_at: t.beantwoord_op!, van: 'team' as const, tekst: t.antwoord, push_op: t.beantwoord_op }] : []),
  ]]));
  gesprekken.get('ticket-2')!.push(
    { id: 'ticket-2-b', created_at: iso(nu - 2 * dag), van: 'team', tekst: 'Vervelend. Staat batterijbesparing aan voor de app? Kijk bij Instellingen, Apps, Rittenregistratie, Batterij.', push_op: iso(nu - 2 * dag) },
    { id: 'ticket-2-c', created_at: iso(nu - 0.05 * dag), van: 'klant', tekst: 'Ja, die stond op Geoptimaliseerd. Nu op Onbeperkt gezet, ik kijk het morgen aan.', push_op: null },
  );
  if (!zonderGesprek) {
    for (const t of tickets) {
      const l = gesprekken.get(t.id)!.at(-1)!;
      t.laatste_van = l.van;
      t.laatste_bericht_op = l.created_at;
    }
  }
  let fcm = false;
  const meldingen: Melding[] = [{
    id: 'melding-0', created_at: iso(nu - 9 * dag), soort: 'belangrijk', doel: 'alle', actie: 'winkel', actief: true, push_op: iso(nu - 9 * dag),
    teksten: { nl: { titel: 'Nieuwe versie met betere ritherkenning', tekst: 'Werk de app bij voor nauwkeurigere kilometers.' }, en: { titel: 'New version with better trip detection', tekst: 'Update the app for more accurate mileage.' } },
  }];
  const notities = new Map<string, string>([['ticket-2', 'Vermoedelijk accubesparing van Samsung. Vragen naar instellingen.']]);

  // De accounts: wie een abonnement heeft, en een grotere groep zonder.
  const maakGebruiker = (id: string, email: string, sinds: number, premium: boolean, i: number): Gebruiker => {
    const soort = premium ? [0, 0, 1, 1, 2][i % 5] : [0, 1, 1, 2, 3, 3, 3][i % 7];
    const ritten30 = soort === 0 ? 22 + Math.floor(kans() * 60) : soort === 1 ? 1 + Math.floor(kans() * 15) : 0;
    const ritten = soort === 3 ? 0 : ritten30 + Math.floor(kans() * 250) + 3;
    const laatste = soort === 3 ? null : soort === 2 ? nu - (35 + kans() * 60) * dag : nu - kans() * 6 * dag;
    const login = i % 11 === 10 ? null : nu - Math.min(kans() * (soort === 2 ? 120 : 30) * dag, nu - sinds);
    return {
      id, email, aangemaakt_op: iso(sinds), laatst_ingelogd: login ? iso(login) : null, bevestigd: i % 13 !== 12,
      aanmelding: i % 4 === 0 ? 'google' : 'email', voertuigen: soort === 3 ? (i % 2) : 1 + (i % 6 === 0 ? 1 : 0), ritten,
      ritten_7d: Math.floor(ritten30 / 4), ritten_30d: ritten30, ritten_auto: Math.floor(ritten * 0.8), km: ritten * (14 + Math.floor(kans() * 20)),
      eerste_rit: ritten ? iso(sinds + dag) : null, laatste_rit: laatste ? iso(laatste).slice(0, 10) : null,
      kosten: soort === 0 ? Math.floor(kans() * 20) : 0, laatst_actief: login || laatste ? iso(Math.max(login ?? 0, laatste ?? 0)) : null,
      tickets: tickets.filter((t) => t.email === email).length,
    };
  };
  const gebruikers: Gebruiker[] = [
    ...metMail.map((a, i) => maakGebruiker(a.user_id!, a.email!, new Date(a.gestart_op!).getTime() - kans() * 12 * dag, true, i)),
    ...Array.from({ length: 170 }, (_, i) => maakGebruiker(`vrij-${i}`, `${namen[(i * 5) % namen.length]}.${i + 100}@voorbeeld.nl`, nu - (kans() ** 1.6) * 330 * dag, false, i)),
  ].sort((a, b) => (a.aangemaakt_op < b.aangemaakt_op ? 1 : -1));
  // Eerst gekocht, daarna pas een account gemaakt: dit abonnement staat nog los
  // en wordt gekoppeld zodra het paneel het account navraagt.
  const los = metMail[5];
  const losVan = { id: los.user_id!, email: los.email! };
  los.user_id = null;
  los.email = null;
  const analyse: Gebruiksanalyse = {
    gemaakt_op: iso(nu),
    maanden: Array.from({ length: 13 }, (_, i) => {
      const d = new Date(new Date(nu).getFullYear(), new Date(nu).getMonth() - 12 + i, 1);
      const ritten = Math.round(180 + i * 170 + kans() * 120);
      return { maand: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, ritten, ritten_auto: Math.round(ritten * (0.55 + i * 0.025)), rijders: 9 + i * 4, km: ritten * 21 };
    }),
    karakter_90d: { zakelijk: 4120, woonWerk: 1310, prive: 902 },
    brandstof: { diesel: 38, benzine: 51, elektrisch: 27, hybride: 15 },
    merken: [{ merk: 'Volkswagen', aantal: 31 }, { merk: 'Ford', aantal: 18 }, { merk: 'Mercedes-Benz', aantal: 14 }, { merk: 'Renault', aantal: 12 }, { merk: 'Tesla', aantal: 9 }],
  };
  const ADVIES = {
    ozet: 'Demo metni. Büyüme var ama kayıp oranı yüksek: her ay gelen yeni abonelerin önemli bir kısmı ayrılanların yerini dolduruyor. En hızlı kazanç, ödediği halde uygulamayı kullanmayanlara ulaşmak ve yıllık planı öne çıkarmak.',
    oneriler: [
      { baslik: 'Yıllık planı fiyat ekranında ilk sıraya al', neden: 'Yeni abonelerin çoğu aylık planı seçiyor ve ortalama birkaç ay kalıyor.', nasil: 'Fiyat ekranında yıllık planı önceden seçili getir ve altına aylık karşılığını (3,33 €) yaz. Dört hafta ölç.', etki: 'Yıllık payının yüzde 40 üzerine çıkması, peşin gelir ve daha düşük kayıp.', efor: 'dusuk', alan: 'fiyat' },
      { baslik: 'Vergi yılı öncesi içerik', neden: 'Ocak ayında kilometre kaydı aramaları artar.', nasil: 'Siteye yıl sonu kilometre kontrol listesi ekle ve uygulama mağazası metninin ilk satırını buna göre değiştir.', etki: 'Ocak ayında daha fazla kurulum.', efor: 'orta', alan: 'site' },
      { baslik: 'Kullanmayan abonelere kısa mesaj', neden: 'Bazı ücretli aboneler 30 gündür yolculuk kaydetmedi.', nasil: 'Listeyi Analiz sayfasından al, otomatik algılamayı nasıl açacaklarını anlatan kısa bir e-posta gönder.', etki: 'Yenileme oranında artış.', efor: 'dusuk', alan: 'elde-tutma' },
    ],
    riskler: ['Örneklem küçük: birkaç abonenin ayrılması oranı belirgin değiştirir.'],
    takip: ['Denemeden ücretliye geçiş oranı', 'Yeni abonelerde yıllık plan payı'],
  };

  const status: StatusRij[] = [
    { sleutel: 'webhook', waarde: { type: 'RENEWAL', event_op: iso(nu - 3600000 * 5), sandbox: false }, bijgewerkt_op: iso(nu - 3600000 * 5) },
    { sleutel: 'sync', waarde: { bron: 'revenuecat', klaar_op: iso(nu - 2 * dag) }, bijgewerkt_op: iso(nu - 2 * dag) },
    { sleutel: 'advies', waarde: { advies: ADVIES, model: 'claude-opus-5-6', op: iso(nu - 3 * dag) }, bijgewerkt_op: iso(nu - 3 * dag) },
  ];

  // ?demo=leeg: zo ziet het paneel eruit zolang de migratie niet is uitgevoerd
  // en de functie niet op de server staat. Alleen support werkt dan.
  const variant = new URLSearchParams(location.search).get('demo');
  const leeg = variant === 'leeg';
  // ?demo=sleutel: database en functie staan er, maar RevenueCat is nog niet
  // gekoppeld. Zo ziet Systeem eruit op het moment dat je de sleutel invult.
  const nieuw = variant === 'sleutel';
  let gekoppeld = !nieuw;
  let ai = !nieuw;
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
    tickets: () => lijst(tickets.map((t) => ({ ...t }))),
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
    berichten: (id) => zonderGesprek ? mist() : lijst([...(gesprekken.get(id) ?? [])]),
    antwoord(id, tekst, status) {
      const op = iso(Date.now());
      const bericht: Bericht = { id: `b-${op}`, created_at: op, van: 'team', tekst, push_op: null };
      gesprekken.get(id)?.push(bericht);
      const t = tickets.find((x) => x.id === id);
      if (t) Object.assign(t, { antwoord: tekst, beantwoord_op: op, status, laatste_van: 'team', laatste_bericht_op: op });
      return Promise.resolve({ id: bericht.id });
    },
    meldingen: () => (leeg ? mist() : lijst([...meldingen])),
    nieuweMelding(m) {
      const id = `melding-${meldingen.length}`;
      meldingen.unshift({ ...m, id, created_at: iso(Date.now()), actief: true, push_op: null });
      return Promise.resolve({ id });
    },
    zetMelding(id, actief) {
      const m = meldingen.find((x) => x.id === id);
      if (m) m.actief = actief;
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
    gebruikers: async () => ({ ...(leeg ? await mist<Gebruiker>() : await lijst(gebruikers)), beperkt: false }),
    analyse: () => Promise.resolve(leeg ? null : analyse),
    async functie(actie, extra): Promise<Antwoord> {
      await wacht(250);
      if (leeg) return { fout: 'niet-uitgerold' };
      if (actie === 'status') {
        return {
          env: { v1: true, v2: gekoppeld, project: gekoppeld, webhook: hook, ai, fcm, database: true },
          bron: { v2: gekoppeld ? 'paneel' : null, project: gekoppeld ? 'paneel' : null, webhook: hook ? 'paneel' : null, ai: ai ? 'paneel' : null, fcm: fcm ? 'paneel' : null },
          ai_model: 'claude-opus-5-6',
          revenuecat_v2: gekoppeld ? 200 : null,
        };
      }
      if (actie === 'instellen') {
        if (String(extra?.v2 ?? '').length < 10) return { fout: 'sleutel-ongeldig' };
        if (String(extra?.v2).includes('fout')) return { fout: 'sleutel-geweigerd' };
        gekoppeld = true;
        return { ok: true, omzet_mag: true };
      }
      if (actie === 'ai-instellen') {
        if (!String(extra?.sleutel ?? '').startsWith('sk-ant-')) return { fout: 'ai-sleutel-ongeldig' };
        ai = true;
        return { ok: true, model: 'claude-opus-5-6' };
      }
      if (actie === 'fcm-instellen') {
        if (!String(extra?.sleutel ?? '').startsWith('{')) return { fout: 'fcm-sleutel-ongeldig' };
        fcm = true;
        return { ok: true };
      }
      if (actie === 'push-ticket') {
        if (!fcm) return { fout: 'fcm-ontbreekt' };
        for (const g of gesprekken.values()) for (const b of g) if (b.id === extra?.bericht) b.push_op = iso(Date.now());
        return { ok: true };
      }
      if (actie === 'push-melding') {
        if (!fcm) return { fout: 'fcm-ontbreekt' };
        const m = meldingen.find((x) => x.id === extra?.id);
        if (m) m.push_op = iso(Date.now());
        return { ok: true, talen: Object.keys(m?.teksten ?? {}) };
      }
      if (actie === 'vertaal') {
        await wacht(900);
        if (!ai) return { fout: 'ai-sleutel-ontbreekt' };
        return { teksten: Object.fromEntries(['nl', 'en', 'de', 'fr', 'es', 'it', 'pl', 'sv', 'da'].map((t) => [t, { titel: `[${t}] ${extra?.titel}`, tekst: `[${t}] ${extra?.tekst}` }])) };
      }
      if (actie === 'advies') {
        await wacht(1500);
        if (!ai) return { fout: 'ai-sleutel-ontbreekt' };
        return { ok: true, advies: ADVIES, model: 'claude-opus-5-6', op: iso(Date.now()) };
      }
      if (actie === 'webhookgeheim') {
        hook = true;
        return { url: 'https://api.rittenregistratie.app/functions/v1/beheer', bron: 'paneel', geheim: 'demo0000demo0000demo0000demo0000demo0000demo0000demo0000demo0000' };
      }
      if (actie === 'sync') {
        syncRonde++;
        return { bron: 'revenuecat', verwerkt: 40, met_aankoop: 3, aankopen: 3, fouten: 0, volgende: syncRonde % 4 ? 'x' : null, klaar: syncRonde % 4 === 0 };
      }
      if (actie === 'ververs') {
        const klanten = Array.isArray(extra?.klanten) ? (extra.klanten as string[]) : [];
        const raak = klanten.includes(losVan.id);
        if (raak) {
          los.user_id = losVan.id;
          los.email = losVan.email;
        }
        const n = raak || klanten.length === 1 ? 1 : 0;
        return { verwerkt: klanten.length, met_aankoop: n, aankopen: n, fouten: 0 };
      }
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
