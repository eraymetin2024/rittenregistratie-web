// Het beheerpaneel. Draait in de browser tegen Supabase; de site blijft een
// statische build. Rekenen gebeurt in reken.ts en analyse.ts, gegevens ophalen
// in data.ts, bouwstenen staan in ui.ts en het analysescherm in analiz.ts. Hier
// staat de rest van wat je ziet en waar je op klikt.
//
// Het paneel is Turks, voor de eigenaar; de standaardantwoorden aan klanten zijn
// Nederlands. Bedragen zijn in euro's.
//
// Alles wat uit de database komt gaat door esc() voor het in de pagina
// belandt: een supportbericht is tekst van een onbekende.

import { kiesBron, type Antwoord, type Bericht, type Bron, type Gebruiker, type Gebruiksanalyse, type Lijst, type Melding, type StatusRij, type Ticket } from './data';
import * as A from './analyse';
import * as R from './reken';
import type { Abonnement, Maandcijfer, RcEvent, Status } from './reken';
import { aannames, aiBlok, DOEL, leesAanname, projectieUit, toonAnaliz, type AnalizStand } from './analiz';
import { gevuld, leegConcept, teVersturen, toonBildirimler, verstuurDeel, voorbeeld, type Concept } from './bildirim';
import { SJABLONEN } from './sjablonen';
import {
  afstand, badge, blok, CATEGORIE, chip, csvBedrag, csvDatum, dag, dagTijd, downloadCsv, esc, euro, euro0, eventNaam, getal, klantNaam,
  knop, knopVol, leeg, maandNaam, melding, naarView, periodeNaam, procent, REDEN, sorteerKop, statusBadge, STATUS_KLEUR, staven, tegel,
  TICKET_KLEUR, TICKET_STATUS, TITEL, toonTip, veld, vergelijk, voet, type Sortering, type View,
} from './ui';
import { PRIJZEN } from '../consts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const slaap = (msec: number) => new Promise((r) => setTimeout(r, msec));

const bedrag = (s: string) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
const STANDAARD = { maand: bedrag(PRIJZEN.maand), jaar: bedrag(PRIJZEN.jaar) };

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
  /// Het gesprek dat nu open staat.
  gesprek: null as null | { id: string; rijen: Bericht[]; fout: string | null },
  bld: leegConcept() as Concept,
  bldLijst: { rijen: [], ontbreekt: false } as Lijst<Melding>,
  kerncijfers: null as Record<string, number> | null,
  gebruikers: null as Gebruiker[] | null,
  gebruikersBeperkt: false,
  gebruikersFout: null as string | null,
  gebruik: null as Gebruiksanalyse | null,
  fn: null as Antwoord | null,
  rc: null as Antwoord | null,
  ontbreekt: { abonnementen: false, notities: false },
  // afgeleid
  kader: { eurPerUsd: null, standaard: STANDAARD } as R.Rekenkader,
  kern: null as R.Kern | null,
  factor: { factor: 0.7, bron: 'aanname' } as R.NettoFactor,
  verwacht: [] as R.MaandVerwachting[],
  perAbo: new Map<string, RcEvent[]>(),
  perGebruiker: new Map<string, Gebruiker>(),
  aboBij: new Map<string, Abonnement>(),
  an: null as A.Analyse | null,
  // weergave
  af: { status: 'lopend', periode: 'alle', gebruik: 'alle', zoek: '', sandbox: false },
  as: { kolom: 'volgende', af: false } as Sortering,
  tf: { status: 'open', zoek: '' },
  ticket: null as string | null,
  gf: { filter: 'alle', zoek: '', max: 200 },
  gs: { kolom: 'kayit', af: true } as Sortering,
  scenario: 'mevcut' as A.Scenario,
  eigen: {} as Partial<A.Aannames>,
  ai: { bezig: false, fout: null as string | null },
  hook: null as Antwoord | null,
  sleutelMelding: null as null | { tekst: string; goed: boolean },
  aiMelding: null as null | { tekst: string; goed: boolean },
  fcmMelding: null as null | { tekst: string; goed: boolean },
  sync: null as null | { verwerkt: number; gevonden: number; fouten: number; klaar: boolean; fout: string | null },
  omzetBezig: false,
  /// Accounts die deze sessie al bij RevenueCat zijn nagevraagd.
  nagevraagd: new Set<string>(),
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
  S.perGebruiker = new Map((S.gebruikers ?? []).map((g) => [g.id, g]));
  const per = new Map<string, Abonnement[]>();
  for (const a of S.abos) if (a.user_id) per.set(a.user_id, [...(per.get(a.user_id) ?? []), a]);
  S.aboBij = new Map();
  for (const [id, rijen] of per) {
    const a = A.aboVan(rijen, id, nu);
    if (a) S.aboBij.set(id, a);
  }
  S.an = A.analyseer(S.abos, S.gebruikers, nu, S.kader, S.factor.factor);
}

const fnWerkt = () => !!S.fn && !S.fn.fout;
const openTickets = () => S.tickets.filter((t) => t.status === 'nieuw' || t.status === 'in_behandeling').length;

// ---------------------------------------------------------------------------
// Overzicht
// ---------------------------------------------------------------------------

/// Bovenaan elk scherm: wat er aan de inrichting ontbreekt. Op het overzicht
/// ook wat er vandaag aandacht vraagt.
function meldingen(metVandaag = false): string {
  const uit: string[] = [];
  if (S.ontbreekt.abonnementen) {
    uit.push(melding('let-op', `Veritabanında abonelik tabloları henüz yok. Önce SQL dosyasını çalıştır; adımlar ${naarView('systeem', 'Ayarlar')} sayfasında.`));
  } else if (!fnWerkt()) {
    uit.push(melding('let-op', `Sunucudaki yönetim fonksiyonuna ulaşılamıyor, bu yüzden abonelikler ve gelir güncellenmiyor. ${naarView('systeem', 'Ayarlar')} sayfasına bak.`));
  } else if (S.kern && S.abos.length > 0 && !S.status.has('webhook')) {
    uit.push(melding('let-op', `RevenueCat'ten henüz mesaj gelmedi. Webhook olmadan yenileme ve iptaller ancak senkronizasyondan sonra görünür. ${naarView('systeem', 'Ayarlar')} sayfasına bak.`));
  }
  const open = metVandaag ? openTickets() : 0;
  if (open > 0) uit.push(melding('info', `${open} destek mesajı cevap bekliyor. ${naarView('support', 'Desteğe git')}`));
  const bp = metVandaag ? S.kern?.status.betaalprobleem ?? 0 : 0;
  if (bp > 0) uit.push(melding('info', `${bp} abonelikte ödeme alınamadı. Google birkaç gün daha tekrar dener.`));
  return uit.length ? `<div class="mb-5 space-y-2">${uit.join('')}</div>` : '';
}

function uitbetalingBlok(): string {
  const rijen = R.uitbetalingen(S.cijfers, new Date()).map((u) => {
    const nogTeKomen = u.lopend ? (S.verwacht[0]?.bruto ?? 0) * S.factor.factor : 0;
    const toelichting = u.lopend
      ? `şu ana kadarki tutar${nogTeKomen > 0 ? `, bu ay ${euro(nogTeKomen, true)} daha bekleniyor` : ''}`
      : 'ay kapandı';
    return `<div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
      <div class="min-w-0 flex-1">
        <p class="font-semibold">${esc(maandNaam(u.over))} geliri</p>
        <p class="text-xs text-slate-500">Hesabına yaklaşık ${dag(u.rond)} (${afstand(u.rond)}); ${toelichting}</p>
      </div>
      <p class="text-lg font-extrabold tabular-nums">${u.netto === null ? '-' : euro(u.netto)}</p>
    </div>`;
  });
  return blok('Google ödemesi', `<div class="divide-y divide-slate-100">${rijen.join('')}</div>
    ${voet("RevenueCat'e göre net tutar, KDV ve Google komisyonu düşülmüş. Google'ın yatırdığı tutar biraz farklı olabilir; kesin tutar Play Console'da Ödemeler bölümünde.")}`);
}

