// Het scherm "Analiz ve tahmin": wat er gebeurd is, waar het bij deze koers op
// uitkomt, en wat Claude daarbij aanraadt. Rekenen gebeurt in analyse.ts.

import * as A from './analyse';
import type { Aannames, Analyse, Gebruiker, Gebruiksanalyse, Scenario } from './analyse';
import type { Abonnement } from './reken';
import {
  afstand, badge, balken, blok, chip, dag, dagTijd, esc, euro, euro0, getal, klantNaam, knop, knopVol, leeg, maandNaam, melding,
  naarView, procent, REDEN, staven, tegel, veld, voet,
} from './ui';

export const DOEL = 2500;

export interface AnalizStand {
  an: Analyse;
  gebruik: Gebruiksanalyse | null;
  gebruikersGeladen: boolean;
  /// De analysemigratie is nog niet uitgevoerd.
  beperkt: boolean;
  scenario: Scenario;
  /// Wat de beheerder zelf heeft ingevuld; de rest komt uit de cijfers.
  eigen: Partial<Aannames>;
  ai: { klaar: boolean; bezig: boolean; fout: string | null; bewaard: Record<string, unknown> | null };
}

const SCENARIO: [Scenario, string][] = [['temkinli', 'Temkinli'], ['mevcut', 'Mevcut gidişat'], ['iyimser', 'İyimser']];

/// De aannames die het scherm nu gebruikt.
export function aannames(s: AnalizStand): Aannames {
  return { ...A.scenario(s.an.basis, s.scenario), ...s.eigen };
}

const VELDEN: { id: keyof Aannames; naam: string; uitleg: string; schaal: number; max: number; stap: number }[] = [
  { id: 'nieuw', naam: 'Ayda yeni ücretli abone', uitleg: 'adet', schaal: 1, max: 2000, stap: 1 },
  { id: 'groei', naam: 'Yeni abonede aylık artış', uitleg: '%', schaal: 100, max: 50, stap: 1 },
  { id: 'churn', naam: 'Aylık planda aylık kayıp', uitleg: '%', schaal: 100, max: 90, stap: 0.5 },
  { id: 'aandeelJaar', naam: 'Yıllık planı seçenler', uitleg: '%', schaal: 100, max: 100, stap: 1 },
  { id: 'verleng', naam: 'Yıllık planı yenileyenler', uitleg: '%', schaal: 100, max: 100, stap: 1 },
];

/// Leest een ingevuld veld; null als er geen bruikbaar getal staat.
export function leesAanname(id: string, tekst: string): [keyof Aannames, number] | null {
  const v = VELDEN.find((x) => x.id === id);
  const n = Number(tekst.replace(',', '.'));
  if (!v || tekst.trim() === '' || !Number.isFinite(n)) return null;
  return [v.id, Math.min(Math.max(n, v.id === 'groei' ? -50 : 0), v.max) / v.schaal];
}

function invoerVelden(s: AnalizStand): string {
  const a = aannames(s);
  const eigen = Object.keys(s.eigen).length > 0;
  return `<div class="border-b border-slate-100 px-4 py-4">
    <div class="flex flex-wrap gap-2">${SCENARIO.map(([id, naam]) => chip(`data-actie="scenario" data-scenario="${id}"`, s.scenario === id && !eigen, naam)).join('')}
      ${eigen ? chip('data-actie="scenario-reset"', true, 'Kendi rakamlarım (sıfırla)') : ''}</div>
    <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">${VELDEN.map((v) => `
      <label class="block text-xs font-semibold text-slate-600">${v.naam} (${v.uitleg})
        <input data-invoer="aanname" data-veld="${v.id}" type="number" inputmode="decimal" min="${v.id === 'groei' ? -50 : 0}" max="${v.max}" step="${v.stap}" value="${+(a[v.id] * v.schaal).toFixed(1)}" class="${veld} mt-1 w-full tabular-nums" /></label>`).join('')}
    </div></div>`;
}