function toonOverzicht(): string {
  // Zolang de database nog niet is ingericht valt er niets te tellen. Dan geen
  // rij nullen, alleen wat al wel werkt.
  if (S.ontbreekt.abonnementen) {
    return `${meldingen(true)}<div class="grid grid-cols-2 gap-3 xl:grid-cols-4">${tegel('Açık destek mesajı', String(openTickets()), `Toplam ${S.tickets.length} mesaj`)}</div>`;
  }
  const k = S.kern!;
  const nu = new Date();
  const deze = R.maandSleutel(nu);
  const cijfer = S.cijfers.find((c) => c.maand.slice(0, 7) === deze);
  const v0 = S.verwacht[0];
  const v1 = S.verwacht[1];
  const f = S.factor.factor;

  const geld = [
    tegel('Aylık gelir (MRR)', euro(k.mrr, k.mrrGeschat), `Yılda ${euro(k.mrr * 12, k.mrrGeschat)}. Yıllık aboneliklerin on ikide biri sayılır.`),
    tegel('Bu ay net', cijfer?.netto != null ? euro(cijfer.netto) : '-', cijfer?.bruto != null ? `Brüt ${euro(cijfer.bruto)}, bugüne kadar` : (S.omzetBezig ? 'Rakamlar alınıyor' : "RevenueCat'ten henüz rakam yok")),
    tegel('Bu ay daha beklenen', v0 ? euro(v0.bruto * f, true) : '-', v0 ? `${v0.aantal} yenileme, brüt ${euro(v0.bruto)}` : ''),
    tegel('Gelecek ay beklenen', v1 ? euro(v1.bruto * f, true) : '-', v1 ? `${v1.aantal} yenileme, brüt ${euro(v1.bruto)}${v1.proefAantal ? `; denemedekiler kalırsa ${euro(v1.proefBruto)} daha` : ''}` : ''),
  ];
  const zeven = nu.getTime() + 7 * 86400000;
  const proefBijnaKlaar = S.abos.filter((a) => !a.sandbox && R.statusVan(a, nu) === 'proef' && new Date(a.verloopt_op!).getTime() < zeven).length;
  const klanten = [
    tegel('Ücretli abonelik', String(k.betalend), `${k.betalendMaand} aylık, ${k.betalendJaar} yıllık. Son 30 günde yeni: ${k.nieuw30}`),
    tegel('Deneme süresinde', String(k.status.proef), `${proefBijnaKlaar} tanesi bir hafta içinde bitiyor`),
    tegel('İptal etti, süresi devam ediyor', String(k.status.opgezegd), `Son 30 günde iptal: ${k.opgezegd30}, biten: ${k.verlopen30}`),
    tegel('Ödeme sorunu', String(k.status.betaalprobleem), 'Ödeme alınamadı, Google tekrar deniyor', k.status.betaalprobleem > 0 ? 'text-red-700' : ''),
  ];

  const komend = R.afschrijvingen(S.abos, nu, new Date(nu.getTime() + 45 * 86400000), S.kader).slice(0, 8);
  const komendHtml = komend.length === 0 ? leeg('Önümüzdeki 45 günde ödeme yok.') : `<ul class="divide-y divide-slate-100">${komend.map((x) => `
    <li><button data-actie="abo" data-id="${esc(x.abonnement.id)}" class="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-mist">
      <span class="w-24 flex-none text-sm tabular-nums text-slate-600">${dag(x.datum)}</span>
      <span class="min-w-0 flex-1 truncate text-sm">${esc(klantNaam(x.abonnement))}</span>
      ${x.proef ? badge('deneme sonrası', STATUS_KLEUR.proef) : ''}
      <span class="text-sm font-semibold tabular-nums">${euro(x.bedrag, x.geschat)}</span>
    </button></li>`).join('')}</ul>`;

  const laatst = S.events.filter((e) => !e.sandbox && e.type !== 'TEST').slice(0, 8);
  const laatstHtml = laatst.length === 0 ? leeg("RevenueCat'ten henüz mesaj yok.") : `<ul class="divide-y divide-slate-100">${laatst.map((e) => `
    <li><button ${e.abonnement_id ? `data-actie="abo" data-id="${esc(e.abonnement_id)}"` : 'disabled'} class="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-mist">
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-semibold">${esc(eventNaam(e))}</span>
        <span class="block truncate text-xs text-slate-500">${esc(klantNaam({ email: S.abos.find((a) => a.id === e.abonnement_id)?.email ?? null, klant_id: e.klant_id ?? '' }))} · ${dagTijd(e.event_op)}</span>
      </span>
      ${e.prijs ? `<span class="text-sm font-semibold tabular-nums ${e.prijs < 0 ? 'text-red-700' : ''}">${esc(e.valuta === 'EUR' ? euro(e.prijs) : `${e.prijs} ${e.valuta ?? ''}`)}</span>` : ''}
    </button></li>`).join('')}</ul>`;

  const kc = S.kerncijfers;
  const accounts = kc ? `<div class="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
    ${tegel('Hesap', getal(kc.accounts ?? 0), `Yeni: 7 günde ${kc.accounts_7d ?? 0}, 30 günde ${kc.accounts_30d ?? 0}`)}
    ${tegel('Son 30 günde giriş yapan', getal(kc.ingelogd_30d ?? 0), 'Hesabıyla yeniden giriş yapanlar')}
    ${tegel('Buluttaki yolculuklar', getal(kc.ritten_30d ?? 0), `Son 30 gün, ${getal(kc.ritten_auto_30d ?? 0)} tanesi otomatik. Yalnızca yedek kullananlar.`)}
    ${tegel('Açık destek mesajı', String(openTickets()), `Toplam ${S.tickets.length} mesaj`)}
  </div>` : '';

  const personen = (soort: 'aangemaakt_op' | 'laatst_ingelogd') => {
    const rijen = [...(S.gebruikers ?? [])].filter((g) => g[soort]).sort((a, b) => vergelijk(a[soort], b[soort], true)).slice(0, 6);
    return rijen.length === 0 ? leeg(S.gebruikers === null ? 'Yükleniyor.' : 'Henüz yok.') : `<ul class="divide-y divide-slate-100">${rijen.map((g) => `
      <li><button data-actie="gebruiker" data-id="${esc(g.id)}" class="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-mist">
        <span class="min-w-0 flex-1 truncate">${esc(g.email ?? '(e-posta yok)')}</span>${S.aboBij.has(g.id) ? statusBadge(R.statusVan(S.aboBij.get(g.id)!, nu)) : ''}
        <span class="flex-none text-xs tabular-nums text-slate-500">${dagTijd(g[soort])}</span></button></li>`).join('')}</ul>`;
  };

  const rc = S.rc?.cijfers as { id: string; name: string; value: number; unit: string; period: string }[] | undefined;
  const RC_NAAM: Record<string, string> = {
    active_subscriptions: 'Aktif abonelik', active_trials: 'Aktif deneme', mrr: 'MRR', revenue: 'Gelir', new_customers: 'Yeni müşteri', active_users: 'Aktif kullanıcı',
  };
  const rcHtml = rc && rc.length ? `<div class="mt-5">${blok("RevenueCat'e göre", `<dl class="grid gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-3 xl:grid-cols-6">${rc.map((m) => `
    <div><dt class="text-xs text-slate-500">${esc(RC_NAAM[m.id] ?? m.name)}${m.period === 'P28D' ? ' (28 gün)' : ''}</dt>
    <dd class="font-bold tabular-nums">${m.unit === '$' ? euro(m.value) : esc(getal(m.value, 2))}</dd></div>`).join('')}</dl>
    ${voet('RevenueCat bütün satın almalardan kendi sayar. Paneldeki bir rakam buna uymuyorsa Ayarlar sayfasından senkronizasyon yap.')}`)}</div>` : '';

  return `${meldingen(true)}
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">${geld.join('')}</div>
    <div class="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">${klanten.join('')}</div>
    <div class="mt-5 grid gap-5 xl:grid-cols-2">
      ${blok('Yaklaşan ödemeler', komendHtml, naarView('abonnementen', 'Tüm abonelikler'))}
      ${blok('Son olaylar', laatstHtml)}
      ${blok('Son kayıt olanlar', personen('aangemaakt_op'), naarView('gebruikers', 'Tüm kullanıcılar'))}
      ${blok('Son giriş yapanlar', personen('laatst_ingelogd'))}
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

const GEBRUIK_KLEUR: Record<A.Gebruik, string> = {
  yogun: 'bg-violet-50 text-violet-800',
  aktif: 'bg-emerald-50 text-emerald-800',
  pasif: 'bg-amber-50 text-amber-900',
  bos: 'bg-slate-100 text-slate-600',
};
const GEBRUIK_UITLEG: Record<A.Gebruik, string> = {
  yogun: 'Son 30 günde 20 veya daha fazla yolculuk',
  aktif: 'Son 30 günde en az bir yolculuk',
  pasif: 'Eskiden yolculuk kaydetti, son 30 günde hiç yok',
  bos: 'Bulutta yolculuk yok: ya kullanmıyor ya da yedeği kapalı',
};
const gebruikBadge = (g: Gebruiker) => {
  const s = A.gebruikVan(g);
  return badge(A.GEBRUIK_NAAM[s], GEBRUIK_KLEUR[s], GEBRUIK_UITLEG[s]);
};
const sinds = (s: string | null, dagen: number) => !!s && new Date(s).getTime() > Date.now() - dagen * 86400000;

/// De labels naast een abonnement: hoe trouw is de klant en gebruikt hij de app.
function aboBadges(a: Abonnement, g: Gebruiker | undefined): string {
  const uit: string[] = [];
  const s = R.statusVan(a, new Date());
  if (g && !S.gebruikersBeperkt) {
    const u = A.gebruikVan(g);
    if (u !== 'bos') uit.push(u === 'pasif' && R.betaalt(s) ? badge('Kaybetme riski', GEBRUIK_KLEUR.pasif, 'Ödüyor ama son 30 günde yolculuk kaydetmedi') : gebruikBadge(g));
    if (g.voertuigen >= 2) uit.push(badge(`${g.voertuigen} araç`, 'bg-slate-100 text-slate-700'));
  }
  if (sinds(a.gestart_op, 30) && LOPEND.includes(s)) uit.push(badge('Yeni', 'bg-sky-50 text-sky-800', 'Son 30 günde başladı'));
  else if (R.betaalt(s) && A.ooitBetaald(a) && a.gestart_op && !sinds(a.gestart_op, 180)) uit.push(badge('Sadık', 'bg-merk/10 text-merk-dark', 'En az altı aydır abone'));
  return uit.join(' ');
}

const ABO_WAARDE: Record<string, (a: Abonnement, g: Gebruiker | undefined) => string | number | null> = {
  klant: (a) => klantNaam(a).toLowerCase(),
  plan: (a) => a.periode,
  status: (a) => R.STATUS_NAAM[R.statusVan(a, new Date())],
  sinds: (a) => a.gestart_op,
  volgende: (a) => a.verloopt_op,
  login: (_, g) => g?.laatst_ingelogd ?? null,
  actief: (_, g) => g?.laatst_actief ?? null,
  ritten: (_, g) => g?.ritten_30d ?? null,
  betaald: (a) => betaaldDoor(a).bruto,
};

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
    if (S.af.gebruik !== 'alle') {
      const g = a.user_id ? S.perGebruiker.get(a.user_id) : undefined;
      if (S.af.gebruik === 'hesapsiz' ? !!a.user_id : !g || A.gebruikVan(g) !== S.af.gebruik) return false;
    }
    if (z && ![a.email, a.klant_id, a.land, a.store_transactie, a.product, ...a.klant_ids].some((x) => (x ?? '').toLowerCase().includes(z))) return false;
    return true;
  });
  const w = ABO_WAARDE[S.as.kolom] ?? ABO_WAARDE.volgende;
  const van = new Map(rijen.map((a) => [a.id, w(a, a.user_id ? S.perGebruiker.get(a.user_id) : undefined)]));
  return rijen.sort((a, b) => vergelijk(van.get(a.id)!, van.get(b.id)!, S.as.af));
}

const wanneer = (s: string | null | undefined, nooit = '-') =>
  s ? `<span title="${esc(dagTijd(s))}">${dag(s)}<span class="block text-xs text-slate-500">${afstand(s)}</span></span>` : `<span class="text-slate-400">${nooit}</span>`;

function aboTabel(): string {
  const nu = new Date();
  const rijen = gefilterdeAbos();
  if (rijen.length === 0) return leeg('Bu görünümde abonelik yok.');
  const toon = rijen.slice(0, 500);
  const kop = (k: string, naam: string, rechts = false) => sorteerKop('abo', S.as, k, naam, rechts);
  return `<div class="overflow-x-auto"><table class="w-full min-w-[1080px] text-sm">
    <thead><tr class="border-b border-slate-200 text-xs text-slate-500">
      ${kop('klant', 'Müşteri')}${kop('plan', 'Plan')}${kop('status', 'Durum')}${kop('sinds', 'Başlangıç')}${kop('volgende', 'Sonraki ödeme')}
      ${kop('login', 'Son giriş')}${kop('actief', 'Son aktivite')}${kop('ritten', 'Yolculuk (30 gün)', true)}${kop('betaald', 'Ödenen', true)}
    </tr></thead>
    <tbody class="divide-y divide-slate-100">${toon.map((a) => {
      const s = R.statusVan(a, nu);
      const p = R.prijsEur(a, S.kader);
      const b = betaaldDoor(a);
      const g = a.user_id ? S.perGebruiker.get(a.user_id) : undefined;
      let volgende = '-';
      if (a.verloopt_op) {
        if (R.verlengt(a, nu)) volgende = `${dag(a.verloopt_op)}<span class="block text-xs text-slate-500">${afstand(a.verloopt_op)}</span>`;
        else if (s === 'betaalprobleem') volgende = `<span class="text-red-700">${dag(a.betaalprobleem_op ?? a.verloopt_op)}<span class="block text-xs">ödeme alınamadı</span></span>`;
        else if (LOPEND.includes(s)) volgende = `<span class="text-slate-500">yok<span class="block text-xs">bitiş ${dag(a.verloopt_op)}</span></span>`;
        else volgende = `<span class="text-slate-500">yok<span class="block text-xs">bitti ${dag(a.verloopt_op)}</span></span>`;
      }
      const labels = aboBadges(a, g);
      return `<tr data-actie="abo" data-id="${esc(a.id)}" class="cursor-pointer align-top hover:bg-mist">
        <td class="px-3 py-2.5"><span class="block max-w-[260px] truncate font-semibold">${esc(klantNaam(a))}</span>
          <span class="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-500">${esc(a.land ?? 'ülke bilinmiyor')}${a.sandbox ? ' · test' : ''} ${labels}</span></td>
        <td class="px-3 py-2.5">${esc(periodeNaam(a.periode))}<span class="block text-xs text-slate-500">${p.bedrag === null ? '' : euro(p.bedrag, p.geschat)}</span></td>
        <td class="px-3 py-2.5">${statusBadge(s)}</td>
        <td class="px-3 py-2.5 tabular-nums">${wanneer(a.gestart_op)}</td>
        <td class="px-3 py-2.5 tabular-nums">${volgende}</td>
        <td class="px-3 py-2.5 tabular-nums">${g ? wanneer(g.laatst_ingelogd, 'hiç') : `<span class="text-slate-400">${a.user_id ? '-' : 'hesapsız'}</span>`}</td>
        <td class="px-3 py-2.5 tabular-nums">${wanneer(g?.laatst_actief)}</td>
        <td class="px-3 py-2.5 text-right tabular-nums">${g && !S.gebruikersBeperkt ? `${g.ritten_30d}<span class="block text-xs text-slate-500">toplam ${getal(g.ritten)}</span>` : '<span class="text-slate-400">-</span>'}</td>
        <td class="px-3 py-2.5 text-right tabular-nums">${b.n ? `${euro(b.bruto)}<span class="block text-xs text-slate-500">${b.n} ödeme</span>` : '<span class="text-slate-400">-</span>'}</td>
      </tr>`;
    }).join('')}</tbody></table></div>
    ${voet(`${rijen.length} abonelik${rijen.length > toon.length ? `, ilk ${toon.length} tanesi gösteriliyor; CSV dosyasında hepsi var` : ''}. Sıralamak için sütun başlığına tıkla. "Ödenen", webhook ile gelen ödemeleri sayar. Giriş ve yolculuk bilgisi yalnızca hesabı olan müşterilerde var; yolculuklar bulut yedeği açıksa görünür.`)}`;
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
    ['lopend', 'Devam eden'], ['actief', 'Aktif'], ['proef', 'Deneme'], ['opgezegd', 'İptal edildi'],
    ['betaalprobleem', 'Ödeme sorunu'], ['verlopen', 'Süresi doldu'], ['terugbetaald', 'İade edildi'],
    ['overig', 'Tek seferlik ve hediye'], ['alle', 'Tümü'],
  ];
  const keuze = (id: string, naam: string, nu_: string, opties: [string, string][]) =>
    `<select data-keuze="${id}" class="${veld}" aria-label="${naam}">${opties.map(([v, n]) => `<option value="${v}"${nu_ === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  return `${meldingen()}
    <div class="flex flex-wrap gap-2">${chips.map(([id, naam]) => chip(`data-actie="abo-status" data-status="${id}"`, S.af.status === id, naam, tel[id] ?? 0)).join('')}</div>
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <input data-invoer="abo-zoek" value="${esc(S.af.zoek)}" type="search" aria-label="Abonelik ara" placeholder="E-posta, müşteri no, ülke veya sipariş no" class="${veld} w-full sm:w-80" />
      ${keuze('abo-periode', 'Plan', S.af.periode, [['alle', 'Aylık ve yıllık'], ['maand', 'Yalnızca aylık'], ['jaar', 'Yalnızca yıllık']])}
      ${keuze('abo-gebruik', 'Kullanım', S.af.gebruik, [['alle', 'Her kullanım'], ['yogun', 'Yoğun kullanıcılar'], ['aktif', 'Kullanıyor'], ['pasif', 'Pasif (risk)'], ['bos', 'Yolculuk yok'], ['hesapsiz', 'Hesapsız']])}
      <label class="flex items-center gap-2 text-sm text-slate-600"><input data-keuze="abo-sandbox" type="checkbox"${S.af.sandbox ? ' checked' : ''} /> Test satın almalarını göster</label>
      <button data-actie="abo-csv" class="${knop} ml-auto">CSV indir</button>
    </div>
    <div id="abo-tabel" class="mt-4 rounded-xl border border-slate-200 bg-white">${aboTabel()}</div>`;
}

const ladeRij = (label: string, waarde: string) => `<div class="flex gap-3 py-1.5"><dt class="w-40 flex-none text-slate-500">${label}</dt><dd class="min-w-0 flex-1 break-words">${waarde}</dd></div>`;

function ladeTickets(tickets: Ticket[]): string {
  return tickets.length ? `<h3 class="mt-7 font-bold">Destek mesajları</h3><ul class="mt-2 divide-y divide-slate-100 text-sm">${tickets.map((t) => `
    <li><button data-actie="ticket-open" data-id="${esc(t.id)}" class="flex w-full items-center gap-3 py-2 text-left hover:text-merk">
      <span class="min-w-0 flex-1 truncate">${esc(t.onderwerp)}</span>${badge(TICKET_STATUS[t.status] ?? t.status, TICKET_KLEUR[t.status] ?? '')}
      <span class="text-xs text-slate-500">${dag(t.created_at)}</span></button></li>`).join('')}</ul>` : '';
}

function gebruikRijen(g: Gebruiker): string {
  return `${ladeRij('Hesap açılışı', dagTijd(g.aangemaakt_op))}
    ${ladeRij('Son giriş', g.laatst_ingelogd ? `${dagTijd(g.laatst_ingelogd)} (${afstand(g.laatst_ingelogd)})` : 'hiç')}
    ${S.gebruikersBeperkt ? '' : ladeRij('Son aktivite', g.laatst_actief ? `${dagTijd(g.laatst_actief)} (${afstand(g.laatst_actief)})` : '-')}
    ${ladeRij('Araç', String(g.voertuigen))}
    ${ladeRij('Yolculuk', S.gebruikersBeperkt ? getal(g.ritten) : `7 günde ${g.ritten_7d}, 30 günde ${g.ritten_30d}, toplam ${getal(g.ritten)}${g.ritten ? ` (${procent(g.ritten_auto / g.ritten)} otomatik)` : ''}`)}
    ${S.gebruikersBeperkt ? '' : ladeRij('Kilometre', `${getal(g.km)} km`) + ladeRij('Gider kaydı', getal(g.kosten))}
    ${ladeRij('Son yolculuk', g.laatste_rit ? `${dag(g.laatste_rit)} (${afstand(g.laatste_rit)})` : '-')}`;
}

function toonLade(id: string) {
  const a = S.abos.find((x) => x.id === id);
  if (!a) return;
  const nu = new Date();
  const s = R.statusVan(a, nu);
  const p = R.prijsEur(a, S.kader);
  const ev = S.perAbo.get(a.id) ?? [];
  const b = betaaldDoor(a);
  const g = a.user_id ? S.perGebruiker.get(a.user_id) : undefined;
  const tickets = S.tickets.filter((t) => (a.user_id && t.user_id === a.user_id) || (a.email && t.email.toLowerCase() === a.email.toLowerCase()));
  let einde = '';
  if (a.verloopt_op) {
    einde = R.verlengt(a, nu)
      ? ladeRij('Sonraki ödeme', `${dag(a.verloopt_op)} (${afstand(a.verloopt_op)}), ${euro(p.bedrag, p.geschat)}`)
      : ladeRij(s === 'betaalprobleem' ? 'Ödenmiş süre sonu' : LOPEND.includes(s) ? 'Bitiş' : 'Bitti', `${dag(a.verloopt_op)} (${afstand(a.verloopt_op)})`);
  }
  $('lade-inhoud').innerHTML = `
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="break-words text-lg font-extrabold">${esc(klantNaam(a))}</h2>
        <p class="mt-1 flex flex-wrap items-center gap-1.5">${statusBadge(s)} ${aboBadges(a, g)} <span class="text-sm text-slate-600">${esc(periodeNaam(a.periode))} abonelik${a.sandbox ? ', test satın alması' : ''}</span></p>
      </div>
      <button data-actie="lade-dicht" class="${knop}">Kapat</button>
    </div>
    <dl class="mt-5 divide-y divide-slate-100 text-sm">
      ${ladeRij('Dönem fiyatı', `${euro(p.bedrag, p.geschat)}${p.geschat && p.bedrag !== null ? ' <span class="text-slate-500">(tahmin: euro ile ödeme henüz gelmedi)</span>' : ''}`)}
      ${ladeRij('Başlangıç', dag(a.gestart_op))}
      ${ladeRij('Bu dönem başlangıcı', dag(a.periode_start))}
      ${einde}
      ${a.opgezegd_op ? ladeRij('İptal tarihi', `${dag(a.opgezegd_op)}${a.opzegreden ? `, ${esc(REDEN[a.opzegreden] ?? a.opzegreden)}` : ''}`) : ''}
      ${a.betaalprobleem_op ? ladeRij('Ödeme alınamadı', `${dag(a.betaalprobleem_op)}${a.respijt_tot ? `, erişim ${dag(a.respijt_tot)} tarihine kadar` : ''}`) : ''}
      ${a.terugbetaald_op ? ladeRij('İade tarihi', dag(a.terugbetaald_op)) : ''}
      ${ladeRij('Bugüne kadar ödenen', b.n ? `${b.n} ödemede ${euro(b.bruto)}, net yaklaşık ${euro(b.bruto * S.factor.factor)}` : 'Webhook ile ödeme gelmedi')}
      ${ladeRij('Ülke', esc(a.land ?? 'bilinmiyor'))}
      ${ladeRij('Mağaza', esc(a.store === 'play_store' ? 'Google Play' : a.store ?? 'bilinmiyor'))}
      ${ladeRij('Ürün', `${esc(a.product)}${a.plan ? ` (${esc(a.plan)})` : ''}`)}
      ${ladeRij('Sipariş numarası', a.store_transactie ? `<span class="font-mono text-xs">${esc(a.store_transactie)}</span>` : '-')}
      ${ladeRij('Hesap', a.email ? `<a class="text-merk underline" href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : 'Hesap yok: giriş yapmadan satın almış')}
      ${ladeRij('Müşteri numarası', `<span class="break-all font-mono text-xs">${esc(a.klant_id)}</span>`)}
      ${ladeRij('Bilginin tarihi', `${dagTijd(a.status_op)} (${a.gesynchroniseerd_op ? 'senkronizasyon' : 'webhook'})`)}
    </dl>
    <div class="mt-4 flex flex-wrap items-center gap-2">
      <button data-actie="abo-ververs" data-id="${esc(a.id)}" class="${knop}"${fnWerkt() ? '' : ' disabled'}>RevenueCat'ten yeniden al</button>
      <span id="lade-melding" class="text-sm text-slate-500"></span>
    </div>
    ${g ? `<h3 class="mt-7 font-bold">Uygulama kullanımı</h3><dl class="mt-2 divide-y divide-slate-100 text-sm">${gebruikRijen(g)}</dl>` : ''}
    <h3 class="mt-7 font-bold">Geçmiş</h3>
    ${ev.length === 0 ? '<p class="mt-2 text-sm text-slate-500">Henüz mesaj yok. Geçmiş, webhook kurulduktan sonraki ilk mesajla başlar.</p>' : `<ol class="mt-2 divide-y divide-slate-100 text-sm">${ev.map((e) => `
      <li class="flex items-baseline gap-3 py-2">
        <span class="w-36 flex-none text-xs tabular-nums text-slate-500">${dagTijd(e.event_op)}</span>
        <span class="min-w-0 flex-1">${esc(eventNaam(e))}${e.reden && e.type !== 'CANCELLATION' ? `<span class="text-slate-500">, ${esc(REDEN[e.reden] ?? e.reden)}</span>` : ''}</span>
        ${e.prijs ? `<span class="font-semibold tabular-nums ${e.prijs < 0 ? 'text-red-700' : ''}">${esc(e.valuta === 'EUR' ? euro(e.prijs) : `${e.prijs} ${e.valuta ?? ''}`)}</span>` : ''}
      </li>`).join('')}</ol>`}
    ${ladeTickets(tickets)}`;
  $('lade').classList.remove('hidden');
}

function csvAbos() {
  const nu = new Date();
  downloadCsv('abonelikler', ['Müşteri', 'E-posta', 'Müşteri no', 'Ülke', 'Plan', 'Durum', 'Fiyat (EUR)', 'Başlangıç', 'Sonraki ödeme veya bitiş', 'Yenileniyor', 'İptal tarihi',
    'Ödenen brüt (EUR)', 'Ödeme sayısı', 'Son giriş', 'Son aktivite', 'Yolculuk 30 gün', 'Yolculuk toplam', 'Km', 'Araç', 'Kullanım', 'Sipariş no', 'Test'],
  gefilterdeAbos().map((a) => {
    const b = betaaldDoor(a);
    const g = a.user_id ? S.perGebruiker.get(a.user_id) : undefined;
    return [klantNaam(a), a.email ?? '', a.klant_id, a.land ?? '', periodeNaam(a.periode), R.STATUS_NAAM[R.statusVan(a, nu)],
      csvBedrag(R.prijsEur(a, S.kader).bedrag), csvDatum(a.gestart_op), csvDatum(a.verloopt_op), R.verlengt(a, nu) ? 'evet' : 'hayır',
      csvDatum(a.opgezegd_op), csvBedrag(b.bruto), b.n, csvDatum(g?.laatst_ingelogd), csvDatum(g?.laatst_actief), g?.ritten_30d ?? '', g?.ritten ?? '',
      g ? Math.round(g.km) : '', g?.voertuigen ?? '', g ? A.GEBRUIK_NAAM[A.gebruikVan(g)] : '', a.store_transactie ?? '', a.sandbox ? 'evet' : 'hayır'];
  }));
}

// ---------------------------------------------------------------------------
// Inkomsten
// ---------------------------------------------------------------------------

/// Gestapelde staven per maand: wat wij houden, wat naar Google gaat, wat
/// belasting is. Samen de hoogte van de staaf: wat klanten betaalden.
function omzetGrafiek(): string {
  const rijen = [...S.cijfers]
    .filter((c) => c.bruto !== null && c.na_btw !== null && c.netto !== null)
    .sort((a, b) => (a.maand < b.maand ? -1 : 1))
    .slice(-12);
  return staven({
    rijen: rijen.map((c) => ({ maand: c.maand.slice(0, 7), waarden: [c.netto as number, (c.na_btw as number) - (c.netto as number), (c.bruto as number) - (c.na_btw as number)] })),
    reeksen: [{ naam: 'Bize kalan net', kleur: 'var(--reeks-1)' }, { naam: 'Google komisyonu', kleur: 'var(--reeks-2)' }, { naam: 'KDV', kleur: 'var(--reeks-3)' }],
    stapel: true, toon: (n) => euro(n), as: euro0, topLabel: true,
    extraTip: (i) => [['Müşterilerin ödediği', euro(rijen[i].bruto)]],
    uitleg: 'Ay başına gelir: net, komisyon ve KDV. Rakamlar alttaki tabloda.',
  });
}

function toonInkomsten(): string {
  if (S.ontbreekt.abonnementen) return meldingen();
  const nu = new Date();
  const deze = R.maandSleutel(nu);
  const vorige = R.maandSleutel(new Date(nu.getFullYear(), nu.getMonth() - 1, 1));
  const cijfer = (m: string) => S.cijfers.find((c) => c.maand.slice(0, 7) === m);
  const uitBerichten = R.omzetUitBerichten(S.events, S.kader);
  const f = S.factor;
  const factorUitleg = f.bron === 'revenuecat' ? "RevenueCat'teki son tam aydan ölçüldü"
    : f.bron === 'berichten' ? 'webhook ile gelen ödemelerden ölçüldü'
    : 'Hollanda için varsayım: fiyatın içinde %21 KDV ve %15 Google komisyonu';

  const tegels = [
    tegel(`${maandNaam(deze)} net`, cijfer(deze)?.netto != null ? euro(cijfer(deze)!.netto) : '-', cijfer(deze)?.bruto != null ? `Brüt ${euro(cijfer(deze)!.bruto)}, bugüne kadar` : 'Henüz rakam yok'),
    tegel(`${maandNaam(vorige)} net`, cijfer(vorige)?.netto != null ? euro(cijfer(vorige)!.netto) : '-', cijfer(vorige)?.bruto != null ? `Brüt ${euro(cijfer(vorige)!.bruto)}` : 'Henüz rakam yok'),
    tegel('Gelecek ay beklenen', S.verwacht[1] ? euro(S.verwacht[1].bruto * f.factor, true) : '-', S.verwacht[1] ? `Net, ${S.verwacht[1].aantal} yenilemeden` : ''),
    tegel('Bize kalan pay', `%${getal(f.factor * 100, 1)}`, `Ödenen her eurodan; ${factorUitleg}`),
  ];

  const maanden = [...new Set([...S.cijfers.map((c) => c.maand.slice(0, 7)), ...uitBerichten.keys()])].sort().reverse().slice(0, 14);
  const cel = 'px-3 py-2 text-right tabular-nums';
  const maandTabel = maanden.length === 0 ? leeg(S.omzetBezig ? "Rakamlar RevenueCat'ten alınıyor." : "Henüz gelir rakamı yok. Bağlantı çalışınca RevenueCat'ten gelir (Ayarlar).") : `
    <div class="overflow-x-auto"><table class="w-full min-w-[680px] text-sm">
      <thead><tr class="border-b border-slate-200 text-xs text-slate-500">
        <th class="px-4 py-2 text-left font-semibold">Ay</th><th class="${cel} font-semibold">Brüt</th><th class="${cel} font-semibold">KDV</th>
        <th class="${cel} font-semibold">Google komisyonu</th><th class="${cel} font-semibold">Net</th><th class="${cel} font-semibold">Ödeme</th><th class="${cel} pr-4 font-semibold">İade</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">${maanden.map((m) => {
        const c = cijfer(m);
        const e = uitBerichten.get(m);
        const heeft = c && c.bruto !== null && c.na_btw !== null && c.netto !== null;
        return `<tr>
          <td class="whitespace-nowrap px-4 py-2 font-semibold">${esc(maandNaam(m))}${m === deze ? ' <span class="font-normal text-slate-500">(sürüyor)</span>' : ''}</td>
          <td class="${cel}">${heeft ? euro(c!.bruto) : e ? euro(e.bruto + e.terug, true) : '-'}</td>
          <td class="${cel}">${heeft ? euro((c!.bruto as number) - (c!.na_btw as number)) : '-'}</td>
          <td class="${cel}">${heeft ? euro((c!.na_btw as number) - (c!.netto as number)) : '-'}</td>
          <td class="${cel} font-bold">${heeft ? euro(c!.netto) : e?.netto != null ? euro(e.netto, true) : '-'}</td>
          <td class="${cel}">${e ? e.betalingen : '-'}</td>
          <td class="${cel} pr-4">${e && e.terugbetalingen ? `${e.terugbetalingen} (${euro(e.terug)})` : '-'}</td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${voet("Tutarlar RevenueCat'ten gelir ve euroya çevrilmiştir. Ödeme sayıları webhook mesajlarından gelir, yani webhook'un kurulduğu günden başlar. ≈ işaretli tutar, aylık rakam eksik olduğu için tek tek mesajlardan toplanmıştır.")}`;

  const totaal = S.verwacht.reduce((t, v) => ({ aantal: t.aantal + v.aantal, bruto: t.bruto + v.bruto, proef: t.proef + v.proefBruto }), { aantal: 0, bruto: 0, proef: 0 });
  const verwachtTabel = `<div class="overflow-x-auto"><table class="w-full min-w-[600px] text-sm">
      <thead><tr class="border-b border-slate-200 text-xs text-slate-500">
        <th class="px-4 py-2 text-left font-semibold">Ay</th><th class="${cel} font-semibold">Yenileme</th><th class="${cel} font-semibold">Brüt</th>
        <th class="${cel} font-semibold">Net</th><th class="${cel} pr-4 font-semibold">Denemedekiler kalırsa ek</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">${S.verwacht.map((v, i) => `<tr>
        <td class="whitespace-nowrap px-4 py-2 font-semibold">${esc(maandNaam(v.maand))}${i === 0 ? ' <span class="font-normal text-slate-500">(bugünden itibaren)</span>' : ''}</td>
        <td class="${cel}">${v.aantal}</td><td class="${cel}">${euro(v.bruto, v.geschat && v.bruto > 0)}</td>
        <td class="${cel} font-bold">${euro(v.bruto * f.factor, v.bruto > 0)}</td>
        <td class="${cel} pr-4">${v.proefAantal ? `${euro(v.proefBruto * f.factor, true)} (${v.proefAantal})` : '-'}</td></tr>`).join('')}
        <tr class="bg-mist font-bold"><td class="px-4 py-2">On iki ay</td><td class="${cel}">${totaal.aantal}</td><td class="${cel}">${euro(totaal.bruto)}</td>
        <td class="${cel}">${euro(totaal.bruto * f.factor, true)}</td><td class="${cel} pr-4">${totaal.proef ? euro(totaal.proef * f.factor, true) : '-'}</td></tr>
      </tbody></table></div>
      ${voet(`Şu an ödeyen ve iptal etmeyen herkes kalır ve yeni kimse gelmezse gelecek tutar budur. İptal edilen ve ödeme sorunu olan abonelikler sayılmaz. Yeni abone ve kayıp hesaba katılmış tahmin ${naarView('analiz', 'Analiz')} sayfasında.`)}`;

  const betalingen = S.events.filter((e) => !e.sandbox && e.prijs).slice(0, 60);
  const betalingenHtml = betalingen.length === 0 ? leeg('Webhook ile henüz ödeme gelmedi.') : `<div class="overflow-x-auto"><table class="w-full min-w-[640px] text-sm">
      <thead><tr class="border-b border-slate-200 text-left text-xs text-slate-500">
        <th class="px-4 py-2 font-semibold">Tarih</th><th class="px-3 py-2 font-semibold">Müşteri</th><th class="px-3 py-2 font-semibold">Tür</th>
        <th class="${cel} font-semibold">Ödenen</th><th class="${cel} pr-4 font-semibold">Net</th></tr></thead>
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

  return `${meldingen()}
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">${tegels.join('')}</div>
    <div class="mt-5">${uitbetalingBlok()}</div>
    <div class="mt-5">${blok('Aylık gelir', `${omzetGrafiek()}${maandTabel}`, S.omzetBezig ? '<span class="text-xs text-slate-500">Rakamlar alınıyor</span>' : '')}</div>
    <div class="mt-5">${blok('Mevcut abonelerden beklenen gelir', verwachtTabel)}</div>
    <div class="mt-5">${blok('Son ödemeler', betalingenHtml)}</div>`;
}

// ---------------------------------------------------------------------------
// Support
// ---------------------------------------------------------------------------

function gefilterdeTickets(): Ticket[] {
  const z = S.tf.zoek.trim().toLowerCase();
  const laatst = (t: Ticket) => t.laatste_bericht_op ?? t.created_at;
  return S.tickets.filter((t) => {
    if (S.tf.status === 'open' && !(t.status === 'nieuw' || t.status === 'in_behandeling')) return false;
    if (S.tf.status !== 'open' && S.tf.status !== 'alle' && t.status !== S.tf.status) return false;
    if (z && ![t.onderwerp, t.email, t.bericht, t.antwoord].some((x) => (x ?? '').toLowerCase().includes(z))) return false;
    return true;
  }).sort((a, b) => laatst(b).localeCompare(laatst(a)));
}

/// Zolang de berichtenmigratie niet is uitgevoerd kent een ticket maar een antwoord.
const kentGesprek = (t: Ticket) => 'laatste_van' in t;

function ticketLijst(): string {
  const rijen = gefilterdeTickets();
  if (rijen.length === 0) return leeg('Bu görünümde mesaj yok.');
  return `<ul class="divide-y divide-slate-100">${rijen.map((t) => `
    <li><button data-actie="ticket" data-id="${esc(t.id)}" class="block w-full px-4 py-3 text-left hover:bg-mist ${S.ticket === t.id ? 'bg-mist' : ''}">
      <span class="flex items-center gap-2"><span class="min-w-0 flex-1 truncate font-semibold">${esc(t.onderwerp)}</span>${badge(TICKET_STATUS[t.status] ?? t.status, TICKET_KLEUR[t.status] ?? '')}</span>
      <span class="mt-0.5 block truncate text-xs text-slate-500">${esc(t.email)} · ${esc(CATEGORIE[t.categorie] ?? t.categorie)} · ${afstand(t.laatste_bericht_op ?? t.created_at)}</span>
    </button></li>`).join('')}</ul>`;
}

function gesprekHtml(t: Ticket): string {
  const g = S.gesprek;
  if (kentGesprek(t) && g?.id !== t.id) return '<p class="text-sm text-slate-500">Yazışma alınıyor.</p>';
  if (kentGesprek(t) && g?.fout) return melding('fout', `Yazışma alınamadı: ${esc(g.fout)}`);
  const rijen: Pick<Bericht, 'van' | 'tekst' | 'created_at' | 'push_op'>[] = kentGesprek(t) && g ? g.rijen : [
    { van: 'klant', tekst: t.bericht, created_at: t.created_at, push_op: null },
  ];
  return `<ol class="space-y-3">${rijen.map((b) => {
    const wij = b.van === 'team';
    return `<li class="flex ${wij ? 'justify-end' : 'justify-start'}"><div class="max-w-[85%]">
      <p class="whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${wij ? 'rounded-br-sm bg-merk text-white' : 'rounded-bl-sm bg-mist'}">${esc(b.tekst)}</p>
      <p class="mt-1 px-1 text-xs text-slate-500 ${wij ? 'text-right' : ''}">${wij ? 'Biz' : 'Müşteri'} · ${dagTijd(b.created_at)}${wij && b.push_op ? ' · telefona bildirildi' : ''}</p>
    </div></li>`;
  }).join('')}</ol>`;
}

function ticketDetail(): string {
  const t = S.tickets.find((x) => x.id === S.ticket);
  if (!t) return leeg('Listeden bir mesaj seç.');
  const nu = new Date();
  const abo = S.abos.filter((a) => !a.sandbox && ((t.user_id && a.user_id === t.user_id) || (a.email && a.email.toLowerCase() === t.email.toLowerCase())))
    .sort((a, b) => (LOPEND.includes(R.statusVan(a, nu)) ? 0 : 1) - (LOPEND.includes(R.statusVan(b, nu)) ? 0 : 1))[0];
  const g = (S.gebruikers ?? []).find((x) => x.id === t.user_id || (x.email ?? '').toLowerCase() === t.email.toLowerCase());
  const eerder = S.tickets.filter((x) => x.id !== t.id && x.email.toLowerCase() === t.email.toLowerCase());
  const klant = abo
    ? `<button data-actie="abo" data-id="${esc(abo.id)}" class="text-left hover:text-merk">${statusBadge(R.statusVan(abo, nu))} ${esc(periodeNaam(abo.periode))}, ${dag(abo.gestart_op)} tarihinden beri</button>`
    : S.ontbreekt.abonnementen ? 'Abonelikler henüz bağlı değil' : `Bu e-posta adresinde abonelik bulunamadı${t.user_id ? '' : '. Mesaj hesapsız gönderilmiş; hesapsız yapılan bir satın alma bu şekilde bulunamaz'}`;
  return `<div class="p-5">
    <div class="flex flex-wrap items-start gap-2">
      <h2 class="min-w-0 flex-1 break-words text-lg font-extrabold">${esc(t.onderwerp)}</h2>
      ${badge(CATEGORIE[t.categorie] ?? t.categorie, 'bg-slate-100 text-slate-700')}
    </div>
    <p class="mt-1 text-sm text-slate-500">
      <a class="text-merk underline" href="mailto:${esc(t.email)}?subject=${encodeURIComponent('Re: ' + t.onderwerp)}">${esc(t.email)}</a>
      · ${dagTijd(t.created_at)} · sürüm ${esc(t.app_versie ?? '?')} · ${esc(t.platform ?? '?')} · ${esc(t.land ?? '?')}/${esc(t.taal ?? '?')}
    </p>
    <div class="mt-3 rounded-lg bg-mist px-3 py-2 text-sm">
      <p><span class="text-slate-500">Abonelik:</span> ${klant}</p>
      ${g ? `<p class="mt-1"><span class="text-slate-500">Hesap:</span> <button data-actie="gebruiker" data-id="${esc(g.id)}" class="text-merk underline">${dag(g.aangemaakt_op)} tarihinde açıldı, ${g.voertuigen} araç, ${getal(g.ritten)} yolculuk</button></p>` : ''}
      ${eerder.length ? `<p class="mt-1"><span class="text-slate-500">Diğer mesajları:</span> ${eerder.map((x) => `<button data-actie="ticket" data-id="${esc(x.id)}" class="mr-2 text-merk underline">${esc(x.onderwerp)}</button>`).join('')}</p>` : ''}
    </div>
    <div id="gesprek" class="mt-4 lg:max-h-[46vh] lg:overflow-y-auto">${gesprekHtml(t)}</div>

    ${t.platform === 'web' ? `<p class="mt-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Bu mesaj web sitesinden geldi. Gönderen uygulamayı kullanmıyor olabilir ve buradaki cevabı görmez.
      <a class="font-bold underline" href="mailto:${esc(t.email)}?subject=${encodeURIComponent('Re: ' + t.onderwerp)}">E-postayla cevapla</a></p>` : ''}
    <div class="mt-6 flex flex-wrap items-center gap-2">
      <label for="antwoord" class="font-bold">Cevap</label>
      <select data-keuze="sjabloon" class="${veld} ml-auto" aria-label="Hazır cevap ekle">
        <option value="">Hazır cevap ekle (Hollandaca)</option>
        ${SJABLONEN.map((s) => `<option value="${esc(s.id)}">${esc(s.naam)}</option>`).join('')}
      </select>
    </div>
    <textarea id="antwoord" rows="${kentGesprek(t) ? 5 : 8}" class="mt-2 w-full rounded-lg border border-slate-300 p-3 text-[15px] leading-relaxed" placeholder="Cevabın. Kullanıcı bunu uygulamada okur ve oradan geri yazabilir.">${kentGesprek(t) ? '' : esc(t.antwoord ?? '')}</textarea>
    ${!kentGesprek(t) && t.beantwoord_op ? `<p class="mt-1 text-xs text-slate-500">Son cevap: ${dagTijd(t.beantwoord_op)}</p>` : ''}
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <button data-actie="ticket-verstuur" class="${knopVol}">${!kentGesprek(t) && t.antwoord ? 'Cevabı güncelle' : 'Cevabı gönder'}</button>
      <select id="ticket-status" class="${veld}" aria-label="Durum">
        ${Object.entries(TICKET_STATUS).map(([k, v]) => `<option value="${k}"${k === t.status ? ' selected' : ''}>${v}</option>`).join('')}
      </select>
      <button data-actie="ticket-status" class="${knop}">Yalnızca durumu kaydet</button>
      <button data-actie="ticket-weg" class="ml-auto text-sm text-slate-500 underline hover:text-red-700">Sil</button>
    </div>
    <p id="ticket-melding" class="mt-2 min-h-[1.25rem] text-sm text-emerald-700" role="status"></p>

    ${S.ontbreekt.notities ? '' : `<div class="mt-4 border-t border-slate-100 pt-4">
      <label for="notitie" class="font-bold">Kendi notum</label>
      <p class="text-xs text-slate-500">Yalnızca bu panelde görünür, kullanıcı görmez.</p>
      <textarea id="notitie" rows="3" class="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm">${esc(S.notities.get(t.id) ?? '')}</textarea>
      <button data-actie="notitie" class="${knop} mt-2">Notu kaydet</button>
      <span id="notitie-melding" class="ml-2 text-sm text-emerald-700"></span>
    </div>`}
  </div>`;
}

function ticketTabs(): string {
  const tel = (f: (t: Ticket) => boolean) => S.tickets.filter(f).length;
  const tabs: [string, string, number][] = [
    ['open', 'Açık', openTickets()],
    ['beantwoord', 'Cevaplandı', tel((t) => t.status === 'beantwoord')],
    ['gesloten', 'Kapandı', tel((t) => t.status === 'gesloten')],
    ['alle', 'Tümü', S.tickets.length],
  ];
  return tabs.map(([id, naam, n]) => chip(`data-actie="ticket-filter" data-status="${id}"`, S.tf.status === id, naam, n)).join('');
}

function toonSupport(): string {
  return `<div class="flex flex-wrap items-center gap-2">
      <div id="ticket-tabs" class="contents">${ticketTabs()}</div>
      <input data-invoer="ticket-zoek" value="${esc(S.tf.zoek)}" type="search" aria-label="Mesaj ara" placeholder="Mesajlarda ara" class="${veld} ml-auto w-full sm:w-72" />
    </div>
    <div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div id="ticket-lijst" class="min-w-0 rounded-xl border border-slate-200 bg-white lg:max-h-[78vh] lg:overflow-y-auto">${ticketLijst()}</div>
      <div id="ticket-detail" class="min-w-0 rounded-xl border border-slate-200 bg-white">${ticketDetail()}</div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Gebruikers
// ---------------------------------------------------------------------------

const lopendAbo = (g: Gebruiker): Status | null => {
  const a = S.aboBij.get(g.id);
  return a ? R.statusVan(a, new Date()) : null;
};
const heeftPremium = (g: Gebruiker) => {
  const s = lopendAbo(g);
  return s !== null && (LOPEND.includes(s) || s === 'eenmalig' || s === 'cadeau');
};

/// De snelfilters. `gebruik` betekent: heeft de analysemigratie nodig.
const G_FILTER: { id: string; naam: string; gebruik?: boolean; test: (g: Gebruiker) => boolean }[] = [
  { id: 'alle', naam: 'Tümü', test: () => true },
  { id: 'yeni7', naam: '7 günde kayıt', test: (g) => sinds(g.aangemaakt_op, 7) },
  { id: 'yeni30', naam: '30 günde kayıt', test: (g) => sinds(g.aangemaakt_op, 30) },
  { id: 'giris7', naam: '7 günde giriş', test: (g) => sinds(g.laatst_ingelogd, 7) },
  { id: 'yogun', naam: 'Yoğun', gebruik: true, test: (g) => A.gebruikVan(g) === 'yogun' },
  { id: 'aktif', naam: 'Kullanıyor', gebruik: true, test: (g) => A.gebruikVan(g) === 'aktif' },
  { id: 'pasif', naam: 'Pasif', gebruik: true, test: (g) => A.gebruikVan(g) === 'pasif' },
  { id: 'bos', naam: 'Yolculuk yok', test: (g) => g.ritten === 0 },
  { id: 'premium', naam: 'Premium', test: heeftPremium },
  { id: 'ucretsiz', naam: 'Ücretsiz', test: (g) => !heeftPremium(g) },
  { id: 'aday', naam: 'Premium adayı', gebruik: true, test: (g) => !heeftPremium(g) && g.ritten_30d >= 5 },
  { id: 'girmedi', naam: 'Hiç girmedi', test: (g) => !g.laatst_ingelogd },
  { id: 'onaysiz', naam: 'E-posta onaysız', test: (g) => !g.bevestigd },
];

const G_WAARDE: Record<string, (g: Gebruiker) => string | number | null> = {
  eposta: (g) => (g.email ?? '').toLowerCase(),
  abonelik: (g) => { const s = lopendAbo(g); return s ? R.STATUS_NAAM[s] : null; },
  kayit: (g) => g.aangemaakt_op,
  giris: (g) => g.laatst_ingelogd,
  aktivite: (g) => g.laatst_actief,
  r30: (g) => g.ritten_30d,
  ritten: (g) => g.ritten,
  km: (g) => g.km,
  arac: (g) => g.voertuigen,
  sonyol: (g) => g.laatste_rit,
  destek: (g) => g.tickets,
};

function gefilterdeGebruikers(): Gebruiker[] {
  const z = S.gf.zoek.trim().toLowerCase();
  const f = G_FILTER.find((x) => x.id === S.gf.filter) ?? G_FILTER[0];
  const w = G_WAARDE[S.gs.kolom] ?? G_WAARDE.kayit;
  return (S.gebruikers ?? []).filter((g) => f.test(g) && (!z || (g.email ?? '').toLowerCase().includes(z)))
    .sort((a, b) => vergelijk(w(a), w(b), S.gs.af));
}

function gebruikersTabel(): string {
  if (S.gebruikersFout) return leeg(`Kullanıcı listesi alınamadı: ${esc(S.gebruikersFout)}. SQL dosyaları çalıştırıldı mı? (Ayarlar)`);
  if (S.gebruikers === null) return leeg('Yükleniyor.');
  const rijen = gefilterdeGebruikers();
  if (rijen.length === 0) return leeg('Bu görünümde kullanıcı yok.');
  const toon = rijen.slice(0, S.gf.max);
  const vol = !S.gebruikersBeperkt;
  const kop = (k: string, naam: string, rechts = false) => sorteerKop('gebruiker', S.gs, k, naam, rechts);
  const n = 'px-3 py-2 text-right tabular-nums';
  return `<div class="overflow-x-auto"><table class="w-full ${vol ? 'min-w-[1160px]' : 'min-w-[820px]'} text-sm">
    <thead><tr class="border-b border-slate-200 text-xs text-slate-500">
      ${kop('eposta', 'E-posta')}${kop('abonelik', 'Abonelik')}${kop('kayit', 'Kayıt')}${kop('giris', 'Son giriş')}${vol ? kop('aktivite', 'Son aktivite') + kop('r30', '30 gün', true) : ''}
      ${kop('ritten', 'Yolculuk', true)}${vol ? kop('km', 'Km', true) : ''}${kop('arac', 'Araç', true)}${kop('sonyol', 'Son yolculuk')}${kop('destek', 'Destek', true)}
    </tr></thead>
    <tbody class="divide-y divide-slate-100">${toon.map((g) => {
      const s = lopendAbo(g);
      const labels = [
        sinds(g.aangemaakt_op, 7) ? badge('Yeni', 'bg-sky-50 text-sky-800', 'Son 7 günde kayıt oldu') : '',
        vol && A.gebruikVan(g) !== 'bos' ? gebruikBadge(g) : '',
        g.bevestigd ? '' : badge('E-posta onaysız', 'bg-red-50 text-red-800'),
      ].filter(Boolean).join(' ');
      return `<tr data-actie="gebruiker" data-id="${esc(g.id)}" class="cursor-pointer align-top hover:bg-mist">
        <td class="px-3 py-2"><span class="block max-w-[260px] truncate font-semibold">${esc(g.email ?? '(e-posta yok)')}</span>${labels ? `<span class="mt-0.5 flex flex-wrap gap-1">${labels}</span>` : ''}</td>
        <td class="px-3 py-2">${s ? statusBadge(s) : '<span class="text-slate-400">yok</span>'}</td>
        <td class="px-3 py-2 tabular-nums">${wanneer(g.aangemaakt_op)}</td>
        <td class="px-3 py-2 tabular-nums">${wanneer(g.laatst_ingelogd, 'hiç')}</td>
        ${vol ? `<td class="px-3 py-2 tabular-nums">${wanneer(g.laatst_actief)}</td><td class="${n}">${g.ritten_30d || '<span class="text-slate-400">0</span>'}</td>` : ''}
        <td class="${n}">${getal(g.ritten)}</td>${vol ? `<td class="${n}">${getal(g.km)}</td>` : ''}
        <td class="${n}">${g.voertuigen}</td>
        <td class="px-3 py-2 tabular-nums">${wanneer(g.laatste_rit)}</td>
        <td class="${n}">${g.tickets || '<span class="text-slate-400">-</span>'}</td></tr>`;
    }).join('')}</tbody></table></div>
    ${rijen.length > toon.length ? `<p class="border-t border-slate-100 px-4 py-3"><button data-actie="gebruiker-meer" class="${knop}">Daha fazla göster (${rijen.length - toon.length} kaldı)</button></p>` : ''}
    ${voet(`${getal(rijen.length)} / ${getal(S.gebruikers.length)} hesap. "Son giriş" yalnızca e-posta ve şifreyle yeniden giriş yapıldığında değişir; uygulamayı her gün açan biri burada eski görünebilir. "Son aktivite" buluta en son ne zaman veri geldiğini gösterir, gerçek kullanımı o anlatır. Hesapsız kullananlar bu listede yok.`)}`;
}

function toonGebruikers(): string {
  const alle = S.gebruikers ?? [];
  const tel = (dagen: number, veld_: 'aangemaakt_op' | 'laatst_ingelogd' | 'laatst_actief') => alle.filter((g) => sinds(g[veld_], dagen)).length;
  const snel: [string, string][] = [['kayit', 'Son kayıtlar'], ['giris', 'Son girişler'], ...(S.gebruikersBeperkt ? [] : [['aktivite', 'Son aktif olanlar'], ['r30', 'En çok kullananlar']] as [string, string][])];
  return `${S.gebruikersBeperkt ? `<div class="mb-4">${melding('let-op', `Son aktivite, kilometre ve kullanım rozetleri için <code>migration_2026-12-23_analyse.sql</code> dosyasını çalıştır. Adımlar ${naarView('systeem', 'Ayarlar')} sayfasında.`)}</div>` : ''}
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
      ${tegel('Toplam hesap', getal(alle.length), `${getal(alle.filter(heeftPremium).length)} tanesi Premium`)}
      ${tegel('Yeni kayıt', `${tel(7, 'aangemaakt_op')}`, `Son 7 gün. Son 24 saat: ${tel(1, 'aangemaakt_op')}, son 30 gün: ${tel(30, 'aangemaakt_op')}`)}
      ${tegel('Giriş yapan', `${tel(7, 'laatst_ingelogd')}`, `Son 7 gün. Son 24 saat: ${tel(1, 'laatst_ingelogd')}, son 30 gün: ${tel(30, 'laatst_ingelogd')}`)}
      ${S.gebruikersBeperkt ? '' : tegel('Aktif olan', `${tel(7, 'laatst_actief')}`, `Son 7 gün. Son 24 saat: ${tel(1, 'laatst_actief')}, son 30 gün: ${tel(30, 'laatst_actief')}`)}
    </div>
    <div class="mt-5 flex flex-wrap items-center gap-2">
      ${snel.map(([k, naam]) => chip(`data-actie="gebruiker-snel" data-kolom="${k}"`, S.gs.kolom === k && S.gs.af, naam)).join('')}
      <input data-invoer="gebruiker-zoek" value="${esc(S.gf.zoek)}" type="search" aria-label="Kullanıcı ara" placeholder="E-posta ile ara" class="${veld} w-full sm:ml-auto sm:w-72" />
      <button data-actie="gebruiker-csv" class="${knop}">CSV indir</button>
    </div>
    <div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtre">${G_FILTER.filter((f) => !f.gebruik || !S.gebruikersBeperkt).map((f) => chip(`data-actie="gebruiker-filter" data-filter="${f.id}"`, S.gf.filter === f.id, f.naam, alle.filter(f.test).length)).join('')}</div>
    <div id="gebruikers-tabel" class="mt-4 rounded-xl border border-slate-200 bg-white">${gebruikersTabel()}</div>`;
}

function toonGebruikerLade(id: string) {
  const g = S.perGebruiker.get(id);
  if (!g) return;
  const nu = new Date();
  const abos = S.abos.filter((a) => a.user_id === g.id);
  const tickets = S.tickets.filter((t) => t.user_id === g.id || (g.email && t.email.toLowerCase() === g.email.toLowerCase()));
  $('lade-inhoud').innerHTML = `
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="break-words text-lg font-extrabold">${esc(g.email ?? '(e-posta yok)')}</h2>
        <p class="mt-1 flex flex-wrap gap-1.5">${S.gebruikersBeperkt ? '' : gebruikBadge(g)} ${g.bevestigd ? '' : badge('E-posta onaysız', 'bg-red-50 text-red-800')}</p>
      </div>
      <button data-actie="lade-dicht" class="${knop}">Kapat</button>
    </div>
    ${g.email ? `<p class="mt-4 flex flex-wrap gap-2"><a href="mailto:${esc(g.email)}" class="${knop}">E-posta yaz</a><button data-actie="tekst-kopieer" data-tekst="${esc(g.email)}" class="${knop}">Adresi kopyala</button></p>` : ''}
    <dl class="mt-5 divide-y divide-slate-100 text-sm">
      ${gebruikRijen(g)}
      ${g.aanmelding ? ladeRij('Kayıt yöntemi', esc(g.aanmelding === 'email' ? 'E-posta ve şifre' : g.aanmelding)) : ''}
      ${ladeRij('Hesap numarası', `<span class="break-all font-mono text-xs">${esc(g.id)}</span>`)}
    </dl>
    <h3 class="mt-7 font-bold">Abonelik</h3>
    ${abos.length === 0 ? '<p class="mt-2 text-sm text-slate-500">Bu hesapta satın alma yok.</p>' : `<ul class="mt-2 divide-y divide-slate-100 text-sm">${abos.map((a) => `
      <li><button data-actie="abo" data-id="${esc(a.id)}" class="flex w-full items-center gap-3 py-2 text-left hover:text-merk">${statusBadge(R.statusVan(a, nu))}
        <span class="min-w-0 flex-1">${esc(periodeNaam(a.periode))}${a.sandbox ? ', test' : ''}</span><span class="text-xs tabular-nums text-slate-500">${dag(a.gestart_op)}</span></button></li>`).join('')}</ul>`}
    ${ladeTickets(tickets)}`;
  $('lade').classList.remove('hidden');
}

function csvGebruikers() {
  downloadCsv('kullanicilar', ['E-posta', 'Abonelik', 'Kayıt', 'Son giriş', 'Son aktivite', 'Yolculuk 7 gün', 'Yolculuk 30 gün', 'Yolculuk toplam', 'Otomatik', 'Km', 'Araç', 'Son yolculuk', 'Destek mesajı', 'E-posta onaylı', 'Kullanım'],
    gefilterdeGebruikers().map((g) => {
      const s = lopendAbo(g);
      return [g.email ?? '', s ? R.STATUS_NAAM[s] : 'yok', csvDatum(g.aangemaakt_op), csvDatum(g.laatst_ingelogd), csvDatum(g.laatst_actief), g.ritten_7d, g.ritten_30d,
        g.ritten, g.ritten_auto, Math.round(g.km), g.voertuigen, csvDatum(g.laatste_rit), g.tickets, g.bevestigd ? 'evet' : 'hayır', S.gebruikersBeperkt ? '' : A.GEBRUIK_NAAM[A.gebruikVan(g)]];
    }));
}

async function laadGebruikers() {
  const [r, gebruik] = await Promise.all([S.bron.gebruikers(), S.bron.analyse()]);
  S.gebruikers = r.rijen;
  S.gebruikersBeperkt = r.beperkt;
  S.gebruikersFout = r.rijen.length === 0 && (r.ontbreekt || r.fout) ? (r.fout ?? 'bilinmiyor') : null;
  S.gebruik = gebruik;
  herbereken();
  if (S.view === 'gebruikers') teken();
  else veiligTeken();
}

// ---------------------------------------------------------------------------
// Analyse
// ---------------------------------------------------------------------------

function analizStand(): AnalizStand {
  return {
    an: S.an!, gebruik: S.gebruik, gebruikersGeladen: S.gebruikers !== null,
    beperkt: S.gebruikers !== null && (S.gebruikersBeperkt || S.gebruik === null),
    scenario: S.scenario, eigen: S.eigen,
    ai: { klaar: fnWerkt() && !!S.fn?.env?.ai, bezig: S.ai.bezig, fout: S.ai.fout, bewaard: S.status.get('advies')?.waarde ?? null },
  };
}

const analizHtml = () => (S.ontbreekt.abonnementen || !S.an ? meldingen()
  : meldingen() + toonAnaliz(analizStand(), A.waarnemingen(S.an, S.gebruik, DOEL, new Date())));

async function haalAdvies() {
  if (S.ai.bezig || !S.an) return;
  S.ai = { bezig: true, fout: null };
  const toon = () => {
    const el = document.getElementById('ai-blok');
    if (el) el.innerHTML = aiBlok(analizStand());
  };
  toon();
  const cijfers = A.adviesInvoer(S.an, S.gebruik, S.cijfers, S.tickets, DOEL, new Date());
  const r = await S.bron.functie('advies', { cijfers });
  if (r.fout || !r.advies) {
    S.ai = { bezig: false, fout: foutUitleg(String(r.fout ?? 'ai-vorm')) };
  } else {
    S.ai = { bezig: false, fout: null };
    S.status.set('advies', { sleutel: 'advies', waarde: { advies: r.advies, model: r.model, op: r.op }, bijgewerkt_op: String(r.op) });
  }
  toon();
}

// ---------------------------------------------------------------------------
// Instellingen
// ---------------------------------------------------------------------------

function syncTekst(): string {
  const s = S.sync;
  if (!s) return '';
  if (s.fout) return `Durdu: ${esc(foutUitleg(s.fout))}. ${s.verwerkt} müşteri kontrol edildi.`;
  return `${s.klaar ? 'Bitti.' : 'Sürüyor.'} ${s.verwerkt} müşteri kontrol edildi, ${s.gevonden} tanesinde satın alma var${s.fouten ? `, ${s.fouten} tanesi başarısız` : ''}.`;
}

function foutUitleg(f: string): string {
  return ({
    'niet-uitgerold': 'fonksiyon sunucuda yok, yeniden başlatılmadı veya zamanında cevap vermedi',
    'niet-ingelogd': 'oturumun süresi doldu, yeniden giriş yap',
    'geen-beheerder': 'bu hesap admins tablosunda yok',
    'sleutel-ontbreekt': 'sunucuda bir RevenueCat anahtarı eksik',
    'revenuecat': 'RevenueCat isteği reddetti; anahtarı ve yetkilerini kontrol et',
    'revenuecat-onbereikbaar': "RevenueCat'e ulaşılamadı",
    'sleutel-ongeldig': 'bu bir anahtara benzemiyor: tamamını, boşluksuz yapıştır',
    'project-ongeldig': 'proje kimliği doğru değil: yalnızca harf ve rakam, boşluksuz',
    'sleutel-geweigerd': 'RevenueCat bu anahtarı tanımıyor. API v2 anahtarı mı ve tamamı kopyalandı mı?',
    'sleutel-rechten': 'RevenueCat anahtarı kabul ediyor ama müşterileri okuma yetkisi yok. Anahtarda "Customer information" için okuma yetkisi ver',
    'project-onbekend': 'RevenueCat bu anahtarla bu proje kimliğini bulamadı',
    'tabel-ontbreekt': "veritabanında bir tablo eksik. SQL dosyasını Supabase Studio'da yeniden çalıştır",
    'opslag-mislukt': 'veritabanına kaydedilemedi',
    'staat-op-server': 'bu ayar zaten sunucuda tanımlı ve o geçerli',
    'onbekende-actie': 'sunucuda fonksiyonun eski sürümü var. Yeni dosyayı yükle ve yeniden başlat',
    'ai-sleutel-ontbreekt': 'Claude API anahtarı henüz girilmedi (Ayarlar)',
    'ai-sleutel-ongeldig': 'bu bir Claude anahtarına benzemiyor. Anahtar sk-ant- ile başlar; tamamını, boşluksuz yapıştır',
    'ai-sleutel-geweigerd': 'Anthropic bu anahtarı kabul etmedi. Silinmiş veya eksik kopyalanmış olabilir',
    'ai-rechten': 'bu anahtarın yetkisi yetmiyor',
    'ai-model': 'bu anahtarla kullanılan modele erişilemiyor',
    'ai-druk': 'çok fazla istek gönderildi. Birkaç dakika sonra yeniden dene',
    'ai-verzoek': 'Anthropic isteği reddetti. En sık neden hesapta kredi olmaması: Claude Console içinde Billing bölümüne bak',
    'ai-traag': 'cevap zamanında gelmedi. Yeniden dene',
    'ai-onbereikbaar': "sunucu Anthropic'e ulaşamadı",
    'ai-storing': "Anthropic'te geçici bir sorun var. Biraz sonra yeniden dene",
    'ai-pakket': 'sunucu Claude paketini yükleyemedi. Sunucunun internet erişimini kontrol et',
    'ai-geweigerd': 'model bu isteği cevaplamadı. Yeniden dene',
    'ai-afgekapt': 'cevap yarıda kesildi. Yeniden dene',
    'ai-vorm': 'cevap okunamadı. Yeniden dene',
    'fcm-ontbreekt': 'Firebase anahtarı girilmedi (Ayarlar)',
    'fcm-sleutel-ongeldig': 'bu bir Firebase hizmet hesabı dosyasına benzemiyor. JSON dosyasının tamamını yapıştır',
    'fcm-geweigerd': 'Google bu anahtarı kabul etmedi. Silinmiş olabilir ya da Firebase Cloud Messaging kapalı',
    'fcm-onbereikbaar': "sunucu Google'a ulaşamadı",
    'fcm-storing': "Firebase'de geçici bir sorun var. Biraz sonra yeniden dene",
    'geen-toestel': 'mesaj gönderilirken telefonun bildirim adresi alınamamış',
    'toestel-weg': 'uygulama o telefondan silinmiş veya yeniden kurulmuş',
    'geen-bericht': 'kayıt bulunamadı',
    'geen-tekst': 'hiçbir dilde metin yok',
    'alleen-in-app': 'bu bildirim yalnızca uygulama içinde gösterilir',
    'tekst-ongeldig': 'başlık boş ya da metin fazla uzun',
    'geen-cijfers': 'gönderilecek rakam yok',
    'cijfers-te-groot': 'gönderilen rakamlar fazla büyük',
    'persoonsgegevens': 'metnin içinde bir e-posta adresi (@) var, güvenlik için gönderilmedi',
  } as Record<string, string>)[f] ?? f;
}

/// De twee dingen die je zelf moet doen om RevenueCat te koppelen: de sleutel
/// hier invullen, en het adres met het geheim in RevenueCat plakken. De sleutel
/// gaat rechtstreeks naar de server en komt niet meer terug in het paneel.
function koppelBlok(env: Record<string, boolean>, bron: Record<string, string | null>): string {
  const opServer = bron.v2 === 'server' && bron.project === 'server';
  const klaar = !!env.v2 && !!env.project;
  const stap1 = opServer
    ? '<p class="text-slate-600">Anahtar ve proje kimliği sunucuda ortam değişkeni olarak tanımlı. Yalnızca orada değiştirilebilir.</p>'
    : `<ol class="list-decimal space-y-1 pl-5 text-slate-600">
        <li>RevenueCat'i aç, projeyi seç ve <strong>API keys</strong> bölümüne git.</li>
        <li>Yeni bir <strong>secret API key</strong> oluştur, sürüm <strong>V2</strong>. Yalnızca <em>Customer information</em> ve <em>Charts metrics</em> için okuma (read only) yetkisi ver; diğerleri kapalı kalsın.</li>
        <li>Anahtarı kopyalayıp aşağıya yapıştır. Proje kimliği RevenueCat'in adres çubuğunda, <code>projects/</code> yazısından hemen sonra.</li>
      </ol>
      <div class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
        <label class="block"><span class="block font-semibold">Anahtar (API v2)</span>
          <input id="rc-sleutel" type="password" autocomplete="off" spellcheck="false" placeholder="${klaar ? 'Yenisini gireceksen yapıştır' : 'sk_...'}" class="${veld} mt-1 w-full font-mono" /></label>
        <label class="block"><span class="block font-semibold">Proje kimliği</span>
          <input id="rc-project" type="text" autocomplete="off" spellcheck="false" class="${veld} mt-1 w-full font-mono" /></label>
        <button data-actie="rc-opslaan" class="${knopVol}">Test et ve kaydet</button>
      </div>
      <p id="rc-melding" class="mt-2 min-h-[1.25rem] font-semibold ${S.sleutelMelding && !S.sleutelMelding.goed ? 'text-red-700' : 'text-emerald-700'}" role="status">${S.sleutelMelding ? esc(S.sleutelMelding.tekst) : klaar ? 'Çalışan bir anahtar kayıtlı. Yalnızca değiştirmek istersen doldur.' : ''}</p>`;

  const h = S.hook;
  let stap2: string;
  if (bron.webhook === 'server') {
    stap2 = "<p class=\"text-slate-600\">Gizli metin sunucuda ortam değişkeni olarak tanımlı (REVENUECAT_WEBHOOK_SECRET). RevenueCat'e aynı metni gir.</p>";
  } else if (h && h.geheim) {
    const kopie = (id: string, label: string, waarde: string) => `<label class="block"><span class="block font-semibold">${label}</span>
      <span class="mt-1 flex gap-2"><input id="${id}" readonly value="${esc(waarde)}" class="${veld} min-w-0 flex-1 font-mono" />
      <button data-actie="kopieer" data-doel="${id}" class="${knop}">Kopyala</button></span></label>`;
    stap2 = `<ol class="list-decimal space-y-1 pl-5 text-slate-600">
        <li>RevenueCat'te <strong>Integrations</strong>, sonra <strong>Webhooks</strong> bölümüne git ve yeni bir tane ekle.</li>
        <li>Adresi <strong>Webhook URL</strong>, gizli metni <strong>Authorization header value</strong> alanına yapıştır.</li>
        <li>Diğer seçimlere dokunma (tüm mesajlar, production ve sandbox), kaydet ve test mesajı gönder.</li>
      </ol>
      <div class="mt-3 space-y-3">${kopie('hook-url', 'Webhook URL', String(h.url ?? ''))}${kopie('hook-geheim', 'Authorization header value', String(h.geheim))}</div>
      <p id="hook-melding" class="mt-2 min-h-[1.25rem] text-slate-600" role="status">Sonra burada Yenile'ye bas: "RevenueCat mesajları" satırında test mesajı görünmeli.</p>`;
  } else {
    stap2 = `<p class="text-slate-600">RevenueCat her satın almayı, yenilemeyi ve iptali panele bildirir. Bunun için bir adrese ve gizli bir metne ihtiyacı var.</p>
      <button data-actie="hook-toon" class="${knopVol} mt-3">${env.webhook ? 'Adresi ve gizli metni göster' : 'Gizli metin oluştur ve bilgileri göster'}</button>
      <p id="hook-melding" class="mt-2 min-h-[1.25rem] font-semibold text-red-700" role="status"></p>`;
  }
  const stap3 = '<p class="text-slate-600">1. adım tamamsa aşağıdaki <strong>Tüm abonelikleri senkronize et</strong> düğmesiyle mevcut abonelikleri al.</p>';
  const deel = (nr: number, titel: string, inhoud: string) => `<div class="px-4 py-4"><h3 class="font-bold">${nr}. ${titel}</h3><div class="mt-2">${inhoud}</div></div>`;
  return blok('RevenueCat bağlantısı', `<div class="divide-y divide-slate-100 text-sm">${deel(1, 'RevenueCat anahtarı', stap1)}${deel(2, 'RevenueCat webhook', stap2)}${deel(3, 'İlk senkronizasyon', stap3)}</div>`);
}

/// De sleutel van Claude. Net als die van RevenueCat: getest, bewaard op de
/// server en nooit teruggestuurd.
function aiSleutelBlok(env: Record<string, boolean>, bron: Record<string, string | null>): string {
  const oud = !('ai' in env);
  const inhoud = oud
    ? '<p class="text-slate-600">Sunucudaki fonksiyon eski sürüm. Önce yeni <code>index.ts</code> dosyasını yükleyip yeniden başlat, sonra anahtarı buraya girebilirsin.</p>'
    : bron.ai === 'server'
      ? '<p class="text-slate-600">Anahtar sunucuda ortam değişkeni olarak tanımlı (ANTHROPIC_API_KEY). Yalnızca orada değiştirilebilir.</p>'
      : `<ol class="list-decimal space-y-1 pl-5 text-slate-600">
          <li><a class="text-merk underline" href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">Claude Console</a> içinde giriş yap ve <strong>API keys</strong> bölümünden yeni bir anahtar oluştur.</li>
          <li><strong>Billing</strong> bölümünde biraz kredi yükle. Bir öneri birkaç sent tutar; kredi yoksa çalışmaz.</li>
          <li>Anahtarı kopyalayıp aşağıya yapıştır. Anahtarı başka hiçbir yere, sohbete de yazma.</li>
        </ol>
        <div class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label class="block"><span class="block font-semibold">Claude API anahtarı</span>
            <input id="ai-sleutel" type="password" autocomplete="off" spellcheck="false" placeholder="${env.ai ? 'Yenisini gireceksen yapıştır' : 'sk-ant-...'}" class="${veld} mt-1 w-full font-mono" /></label>
          <button data-actie="ai-opslaan" class="${knopVol}">Test et ve kaydet</button>
        </div>
        <p id="ai-melding" class="mt-2 min-h-[1.25rem] font-semibold ${S.aiMelding && !S.aiMelding.goed ? 'text-red-700' : 'text-emerald-700'}" role="status">${S.aiMelding ? esc(S.aiMelding.tekst) : env.ai ? 'Çalışan bir anahtar kayıtlı. Yalnızca değiştirmek istersen doldur.' : ''}</p>`;
  return blok('Yapay zekâ (Claude)', `<div class="px-4 py-4 text-sm">${inhoud}</div>${voet(`Analiz sayfasındaki öneriler için kullanılır${S.fn?.ai_model ? `, model ${esc(S.fn.ai_model)}` : ''}. Model cevap vermezse Anthropic isteği otomatik olarak başka bir Claude modeline yönlendirir. Bu model için Anthropic gönderilen rakamları 30 gün saklar; kişisel veri gönderilmez.`)}`);
}

/// Het serviceaccount van Firebase, voor meldingen op de telefoon.
function fcmBlok(env: Record<string, boolean>, bron: Record<string, string | null>): string {
  const inhoud = !('fcm' in env)
    ? '<p class="text-slate-600">Sunucudaki fonksiyon eski sürüm. Önce yeni <code>index.ts</code> dosyasını yükleyip yeniden başlat.</p>'
    : bron.fcm === 'server'
      ? `<p class="text-slate-600">Anahtar sunucuda ortam değişkeni olarak tanımlı (FIREBASE_SERVICE_ACCOUNT)${env.fcm ? '' : ', ama okunamıyor: JSON dosyasının tamamı olmalı'}.</p>`
      : `<ol class="list-decimal space-y-1 pl-5 text-slate-600">
          <li>Firebase Console'da projeyi aç: <strong>Project settings</strong>, sonra <strong>Service accounts</strong>.</li>
          <li><strong>Generate new private key</strong> düğmesine bas. Bir JSON dosyası iner.</li>
          <li>Dosyayı Not Defteri ile aç, tamamını kopyalayıp aşağıya yapıştır. Sonra dosyayı bilgisayarından sil; sohbete de yazma.</li>
        </ol>
        <label class="mt-3 block"><span class="block font-semibold">Hizmet hesabı (JSON)</span>
          <textarea id="fcm-sleutel" rows="3" autocomplete="off" spellcheck="false" placeholder="${env.fcm ? 'Yenisini gireceksen yapıştır' : '{ &quot;type&quot;: &quot;service_account&quot;, ...'}" class="${veld} mt-1 w-full font-mono"></textarea></label>
        <button data-actie="fcm-opslaan" class="${knopVol} mt-2">Test et ve kaydet</button>
        <p id="fcm-melding" class="mt-2 min-h-[1.25rem] font-semibold ${S.fcmMelding && !S.fcmMelding.goed ? 'text-red-700' : 'text-emerald-700'}" role="status">${S.fcmMelding ? esc(S.fcmMelding.tekst) : env.fcm ? 'Çalışan bir anahtar kayıtlı. Yalnızca değiştirmek istersen doldur.' : ''}</p>`;
  return blok('Telefon bildirimleri (Firebase)', `<div class="px-4 py-4 text-sm">${inhoud}</div>`);
}

async function bewaarFcm() {
  const el = $<HTMLTextAreaElement>('fcm-sleutel');
  const meld = (tekst: string, goed: boolean) => {
    S.fcmMelding = { tekst, goed };
    const m = document.getElementById('fcm-melding');
    if (!m) return;
    m.textContent = tekst;
    m.className = `mt-2 min-h-[1.25rem] font-semibold ${goed ? 'text-emerald-700' : 'text-red-700'}`;
  };
  if (!el.value.trim()) {
    meld('Önce anahtarı yapıştır.', false);
    return;
  }
  meld('Google ile test ediliyor.', true);
  const r = await S.bron.functie('fcm-instellen', { sleutel: el.value.trim() });
  if (r.fout || !r.ok) {
    meld(`Kaydedilmedi: ${foutUitleg(String(r.fout ?? 'bilinmiyor'))}.`, false);
    return;
  }
  // De sleutel hoort na het opslaan nergens meer in de pagina te staan.
  el.value = '';
  S.fn = await S.bron.functie('status');
  meld('Kaydedildi ve çalışıyor.', true);
  teken();
}

async function bewaarAiSleutel() {
  const meld = (tekst: string, goed = false) => {
    S.aiMelding = { tekst, goed };
    const el = document.getElementById('ai-melding');
    if (el) {
      el.textContent = tekst;
      el.className = `mt-2 min-h-[1.25rem] font-semibold ${goed ? 'text-emerald-700' : 'text-red-700'}`;
    }
  };
  const el = $<HTMLInputElement>('ai-sleutel');
  const sleutel = el.value.trim();
  if (!sleutel) {
    meld('Önce anahtarı yapıştır.');
    return;
  }
  meld('Anthropic ile test ediliyor.', true);
  const r = await S.bron.functie('ai-instellen', { sleutel });
  if (r.fout || !r.ok) {
    meld(`Kaydedilmedi: ${foutUitleg(String(r.fout ?? 'bilinmiyor'))}.`);
    return;
  }
  // De sleutel hoort na het opslaan nergens meer in de pagina te staan.
  el.value = '';
  S.fn = await S.bron.functie('status');
  meld('Kaydedildi ve çalışıyor. Analiz sayfasında "Öneri al" düğmesine basabilirsin.', true);
  teken();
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
    meld('Anahtarı ve proje kimliğini birlikte doldur.');
    return;
  }
  meld('RevenueCat ile test ediliyor.', true);
  const r = await S.bron.functie('instellen', { v2, project });
  if (r.fout || !r.ok) {
    const uitleg = foutUitleg(String(r.fout ?? 'bilinmiyor'));
    meld(r.wacht_ms ? 'RevenueCat biraz beklememizi istiyor. Bir dakika sonra yeniden dene.' : `Kaydedilmedi: ${uitleg}${/[.?!]$/.test(uitleg) ? '' : '.'}`);
    return;
  }
  // De sleutel hoort na het opslaan nergens meer in de pagina te staan.
  sleutelEl.value = '';
  S.fn = await S.bron.functie('status');
  teken();
  meld(r.omzet_mag === false
    ? 'Kaydedildi. Dikkat: bu anahtar gelir rakamlarını okuyamıyor. RevenueCat\'te anahtara "Charts metrics" için de okuma yetkisi ver, yoksa Gelirler sayfası boş kalır.'
    : 'Kaydedildi ve test edildi. 2. adıma geç.', r.omzet_mag !== false);
  void achtergrond();
}

async function toonHook() {
  const r = await S.bron.functie('webhookgeheim');
  if (r.fout) {
    const el = document.getElementById('hook-melding');
    if (el) el.textContent = `Olmadı: ${foutUitleg(String(r.fout))}.`;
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
      <span class="mt-0.5 w-20 flex-none">${goed === null ? badge('Belirsiz', 'bg-slate-100 text-slate-600') : goed ? badge('Tamam', 'bg-emerald-50 text-emerald-800') : badge('Eksik', 'bg-amber-50 text-amber-900')}</span>
      <span class="min-w-0 flex-1"><span class="block break-words font-semibold">${titel}</span><span class="block break-words text-sm text-slate-600">${uitleg}</span></span>
    </li>`;
  const fn = fnWerkt();
  const analyseKlaar = S.gebruikers === null ? null : !S.gebruikersBeperkt && !S.gebruikersFout && S.gebruik !== null;
  const regels = [
    regel(!S.ontbreekt.abonnementen, 'Veritabanı: abonelikler', S.ontbreekt.abonnementen
      ? "Abonelik tabloları henüz yok. Supabase Studio'da (SQL Editor) <code>backend/migration_2026-12-23_beheer.sql</code> dosyasını çalıştır."
      : 'Abonelik, gelir ve not tabloları var.'),
    regel(analyseKlaar, 'Veritabanı: analiz ve kullanıcı tablosu', analyseKlaar === null ? 'Kontrol ediliyor.' : analyseKlaar
      ? 'Kullanım rakamları geliyor.'
      : "Supabase Studio'da (SQL Editor) <code>backend/migration_2026-12-23_analyse.sql</code> dosyasını çalıştır. Son aktivite, kilometre, rozetler ve yolculuk grafiği bunun için gerekli."),
    regel(fn, 'Sunucu fonksiyonu "beheer"', fn ? 'Ulaşılabiliyor ve yönetici olarak tanındın.' : `Ulaşılamıyor: ${esc(foutUitleg(String(S.fn?.fout ?? 'niet-uitgerold')))}. <code>backend/edge/beheer/index.ts</code> dosyasını sunucuda <code>volumes/functions/beheer/</code> klasörüne koy ve functions konteynerini yeniden başlat.`),
    regel(fn ? !!env.v1 : null, 'REVENUECAT_SECRET_KEY anahtarı', 'Müşteri başına satın almaları almak için gerekli. Aylık raporun zaten kullandığı anahtar.'),
    regel(fn ? !!env.v2 && !!env.project : null, 'RevenueCat okuma anahtarı ve proje kimliği', fn && env.v2 && env.project
      ? (v2 === 200 ? `Girildi${bron.v2 === 'server' ? ' (sunucuda)' : ''} ve RevenueCat kabul ediyor.` : `Girildi ama RevenueCat ${esc(v2 ?? 'bağlantı yok')} cevabı veriyor. ${v2 === 401 ? 'Anahtar doğru değil.' : v2 === 403 ? 'Anahtarın müşterileri okuma yetkisi yok.' : v2 === 404 ? 'Proje kimliği doğru değil.' : ''} Aşağıda yeniden gir.`)
      : 'Gelir rakamları ve hesapsız müşterileri bulmak için gerekli. Aşağıda 1. adımda gir.'),
    regel(fn ? !!env.webhook : null, 'Webhook gizli metni', fn && env.webhook
      ? 'Oluşturuldu. RevenueCat aynı metni göndermeli; aşağıda 2. adıma bak.'
      : 'Aşağıda 2. adımdaki düğmeye basınca oluşur.'),
    regel(hook ? true : (S.ontbreekt.abonnementen ? null : false), 'RevenueCat mesajları', hook
      ? `Son mesaj: ${esc(String(hook.waarde.type ?? ''))}, ${dagTijd(hook.bijgewerkt_op)}.`
      : "Henüz bir şey gelmedi. 2. adımdaki bilgileri RevenueCat'e gir ve test mesajı gönder."),
    regel(sync ? true : (S.ontbreekt.abonnementen ? null : false), 'Senkronizasyon', sync
      ? `Son tam tur: ${dagTijd(sync.bijgewerkt_op)}, ${sync.waarde.bron === 'revenuecat' ? "RevenueCat'in müşteri listesiyle" : 'hesaplar üzerinden (yalnızca hesabı olan müşteriler)'}.`
      : 'Henüz yapılmadı. İlk seferde mevcut bütün abonelikleri alır; sonrasını webhook güncel tutar.'),
    regel(fn ? !!env.ai : null, 'Claude API anahtarı', fn && env.ai ? 'Girildi. Analiz sayfasında öneri alabilirsin.' : 'Yapay zekâ önerileri ve bildirim çevirisi için gerekli, isteğe bağlı. Aşağıdaki "Yapay zekâ" bölümüne gir.'),
    regel(!S.bldLijst.ontbreekt, 'Veritabanı: yazışma ve bildirimler', S.bldLijst.ontbreekt
      ? "Supabase Studio'da (SQL Editor) <code>backend/migration_2026-12-31_berichten.sql</code> dosyasını çalıştır."
      : 'Destek yazışmaları ve bildirim tabloları var.'),
    regel(fn ? !!env.fcm : null, 'Firebase anahtarı', fn && env.fcm ? 'Girildi. Cevaplar ve bildirimler telefona düşer.' : 'Telefona bildirim göndermek için gerekli. Olmadan bildirimler yalnızca uygulamadaki zilde görünür. Aşağıya gir.'),
  ];
  return `${S.bron.demo ? `<div class="mb-4">${melding('info', 'Bu, uydurma verilerle hazırlanmış demo görünümüdür.')}</div>` : ''}
    ${blok('Durum', `<ul class="divide-y divide-slate-100">${regels.join('')}</ul>`)}
    ${fn ? `<div class="mt-5">${fcmBlok(env, bron)}</div><div class="mt-5">${aiSleutelBlok(env, bron)}</div><div class="mt-5">${koppelBlok(env, bron)}</div>` : ''}
    <div class="mt-5">${blok('Elle güncelleme', `<div class="space-y-4 px-4 py-4 text-sm">
      <div>
        <button data-actie="sync" class="${knopVol}"${fn && env.v1 && !(S.sync && !S.sync.klaar && !S.sync.fout) ? '' : ' disabled'}>Tüm abonelikleri senkronize et</button>
        <p class="mt-2 text-slate-600">RevenueCat'teki bütün müşterileri kontrol eder ve satın almalarını panele yazar. Kurulumdan sonra bir kez, sonra yalnızca rakamlar yanlış görünürse yap. Birkaç bin müşteride birkaç dakika sürer; bu sekmeyi açık bırak.</p>
        <p id="sync-status" class="mt-1 font-semibold">${syncTekst()}</p>
      </div>
      <div class="border-t border-slate-100 pt-4">
        <button data-actie="omzet" class="${knop}"${fn && env.v2 && env.project && !S.omzetBezig ? '' : ' disabled'}>Gelir rakamlarını yeniden al</button>
        <p class="mt-2 text-slate-600">Son on iki ayı RevenueCat'ten yeniden alır. Normalde kendiliğinden olur: içinde bulunulan ay saatte bir, önceki ay günde bir.</p>
        <p id="omzet-status" class="mt-1 font-semibold">${S.omzetBezig ? 'Sürüyor.' : ''}</p>
      </div>
    </div>`)}</div>
    <div class="mt-5">${blok('Bilmen iyi olur', `<ul class="list-disc space-y-2 px-8 py-4 text-sm leading-relaxed text-slate-700">
      <li>Tutarlar RevenueCat'ten gelir; o da Google'daki satın almalardan hesaplar. Google'ın gerçekten yatırdığı tutar Play Console'da Ödemeler bölümündedir ve kur farkı ile geç iadeler yüzünden birkaç euro farklı olabilir.</li>
      <li>RevenueCat ve Claude anahtarları ile webhook gizli metni, yalnızca sunucu fonksiyonunun okuyabildiği bir veritabanı tablosunda durur. Panel anahtarları geri almaz.</li>
      <li>Kurulumun bütün adımları uygulama deposundaki <code>backend/EDGE_FUNCTIES.md</code> dosyasında.</li>
      <li>Yönetici olmayan biri bu sayfanın adresini bilse bile bir şey göremez: veritabanı yalnızca <code>admins</code> tablosundaki hesaplara veri verir.</li>
    </ul>`)}</div>`;
}

/// Vraagt voor accounts zonder bekend abonnement na of RevenueCat er toch een
/// kent, en laat de database het koppelen.
///
/// Nodig omdat klanten eerst kopen en daarna pas een account maken. RevenueCat
/// voegt die twee samen, maar de klantenlijst en het bericht over de aankoop
/// noemen dan alleen het anonieme nummer van voor het inloggen. Zo stond een
/// betalende klant hier als "zonder abonnement". Vragen we het met het
/// accountnummer, dan krijgen we dezelfde aankoop en weten we van wie hij is.
///
/// Wie het laatst actief was gaat voor. Geeft terug of er iets is gevonden.
async function koppelAccounts(max: number, voortgang?: () => void): Promise<boolean> {
  if (!fnWerkt() || !S.fn?.env?.v1 || S.ontbreekt.abonnementen || !S.gebruikers) return false;
  const rij = S.gebruikers
    .filter((g) => !S.aboBij.has(g.id) && !S.nagevraagd.has(g.id))
    .sort((a, b) => (b.laatst_actief ?? b.aangemaakt_op).localeCompare(a.laatst_actief ?? a.aangemaakt_op))
    .slice(0, max)
    .map((g) => g.id);
  let gevonden = 0;
  let wachten = 0;
  while (rij.length > 0) {
    const deel = rij.slice(0, 40);
    const r = await S.bron.functie('ververs', { klanten: deel });
    if (r.fout) {
      if (S.sync && voortgang) S.sync.fout = String(r.fout);
      break;
    }
    gevonden += Number(r.met_aankoop) || 0;
    if (r.wacht_ms) {
      // Te veel verzoeken: dezelfde groep straks nog een keer, niet eindeloos.
      if (++wachten > 20) break;
      await slaap(Math.min(Number(r.wacht_ms) || 5000, 60000) + 500);
      continue;
    }
    for (const id of deel) S.nagevraagd.add(id);
    rij.splice(0, deel.length);
    if (S.sync && voortgang) {
      S.sync.verwerkt += Number(r.verwerkt) || 0;
      S.sync.fouten += Number(r.fouten) || 0;
      voortgang();
    }
  }
  return gevonden > 0;
}

async function synchroniseer() {
  S.sync = { verwerkt: 0, gevonden: 0, fouten: 0, klaar: false, fout: null };
  const toon = () => {
    const el = document.getElementById('sync-status');
    if (el) el.textContent = syncTekst().replace(/<[^>]+>/g, '');
  };
  if (S.view === 'systeem') teken();
  let cursor: string | null = null;
  let af = false;
  let bron = '';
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
    bron = String(r.bron ?? '');
    toon();
    if (r.klaar || !r.volgende) {
      af = true;
      break;
    }
    cursor = String(r.volgende);
  }
  await laadAbonnementen();
  if (af) {
    // Zonder klantenlijst ging de ronde hierboven al langs alle accounts.
    if (bron !== 'accounts') {
      S.nagevraagd.clear();
      if (await koppelAccounts(Infinity, toon)) await laadAbonnementen();
    }
    S.sync.klaar = !S.sync.fout;
  }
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
  S.aiMelding = null;
  S.fcmMelding = null;
  const [, cijfers, tickets, notities, kerncijfers, fn, bldLijst] = await Promise.all([
    laadAbonnementen(), S.bron.maandcijfers(), S.bron.tickets(), S.bron.notities(), S.bron.kerncijfers(), S.bron.functie('status'), S.bron.meldingen(),
  ]);
  S.bldLijst = bldLijst;
  S.cijfers = cijfers.rijen;
  S.tickets = tickets.rijen;
  S.ontbreekt.notities = notities.ontbreekt || !!notities.fout;
  S.notities = new Map(notities.rijen.map((n) => [n.ticket_id, n.notitie]));
  S.kerncijfers = kerncijfers;
  S.fn = fn;
  S.geladen = new Date();
  S.gesprek = null;
  herbereken();
  $('ververs').removeAttribute('disabled');
  teken();
  void laadGebruikers().then(async () => {
    // Alleen als er lopende abonnementen zonder account zijn valt er iets te
    // koppelen. Een groep per keer dat het paneel laadt is dan genoeg.
    const nu = new Date();
    const los = S.abos.some((a) => !a.sandbox && !a.user_id && LOPEND.includes(R.statusVan(a, nu)));
    if (!los || !(await koppelAccounts(40))) return;
    await laadAbonnementen();
    if (S.view === 'gebruikers') teken();
    else veiligTeken();
  });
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
  else if (S.view === 'analiz') {
    if (!(document.activeElement instanceof HTMLInputElement)) teken();
  } else if (S.view === 'abonnementen') {
    const el = document.getElementById('abo-tabel');
    if (el) el.innerHTML = aboTabel();
  } else if (S.view === 'systeem' && !(S.sync && !S.sync.klaar && !S.sync.fout)) {
    const bezig = document.activeElement instanceof HTMLInputElement
      || !!(document.getElementById('fcm-sleutel') as HTMLTextAreaElement | null)?.value
      || !!(document.getElementById('ai-sleutel') as HTMLInputElement | null)?.value
      || !!(document.getElementById('rc-sleutel') as HTMLInputElement | null)?.value
      || !!(document.getElementById('rc-project') as HTMLInputElement | null)?.value;
    if (!bezig) teken();
  }
}

function teken() {
  const v = S.view;
  $('titel').textContent = TITEL[v];
  $('bijgewerkt').textContent = S.geladen ? `Güncellendi: ${S.geladen.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : '';
  document.querySelectorAll<HTMLElement>('#menu [data-view]').forEach((b) => b.setAttribute('data-actief', String(b.dataset.view === v)));
  tekenBadge();
  $('inhoud').innerHTML = !S.geladen ? leeg('Yükleniyor.')
    : v === 'overzicht' ? toonOverzicht()
    : v === 'analiz' ? analizHtml()
    : v === 'abonnementen' ? toonAbonnementen()
    : v === 'inkomsten' ? toonInkomsten()
    : v === 'support' ? toonSupport()
    : v === 'bildirimler' ? toonBildirimler(S.bld, S.bldLijst, (S.fn?.env ?? {}) as Record<string, boolean>)
    : v === 'gebruikers' ? toonGebruikers()
    : toonSysteem();
  if (v === 'support') void laadGesprek();
}

function tekenBadge() {
  const open = openTickets();
  const el = $('badge-support');
  el.textContent = String(open);
  el.classList.toggle('hidden', open === 0);
  const tabs = document.getElementById('ticket-tabs');
  if (tabs) tabs.innerHTML = ticketTabs();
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
  void laadGesprek();
}

/// Tekent alleen het gesprek opnieuw: in het antwoordveld kan al iets staan.
function tekenGesprek() {
  const t = S.tickets.find((x) => x.id === S.ticket);
  const el = document.getElementById('gesprek');
  if (!t || !el) return;
  el.innerHTML = gesprekHtml(t);
  el.scrollTop = el.scrollHeight;
}

async function laadGesprek(opnieuw = false) {
  const t = S.tickets.find((x) => x.id === S.ticket);
  if (!t || !kentGesprek(t)) return;
  if (S.gesprek?.id !== t.id || opnieuw) {
    const r = await S.bron.berichten(t.id);
    // Ondertussen kan er een ander ticket zijn aangeklikt.
    if (S.ticket !== t.id) return;
    S.gesprek = { id: t.id, rijen: r.rijen, fout: r.fout ?? null };
  }
  tekenGesprek();
}

/// Nieuwe berichten van klanten komen vanzelf binnen zolang het paneel open is.
async function kijkNieuweBerichten() {
  if (!S.geladen || document.hidden || $('paneel').classList.contains('hidden')) return;
  const r = await S.bron.tickets();
  if (r.fout) return;
  const was = S.tickets.find((t) => t.id === S.ticket)?.laatste_bericht_op;
  S.tickets = r.rijen;
  tekenBadge();
  if (S.view !== 'support') return;
  const lijst = document.getElementById('ticket-lijst');
  if (lijst) lijst.innerHTML = ticketLijst();
  if (S.tickets.find((t) => t.id === S.ticket)?.laatste_bericht_op !== was) await laadGesprek(true);
}
setInterval(() => void kijkNieuweBerichten(), 30000);

// ---------------------------------------------------------------------------
// Bediening
// ---------------------------------------------------------------------------

/// Stuurt ons antwoord het gesprek in en daarna de melding naar de telefoon. Het
/// antwoord staat er dan al: lukt de melding niet, dan zeggen we alleen dat.
async function stuurAntwoord(t: Ticket) {
  const veldEl = $<HTMLTextAreaElement>('antwoord');
  const tekst = veldEl.value.trim();
  const keuze = $<HTMLSelectElement>('ticket-status').value;
  const meld = (bericht: string, goed: boolean) => {
    const el = document.getElementById('ticket-melding');
    if (!el || S.ticket !== t.id) return;
    el.textContent = bericht;
    el.className = `mt-2 min-h-[1.25rem] text-sm ${goed ? 'text-emerald-700' : 'text-red-700'}`;
  };
  if (!tekst) {
    meld('Önce bir cevap yaz.', false);
    return;
  }
  const knopEl = document.querySelector<HTMLButtonElement>('[data-actie="ticket-verstuur"]');
  if (knopEl) knopEl.disabled = true;
  const status = keuze === t.status && keuze !== 'gesloten' ? 'beantwoord' : keuze;
  const r = await S.bron.antwoord(t.id, tekst, status);
  if (r.fout || !r.id) {
    if (knopEl) knopEl.disabled = false;
    meld(`Gönderilemedi: ${r.fout ?? 'bilinmiyor'}`, false);
    return;
  }
  const nu = new Date().toISOString();
  Object.assign(t, { antwoord: tekst, beantwoord_op: nu, status, laatste_van: 'team', laatste_bericht_op: nu });
  S.gesprek = null;
  if (S.ticket === t.id) tekenTickets();
  tekenBadge();
  meld('Cevap uygulamada. Telefona bildirim gönderiliyor.', true);
  const p = await S.bron.functie('push-ticket', { bericht: r.id });
  meld(p.fout
    ? `Cevap uygulamada, zilde görünür. Telefona bildirim gitmedi: ${foutUitleg(String(p.fout))}.`
    : 'Cevap uygulamada ve telefona bildirim gönderildi.', true);
  await laadGesprek(true);
}

// --- Bildirimler ---

const opBildirim = () => S.view === 'bildirimler';

/// Alleen wat meeverandert tijdens het typen, zodat de cursor blijft staan.
function tekenConcept() {
  const a = document.getElementById('bld-verstuur');
  const b = document.getElementById('bld-voorbeeld');
  if (a) a.innerHTML = verstuurDeel(S.bld);
  if (b) b.innerHTML = voorbeeld(S.bld);
}

async function vertaalConcept() {
  const c = S.bld;
  const meld = (tekst: string, goed: boolean) => {
    c.bezig = null;
    c.bericht = { tekst, goed };
    if (opBildirim()) teken();
  };
  if (!c.titel.trim()) {
    meld('Önce bir başlık yaz.', false);
    return;
  }
  c.bezig = 'vertaal';
  c.bericht = null;
  teken();
  const r = await S.bron.functie('vertaal', { van: 'tr', titel: c.titel, tekst: c.tekst });
  if (r.fout || !r.teksten) {
    meld(`Çevrilemedi: ${foutUitleg(String(r.fout ?? 'bilinmiyor'))}.`, false);
    return;
  }
  c.teksten = r.teksten;
  meld('Çevrildi. Dillere göz at, sonra gönder.', true);
}

async function verstuurConcept() {
  const c = S.bld;
  if (c.bezig || gevuld(c).length === 0) return;
  if (!c.bevestig) {
    c.bevestig = true;
    c.bericht = null;
    tekenConcept();
    return;
  }
  c.bevestig = false;
  c.bezig = 'verstuur';
  tekenConcept();
  const r = await S.bron.nieuweMelding({ soort: c.soort, doel: c.doel, actie: c.actie || null, teksten: teVersturen(c) });
  if (r.fout || !r.id) {
    c.bezig = null;
    c.bericht = { tekst: `Gönderilemedi: ${r.fout ?? 'bilinmiyor'}`, goed: false };
    if (opBildirim()) tekenConcept();
    return;
  }
  const uitslag = c.doel === 'alle' ? await stuurMeldingPush(r.id) : 'Bildirim uygulamadaki zilde.';
  S.bld = { ...leegConcept(), bericht: { tekst: uitslag, goed: true } };
  S.bldLijst = await S.bron.meldingen();
  if (opBildirim()) teken();
}

async function stuurMeldingPush(id: string): Promise<string> {
  const p = await S.bron.functie('push-melding', { id });
  if (p.fout) return `Bildirim uygulamadaki zilde. Telefona gitmedi: ${foutUitleg(String(p.fout))}.`;
  if (p.deels) return `Bildirim zilde ve ${p.talen.length} dilde telefona gönderildi. Bazı dillerde olmadı: ${foutUitleg(String(p.deels))}.`;
  return 'Bildirim zilde ve telefonlara gönderildi.';
}

async function bewaarTicket(metAntwoord: boolean) {
  const t = S.tickets.find((x) => x.id === S.ticket);
  if (!t) return;
  if (metAntwoord && kentGesprek(t)) {
    await stuurAntwoord(t);
    return;
  }
  const meldingEl = $('ticket-melding');
  const status = ($<HTMLSelectElement>('ticket-status')).value;
  const tekst = ($<HTMLTextAreaElement>('antwoord')).value.trim();
  const velden: { antwoord?: string | null; status?: string } = {};
  if (metAntwoord) {
    if (!tekst) {
      meldingEl.textContent = 'Önce bir cevap yaz.';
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
    meldingEl.textContent = `Kaydedilemedi: ${fout}`;
    meldingEl.className = 'mt-2 min-h-[1.25rem] text-sm text-red-700';
    return;
  }
  if (velden.antwoord !== undefined) {
    t.antwoord = velden.antwoord;
    t.beantwoord_op = new Date().toISOString();
  }
  if (velden.status) t.status = velden.status;
  if (metAntwoord) tekenTickets();
  else {
    // Alleen de status: een half geschreven antwoord blijft staan.
    $('ticket-lijst').innerHTML = ticketLijst();
  }
  tekenBadge();
  const na = document.getElementById('ticket-melding');
  if (na) na.textContent = metAntwoord ? 'Kaydedildi. Kullanıcı cevabı uygulamada görür.' : 'Durum kaydedildi.';
}

let wegBevestigd: string | null = null;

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
      csvAbos();
      break;
    case 'sorteer': {
      const s = d.tabel === 'abo' ? S.as : S.gs;
      // Datums en aantallen beginnen bij het nieuwste of hoogste, tekst bij de A.
      if (s.kolom === d.kolom) s.af = !s.af;
      else {
        s.kolom = d.kolom!;
        s.af = !['klant', 'plan', 'status', 'volgende', 'eposta', 'abonelik'].includes(s.kolom);
      }
      if (d.tabel === 'abo') $('abo-tabel').innerHTML = aboTabel();
      else teken();
      // Het knopje is opnieuw getekend: zet de focus terug voor het toetsenbord.
      document.querySelector<HTMLElement>(`[data-actie="sorteer"][data-kolom="${s.kolom}"]`)?.focus({ preventScroll: true });
      break;
    }
    case 'gebruiker':
      toonGebruikerLade(d.id!);
      break;
    case 'gebruiker-filter':
      S.gf.filter = d.filter!;
      S.gf.max = 200;
      teken();
      break;
    case 'gebruiker-snel':
      S.gs = { kolom: d.kolom!, af: true };
      teken();
      break;
    case 'gebruiker-meer':
      S.gf.max += 300;
      $('gebruikers-tabel').innerHTML = gebruikersTabel();
      break;
    case 'gebruiker-csv':
      csvGebruikers();
      break;
    case 'scenario':
      S.scenario = d.scenario as A.Scenario;
      S.eigen = {};
      teken();
      break;
    case 'scenario-reset':
      S.eigen = {};
      teken();
      break;
    case 'advies':
      void haalAdvies();
      break;
    case 'ai-opslaan':
      void bewaarAiSleutel();
      break;
    case 'tekst-kopieer':
      void navigator.clipboard.writeText(d.tekst ?? '').then(() => { el.textContent = 'Kopyalandı'; }, () => { el.textContent = 'Kopyalanamadı'; });
      break;
    case 'abo-ververs': {
      const a = S.abos.find((x) => x.id === d.id);
      if (!a) break;
      $('lade-melding').textContent = 'Alınıyor.';
      void S.bron.functie('ververs', { klanten: [a.klant_id] }).then(async (r) => {
        if (r.fout) {
          $('lade-melding').textContent = `Olmadı: ${foutUitleg(String(r.fout))}`;
          return;
        }
        await laadAbonnementen();
        veiligTeken();
        toonLade(a.id);
        $('lade-melding').textContent = 'Güncellendi.';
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
    case 'bld-taal':
      S.bld.taal = d.taal!;
      teken();
      break;
    case 'bld-vertaal':
      void vertaalConcept();
      break;
    case 'bld-verstuur':
      void verstuurConcept();
      break;
    case 'bld-terug':
      S.bld.bevestig = false;
      tekenConcept();
      break;
    case 'bld-push':
    case 'bld-actief': {
      const m = S.bldLijst.rijen.find((x) => x.id === d.id);
      if (!m) break;
      el.setAttribute('disabled', '');
      void (async () => {
        if (d.actie === 'bld-push') S.bld.bericht = { tekst: await stuurMeldingPush(m.id), goed: true };
        else {
          const fout = await S.bron.zetMelding(m.id, !m.actief);
          if (fout) S.bld.bericht = { tekst: `Olmadı: ${fout}`, goed: false };
        }
        S.bldLijst = await S.bron.meldingen();
        if (opBildirim()) teken();
      })();
      break;
    }
    case 'fcm-opslaan':
      void bewaarFcm();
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
        el.textContent = 'Kalıcı olarak silmek için bir kez daha tıkla';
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
        $('notitie-melding').textContent = fout ? `Olmadı: ${fout}` : 'Kaydedildi.';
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
        () => { el.textContent = 'Kopyalandı'; },
        () => { bronEl.select(); el.textContent = 'Seçip kendin kopyala'; },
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
  } else if (soort.startsWith('bld-')) {
    const c = S.bld;
    c.bevestig = false;
    if (soort === 'bld-titel') c.titel = el.value;
    else if (soort === 'bld-tekst') c.tekst = el.value;
    else {
      const t = c.teksten[c.taal] ?? { titel: '', tekst: '' };
      c.teksten[c.taal] = soort === 'bld-taal-titel' ? { ...t, titel: el.value } : { ...t, tekst: el.value };
    }
    tekenConcept();
  } else if (soort === 'ticket-zoek') {
    S.tf.zoek = el.value;
    $('ticket-lijst').innerHTML = ticketLijst();
  } else if (soort === 'gebruiker-zoek') {
    S.gf.zoek = el.value;
    S.gf.max = 200;
    $('gebruikers-tabel').innerHTML = gebruikersTabel();
  } else if (soort === 'aanname') {
    const x = leesAanname(el.dataset.veld ?? '', el.value);
    if (!x) return;
    // Bij het eerste eigen getal worden de overige velden ook vastgezet, zodat
    // ze niet verspringen als het scenario daarna anders wordt berekend.
    S.eigen = { ...aannames(analizStand()), [x[0]]: x[1] };
    $('projectie').innerHTML = projectieUit(analizStand());
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target as HTMLSelectElement & HTMLInputElement;
  const soort = el.dataset?.keuze;
  if (!soort) return;
  if (soort.startsWith('bld-')) {
    const c = S.bld;
    c.bevestig = false;
    if (soort === 'bld-soort') c.soort = el.value as Concept['soort'];
    else if (soort === 'bld-doel') c.doel = el.value as Concept['doel'];
    else c.actie = el.value;
    tekenConcept();
    return;
  }
  if (soort === 'abo-periode') S.af.periode = el.value;
  else if (soort === 'abo-gebruik') S.af.gebruik = el.value;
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

document.addEventListener('mouseover', (ev) => toonTip(ev.target as Element));
document.addEventListener('focusin', (ev) => toonTip(ev.target as Element));
// Na het invullen van een eigen getal: de knoppen erboven bijwerken.
document.addEventListener('focusout', (ev) => {
  const el = ev.target as HTMLElement;
  const naarEl = ev.relatedTarget as HTMLElement | null;
  if (el.dataset?.invoer === 'aanname' && S.view === 'analiz' && !naarEl?.closest('#inhoud')) teken();
});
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
    $('inlogfout').textContent = 'Bu hesabın yönetim paneline erişimi yok.';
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
    $('inlogfout').textContent = 'Giriş yapılamadı. E-posta adresini ve şifreni kontrol et.';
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