/// Het deel dat meebeweegt met de invoer.
export function projectieUit(s: AnalizStand): string {
  const { an } = s;
  const nu = new Date();
  const a = aannames(s);
  const p = A.projectie(an.start, a, an.factor, 12, nu);
  const eind = p[11];
  const netto = p.reduce((t, x) => t + x.netto, 0);
  const bruto = p.reduce((t, x) => t + x.bruto, 0);
  const volgende = p[0];
  const tot = A.maandenTotDoel(an.start, a, DOEL, nu, 120);
  const deel = Math.min(1, an.betalend / DOEL);
  const wanneer = tot === null ? null : new Date(nu.getFullYear(), nu.getMonth() + tot, 1);
  const top = A.plafond({ ...a });

  const doel = `<div class="border-t border-slate-100 px-4 py-4">
    <div class="flex flex-wrap items-baseline gap-x-3"><h3 class="font-bold">Hedef: ${getal(DOEL)} ücretli abone</h3>
      <span class="text-sm tabular-nums text-slate-600">${getal(an.betalend)} / ${getal(DOEL)} (${procent(an.betalend / DOEL, 1)})</span></div>
    <div class="mt-2 h-2.5 rounded-full bg-slate-100"><div class="h-2.5 rounded-full bg-merk" style="width:${an.betalend > 0 ? Math.max(0.5, deel * 100).toFixed(1) : 0}%"></div></div>
    <div class="mt-3 grid gap-3 text-sm sm:grid-cols-3">
      <p><span class="block text-slate-500">Bu rakamlarla hedef</span><strong>${an.betalend >= DOEL ? 'ulaşıldı' : tot === null ? `ulaşılamıyor${a.groei <= 0 && Number.isFinite(top) ? `, sayı ${getal(top)} civarında durur` : ''}` : `${maandNaam(`${wanneer!.getFullYear()}-${wanneer!.getMonth() + 1}`)} (${tot} ay)`}</strong></p>
      <p><span class="block text-slate-500">12 ayda ulaşmak için</span><strong>ayda ${getal(Math.ceil(A.nodigPerMaand(an.start, a, DOEL, 12, nu)))} yeni abone</strong></p>
      <p><span class="block text-slate-500">24 ayda ulaşmak için</span><strong>ayda ${getal(Math.ceil(A.nodigPerMaand(an.start, a, DOEL, 24, nu)))} yeni abone</strong></p>
    </div></div>`;

  const historie = an.historie.slice(-6);
  const grafiek = staven({
    rijen: [...historie.map((m) => ({ maand: m.maand, waarden: [m.actiefEind, 0] })), ...p.map((m) => ({ maand: m.maand, waarden: [0, m.totaal] }))],
    reeksen: [{ naam: 'Gerçekleşen', kleur: 'var(--reeks-1)' }, { naam: 'Tahmin', kleur: 'var(--reeks-1)', licht: true }],
    stapel: true, toon: (n) => getal(n), topLabel: true,
    uitleg: 'Ay sonundaki ücretli abone sayısı: son altı ay ve gelecek on iki ayın tahmini. Tahminin rakamları alttaki tabloda.',
    extraTip: (i) => (i < historie.length ? [] : [['Yeni', `+${getal(p[i - historie.length].nieuw)}`], ['Ayrılan', `-${getal(p[i - historie.length].verloren)}`], ['Net gelir', euro(p[i - historie.length].netto, true)]]),
  });
  const cel = 'px-3 py-2 text-right tabular-nums';
  return `<div class="grid grid-cols-2 gap-3 p-4 xl:grid-cols-4">
      ${tegel('Gelecek ay net gelir', euro(volgende.netto, true), `${maandNaam(volgende.maand)}, brüt ${euro(volgende.bruto, true)}`)}
      ${tegel('12 ayda toplam net', euro(netto, true), `Brüt ${euro(bruto, true)}. KDV ve Google payı düşülmüş.`)}
      ${tegel('12 ay sonra abone', getal(eind.totaal), `Bugün ${getal(an.betalend)}. ${getal(eind.maandAbo)} aylık, ${getal(eind.jaarAbo)} yıllık.`)}
      ${tegel('12 ay sonra aylık net gelir', euro(eind.mrr * an.factor, true), `Yıllık planlar on ikiye bölünerek. Bugün ${euro(an.mrr * an.factor, true)}.`)}
    </div>
    <h3 class="px-4 font-bold">Ücretli abone sayısı, ay sonu</h3>${grafiek}
    ${doel}
    <details class="border-t border-slate-100"><summary class="cursor-pointer px-4 py-3 text-sm font-semibold text-merk">Ay ay tablo</summary>
      <div class="overflow-x-auto"><table class="w-full min-w-[640px] text-sm">
        <thead><tr class="border-b border-slate-200 text-xs text-slate-500"><th class="px-4 py-2 text-left font-semibold">Ay</th>
          ${['Yeni', 'Ayrılan', 'Abone', 'Brüt', 'Net', 'Net toplam'].map((x) => `<th class="${cel} font-semibold">${x}</th>`).join('')}</tr></thead>
        <tbody class="divide-y divide-slate-100">${p.map((m, i) => `<tr><td class="whitespace-nowrap px-4 py-2 font-semibold">${maandNaam(m.maand)}</td>
          <td class="${cel}">${getal(m.nieuw, 1)}</td><td class="${cel}">${getal(m.verloren, 1)}</td><td class="${cel}">${getal(m.totaal)}</td>
          <td class="${cel}">${euro(m.bruto)}</td><td class="${cel} font-bold">${euro(m.netto)}</td>
          <td class="${cel}">${euro0(p.slice(0, i + 1).reduce((t, x) => t + x.netto, 0))}</td></tr>`).join('')}</tbody></table></div></details>`;
}

const EFOR: Record<string, [string, string]> = {
  dusuk: ['Az iş', 'bg-emerald-50 text-emerald-800'],
  orta: ['Orta iş', 'bg-amber-50 text-amber-900'],
  yuksek: ['Çok iş', 'bg-slate-100 text-slate-700'],
};
const ALAN: Record<string, string> = {
  magaza: 'Google Play sayfası', site: 'Web sitesi', reklam: 'Reklam', urun: 'Uygulama', fiyat: 'Fiyat',
  'elde-tutma': 'Aboneyi elde tutma', destek: 'Destek', olcum: 'Ölçüm',
};

/// Het advies komt uit de database en is geschreven door een taalmodel: alles
/// gaat door esc(), en wat niet de verwachte vorm heeft slaan we over.
function adviesHtml(bewaard: Record<string, unknown>): string {
  const adv = (bewaard.advies ?? {}) as Record<string, unknown>;
  const teksten = (x: unknown) => (Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string') : []);
  const oneriler = (Array.isArray(adv.oneriler) ? adv.oneriler : []) as Record<string, unknown>[];
  const lijst = (titel: string, x: string[]) => (x.length ? `<div><h3 class="font-bold">${titel}</h3><ul class="mt-1 list-disc space-y-1 pl-5 text-slate-700">${x.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '');
  return `<div class="px-4 py-4">
      <p class="leading-relaxed">${esc(adv.ozet)}</p>
      <ol class="mt-4 space-y-3">${oneriler.map((o, i) => `<li class="rounded-lg border border-slate-200 p-4 text-sm">
        <div class="flex flex-wrap items-center gap-2"><span class="font-bold">${i + 1}. ${esc(o.baslik)}</span>
          ${ALAN[String(o.alan)] ? badge(ALAN[String(o.alan)], 'bg-sky-50 text-sky-800') : ''}${EFOR[String(o.efor)] ? badge(...EFOR[String(o.efor)]) : ''}</div>
        <dl class="mt-2 space-y-1.5 leading-relaxed text-slate-700">
          <div><dt class="inline font-semibold">Neden: </dt><dd class="inline">${esc(o.neden)}</dd></div>
          <div><dt class="inline font-semibold">Nasıl: </dt><dd class="inline">${esc(o.nasil)}</dd></div>
          <div><dt class="inline font-semibold">Beklenen etki: </dt><dd class="inline">${esc(o.etki)}</dd></div>
        </dl></li>`).join('')}</ol>
      <div class="mt-4 grid gap-4 text-sm md:grid-cols-2">${lijst('Riskler', teksten(adv.riskler))}${lijst('Gelecek ay izle', teksten(adv.takip))}</div>
    </div>`;
}

export function aiBlok(s: AnalizStand): string {
  const { ai } = s;
  const actie = ai.klaar
    ? `<button data-actie="advies" class="${knopVol}"${ai.bezig ? ' disabled' : ''}>${ai.bezig ? 'Hazırlanıyor' : ai.bewaard ? 'Yeni öneri al' : 'Öneri al'}</button>`
    : '';
  const kop = ai.bezig ? '<p class="px-4 py-4 text-sm text-slate-600" role="status">Claude rakamlara bakıyor. Bir dakikaya kadar sürebilir.</p>'
    : ai.fout ? `<p class="px-4 pt-4 text-sm font-semibold text-red-700" role="alert">Öneri alınamadı: ${esc(ai.fout)}.</p>`
    : !ai.klaar ? `<p class="px-4 pt-4 text-sm text-slate-700">Öneri alabilmek için Claude API anahtarı gerekiyor. ${naarView('systeem', 'Ayarlar')} sayfasındaki "Yapay zekâ" bölümüne gir.</p>` : '';
  const inhoud = ai.bewaard ? adviesHtml(ai.bewaard)
    : ai.bezig || !ai.klaar ? '' : '<p class="px-4 py-4 text-sm text-slate-600">Bu sayfadaki rakamlara göre tanıtım, mağaza, fiyat ve müşteriyi elde tutma önerileri hazırlar. Düğmeye basınca başlar.</p>';
  return blok('Yapay zekâ önerileri', `${kop}${inhoud}${voet(`${ai.bewaard ? `Hazırlandı: ${dagTijd(String(ai.bewaard.op ?? ''))}, model ${esc(ai.bewaard.model)}. ` : ''}Claude'a yalnızca toplam rakamlar gider; e-posta adresi, müşteri numarası veya tek bir kişiye ait veri gönderilmez. Öneriler bir başlangıçtır, uygulamadan önce kendin değerlendir.`)}`, actie);
}

function kisiler(titel: string, uitleg: string, rijen: { id: string; soort: 'abo' | 'gebruiker'; naam: string; rechts: string }[], leegTekst: string): string {
  const toon = rijen.slice(0, 8);
  return blok(`${titel} <span class="font-normal tabular-nums text-slate-500">${rijen.length}</span>`, `<p class="px-4 pt-3 text-xs leading-relaxed text-slate-500">${uitleg}</p>
    ${toon.length === 0 ? leeg(leegTekst) : `<ul class="mt-2 divide-y divide-slate-100">${toon.map((r) => `<li><button data-actie="${r.soort}" data-id="${esc(r.id)}" class="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-mist">
      <span class="min-w-0 flex-1 truncate">${esc(r.naam)}</span><span class="flex-none text-xs tabular-nums text-slate-500">${r.rechts}</span></button></li>`).join('')}</ul>`}
    ${rijen.length > toon.length ? voet(`İlk ${toon.length} kişi. Tamamı için Kullanıcılar veya Abonelikler sayfasındaki filtreyi kullan.`) : ''}`);
}

export function toonAnaliz(s: AnalizStand, waarnemingen: A.Waarneming[]): string {
  const { an, gebruik } = s;
  const maat = (m: A.Maat, eenheid: string) => (m.gemeten ? `ölçüldü, ${getal(m.basis)} ${eenheid}` : 'varsayım: ölçmek için henüz az veri var');
  const tegels = [
    tegel('Ücretli abone', getal(an.betalend), `${an.betalendMaand} aylık, ${an.betalendJaar} yıllık. ${an.proeven} deneme sürüyor.`),
    tegel('Aylık gelir (MRR)', euro(an.mrr), `Net yaklaşık ${euro(an.mrr * an.factor)}`),
    tegel('Ayda yeni abone', getal(an.nieuw.waarde, 1), an.nieuw.gemeten ? `Son ${an.nieuw.basis} tam ayın ortalaması` : 'Bu aydan hesaplandı'),
    tegel('Aylık planda kayıp', procent(an.churn.waarde, 1), `Her ay ayrılan. ${maat(an.churn, 'abone-ay')}`),
    tegel('Denemeden ücretliye', procent(an.conversie.waarde), an.conversie.gemeten ? `tahmini, ${getal(an.conversie.basis)} denemeden` : 'varsayım: ölçmek için henüz az veri var'),
    tegel('Yıllık yenileme', procent(an.verleng.waarde), maat(an.verleng, 'yıllık abone')),
    tegel('Abone başına aylık net', euro(an.arpu), 'KDV ve Google payı düşülmüş'),
    tegel('Bir abonenin toplam değeri', euro(an.ltv, true), 'Ayrılana kadar bize kalan. Bir abone kazanmak için bundan az harcamalısın.'),
  ];

  const kleurW = { goed: ['İyi', 'bg-emerald-50 text-emerald-800'], 'let-op': ['Dikkat', 'bg-amber-50 text-amber-900'], info: ['Bilgi', 'bg-slate-100 text-slate-600'] } as const;
  const waar = `<ul class="divide-y divide-slate-100 text-sm">${waarnemingen.map((w) => `<li class="flex gap-3 px-4 py-3"><span class="w-16 flex-none">${badge(kleurW[w.soort][0], kleurW[w.soort][1])}</span><span class="min-w-0 flex-1 leading-relaxed">${esc(w.tekst)}</span></li>`).join('')}</ul>`;

  const abonelik = staven({
    rijen: an.historie.map((m) => ({ maand: m.maand, waarden: [m.nieuw, m.verloren] })),
    reeksen: [{ naam: 'Yeni ücretli abone', kleur: 'var(--reeks-1)' }, { naam: 'Ayrılan', kleur: 'var(--reeks-2)' }],
    smal: true, toon: (n) => getal(n), uitleg: 'Ay başına yeni ve ayrılan ücretli abone. Rakamlar alttaki tabloda.',
    extraTip: (i) => [['Ay sonu ücretli', getal(an.historie[i].actiefEind)]],
  });
  const cel = 'px-3 py-1.5 text-right tabular-nums';
  const abonelikTabel = `<details class="border-t border-slate-100"><summary class="cursor-pointer px-4 py-3 text-sm font-semibold text-merk">Tablo</summary><div class="overflow-x-auto"><table class="w-full min-w-[520px] text-sm">
    <thead><tr class="border-b border-slate-200 text-xs text-slate-500"><th class="px-4 py-2 text-left font-semibold">Ay</th>${['Yeni', 'Dönmeyen deneme', 'İptal eden', 'Ayrılan', 'Ay sonu'].map((x) => `<th class="${cel} font-semibold">${x}</th>`).join('')}</tr></thead>
    <tbody class="divide-y divide-slate-100">${[...an.historie].reverse().map((m) => `<tr><td class="whitespace-nowrap px-4 py-1.5 font-semibold">${maandNaam(m.maand)}${m.lopend ? ' <span class="font-normal text-slate-500">(sürüyor)</span>' : ''}</td><td class="${cel}">${m.nieuw}</td><td class="${cel}">${m.proef}</td><td class="${cel}">${m.opgezegd}</td><td class="${cel}">${m.verloren}</td><td class="${cel} font-bold">${m.actiefEind}</td></tr>`).join('')}</tbody></table></div></details>`;
  const hesap = staven({
    rijen: an.accounts.map((m) => ({ maand: m.maand, waarden: [m.nieuw] })), reeksen: [{ naam: 'Yeni hesap', kleur: 'var(--reeks-1)' }],
    smal: true, toon: (n) => getal(n), topLabel: true, uitleg: `Ay başına açılan hesap: ${an.accounts.map((m) => `${maandNaam(m.maand)} ${m.nieuw}`).join(', ')}`,
  });
  const ritten = gebruik ? staven({
    rijen: gebruik.maanden.slice(-12).map((m) => ({ maand: m.maand, waarden: [m.ritten_auto, m.ritten - m.ritten_auto] })), stapel: true,
    reeksen: [{ naam: 'Otomatik', kleur: 'var(--reeks-1)' }, { naam: 'Elle', kleur: 'var(--reeks-2)' }], smal: true, toon: (n) => getal(n),
    uitleg: `Ay başına yolculuk: ${gebruik.maanden.slice(-12).map((m) => `${maandNaam(m.maand)} ${m.ritten}, ${m.ritten_auto} otomatik`).join('; ')}`,
    extraTip: (i) => [['Sürücü', getal(gebruik.maanden.slice(-12)[i].rijders)], ['Kilometre', getal(gebruik.maanden.slice(-12)[i].km)]],
  }) : '';

  const t = an.trechter;
  const huni = t ? balken([['Hesap açtı', t.accounts], ['E-postasını onayladı', t.bevestigd], ['Araç ekledi', t.metVoertuig], ['Yolculuk kaydetti', t.metRit], ['Son 30 günde aktif', t.actief30], ['Premium', t.premium]], t.accounts || 1) : leeg('Kullanıcı listesi yükleniyor.');
  const verdeling = (titel: string, rijen: [string, number][], leegTekst: string) => {
    const som = rijen.reduce((x, r) => x + r[1], 0);
    return blok(titel, som === 0 ? leeg(leegTekst) : balken(rijen, som));
  };
  const seg = an.segmenten;
  const naam = (a: Abonnement, g?: Gebruiker) => g?.email ?? klantNaam(a);
  const karakter: Record<string, string> = { zakelijk: 'İş', woonWerk: 'Ev-iş', prive: 'Özel' };

  return `<div class="space-y-5">
    ${s.beperkt ? melding('let-op', `Kullanım rakamları eksik: <code>migration_2026-12-23_analyse.sql</code> dosyası henüz çalıştırılmadı. Adımlar ${naarView('systeem', 'Ayarlar')} sayfasında.`) : ''}
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">${tegels.join('')}</div>
    ${blok('Büyüme ve gelir tahmini', `${invoerVelden(s)}<div id="projectie">${projectieUit(s)}</div>${voet('Bu bir hesaplamadır, garanti değildir: yukarıdaki oranlar her ay aynı kalırsa ne olacağını gösterir. Kutulardaki rakamları değiştirince sonuç hemen güncellenir. Kampanya, fiyat değişikliği ve mevsim etkisi hesapta yok.')}`)}
    ${blok('Rakamlar ne söylüyor', waar)}
    <div id="ai-blok">${aiBlok(s)}</div>
    <div class="grid gap-5 xl:grid-cols-2">
      ${blok('Yeni ve ayrılan aboneler', abonelik + abonelikTabel)}
      ${blok('Aylık yeni hesaplar', s.gebruikersGeladen ? hesap + voet(`Son 30 günde ${an.accounts30}, önceki 30 günde ${an.accountsVorige30}.`) : leeg('Yükleniyor.'))}
      ${blok('Hesaptan aboneliğe', huni)}
      ${blok('Aylık yolculuklar', gebruik ? ritten : leeg('Veritabanı dosyası çalıştırılınca burada görünür.'))}
    </div>
    <div class="grid gap-5 xl:grid-cols-3">
      ${kisiler('Kaybetme riski', 'Ödüyor, eskiden yolculuk kaydediyordu, son 30 günde hiç kaydetmedi. Yenileme tarihi en yakın olan üstte.', seg.risico.map((x) => ({ id: x.abo.id, soort: 'abo', naam: naam(x.abo, x.g), rechts: x.abo.verloopt_op ? `yenileme ${afstand(x.abo.verloopt_op)}` : '' })), 'Şu an riskli abone yok.')}
      ${kisiler('Premium adayları', 'Uygulamayı düzenli kullanıyor ama hesabına bağlı bir abonelik yok. 30 günlük yolculuk sayısına göre.', seg.kandidaten.map((g) => ({ id: g.id, soort: 'gebruiker', naam: g.email ?? '(e-posta yok)', rechts: `${g.ritten_30d} yolculuk` })), 'Şu an aday yok.')}
      ${kisiler('Geri kazanılabilir', 'Aboneliği son 90 günde bitti ve e-posta adresi var.', seg.terug.map((x) => ({ id: x.abo.id, soort: 'abo', naam: naam(x.abo, x.g), rechts: `bitti ${dag(x.abo.verloopt_op)}` })), 'Son 90 günde ayrılan yok.')}
    </div>
    <div class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      ${verdeling('Ülkeler (ücretli)', an.landen.filter((l) => l.betalend > 0).slice(0, 8).map((l) => [l.land === '?' ? 'Bilinmiyor' : l.land, l.betalend]), 'Henüz ücretli abone yok.')}
      ${verdeling('İptal nedenleri', an.redenen.map(([r, n]) => [REDEN[r] ?? r, n]), 'Henüz iptal yok.')}
      ${verdeling('Ayrılanlar ne kadar kaldı', an.levensduur, 'Henüz ayrılan yok.')}
      ${verdeling('Hesap açtıktan sonra satın alma', an.totAankoop, 'Hesabı olan bir satın alma henüz yok.')}
      ${gebruik ? verdeling('Yolculuk türü (90 gün)', Object.entries(gebruik.karakter_90d).map(([k, n]) => [karakter[k] ?? k, n]), 'Son 90 günde yolculuk yok.') : ''}
      ${gebruik ? verdeling('Araç markaları', gebruik.merken.slice(0, 8).map((m) => [m.merk, m.aantal]), 'Henüz araç yok.') : ''}
    </div>
    ${blok('Bu sayfa hakkında', `<ul class="list-disc space-y-2 px-8 py-4 text-sm leading-relaxed text-slate-700">
      <li>Abonelik geçmişi, her aboneliğin başlangıç ve bitiş tarihinden hesaplanır. Ayrılıp geri dönen bir abone tek ve kesintisiz görünür.</li>
      <li>Denemeden ücretliye geçiş bir tahmindir: her ücretli abonenin denemeyle başladığı varsayılır.</li>
      <li>Uygulama hesapsız da çalışıyor. Hesap açmayanlar ve uygulamayı yalnızca indirenler burada yok; indirme sayısı Play Console'da.</li>
      <li>Yolculuk ve araç sayıları yalnızca bulut yedeği kullananlardan gelir.</li>
    </ul>`)}
    <p><button data-actie="view" data-view="gebruikers" class="${knop}">Kullanıcı tablosuna git</button></p>
  </div>`;
}
