// Het scherm "Bildirimler": een mededeling schrijven, vertalen en versturen
// naar de app. De mededeling komt achter het belletje te staan; een pushmelding
// op de telefoon verstuurt de serverfunctie (actie push-melding).

import type { Lijst, Melding, Teksten } from './data';
import { afstand, badge, blok, chip, esc, knop, knopVol, leeg, melding, veld, voet } from './ui';

export const TAAL_NAAM: Record<string, string> = {
  nl: 'Hollandaca', en: 'İngilizce', de: 'Almanca', fr: 'Fransızca', es: 'İspanyolca', it: 'İtalyanca', pl: 'Lehçe', sv: 'İsveççe', da: 'Danca',
};
export const TALEN = Object.keys(TAAL_NAAM);
const DOEL_NAAM = { alle: 'Herkes', gratis: 'Ücretsiz kullananlar', premium: 'Premium olanlar' } as const;
const ACTIE_NAAM: Record<string, string> = {
  '': 'Yok, yalnızca metin', winkel: 'Google Play (güncelleme)', premium: 'Premium sayfası', support: 'Destek formu', website: 'Web sitesi',
};

export interface Concept {
  /// Wat de beheerder zelf schrijft, in het Turks.
  titel: string;
  tekst: string;
  teksten: Teksten;
  taal: string;
  soort: 'belangrijk' | 'nieuws';
  doel: 'alle' | 'gratis' | 'premium';
  actie: string;
  bezig: null | 'vertaal' | 'verstuur';
  /// Versturen gaat in twee klikken: er is geen weg terug.
  bevestig: boolean;
  bericht: null | { tekst: string; goed: boolean };
}

export const leegConcept = (): Concept => ({
  titel: '', tekst: '', teksten: {}, taal: 'nl', soort: 'belangrijk', doel: 'alle', actie: '', bezig: null, bevestig: false, bericht: null,
});

export const gevuld = (c: Concept): string[] => TALEN.filter((t) => c.teksten[t]?.titel.trim());

/// Alleen de talen met een titel, bijgeknipt.
export function teVersturen(c: Concept): Teksten {
  return Object.fromEntries(gevuld(c).map((t) => [t, { titel: c.teksten[t].titel.trim(), tekst: c.teksten[t].tekst.trim() }]));
}

/// Waar het op de telefoon terechtkomt, in gewone woorden.
export function uitlegPush(c: Pick<Concept, 'soort' | 'doel'>): string {
  if (c.doel !== 'alle') return 'Yalnızca uygulamadaki zilde görünür. Telefona bildirim düşmez, çünkü kimin Premium olduğunu yalnızca uygulama bilir.';
  return c.soort === 'nieuws'
    ? 'Zilde herkes görür. Telefona yalnızca uygulamada "ipuçları ve kampanyalar" seçeneğini açanlara düşer; reklam için izin almak yasal zorunluluk.'
    : 'Zilde herkes görür ve bildirim izni veren herkesin telefonuna düşer.';
}

export function voorbeeld(c: Concept): string {
  const t = c.teksten[c.taal];
  return `<p class="text-xs font-semibold text-slate-500">Telefonda böyle görünür (${TAAL_NAAM[c.taal]})</p>
    <div class="mt-2 rounded-2xl bg-slate-800 p-3"><div class="rounded-xl bg-white p-3 shadow">
      <p class="text-xs text-slate-500">Rittenregistratie · şimdi</p>
      <p class="mt-1 break-words font-bold">${esc(t?.titel || 'Başlık')}</p>
      <p class="break-words text-sm text-slate-700">${esc(t?.tekst || 'Metin')}</p>
    </div></div>`;
}

/// Knop, uitleg en waarschuwingen: alles wat meeverandert tijdens het typen.
export function verstuurDeel(c: Concept): string {
  const klaar = gevuld(c);
  const mist = TALEN.filter((t) => !klaar.includes(t));
  const wijs: string[] = [];
  if (klaar.length > 0 && mist.length > 0) wijs.push(`Şu dillerde kimse görmez, çünkü metni boş: ${mist.map((t) => TAAL_NAAM[t]).join(', ')}.`);
  if (c.soort === 'belangrijk' && c.actie === 'premium') wijs.push('Premium tanıtımı reklam sayılır. Tür olarak "Kampanya veya ipucu" seç.');
  return `<p class="text-sm text-slate-600">${uitlegPush(c)}</p>
    ${wijs.map((w) => `<div class="mt-2">${melding('let-op', w)}</div>`).join('')}
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <button data-actie="bld-verstuur" class="${c.bevestig ? 'rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-800' : knopVol}"${klaar.length === 0 || c.bezig ? ' disabled' : ''}>${
        c.bezig === 'verstuur' ? 'Gönderiliyor' : c.bevestig ? `Evet, ${klaar.length} dilde şimdi gönder` : 'Gönder'}</button>
      ${c.bevestig ? `<button data-actie="bld-terug" class="${knop}">Vazgeç</button>` : ''}
    </div>
    <p class="mt-2 min-h-[1.25rem] text-sm font-semibold ${c.bericht && !c.bericht.goed ? 'text-red-700' : 'text-emerald-700'}" role="status">${c.bericht ? esc(c.bericht.tekst) : ''}</p>`;
}

function formulier(c: Concept, ai: boolean): string {
  const invoer = `${veld} mt-1 w-full`;
  const keuze = (id: string, naam: string, opties: [string, string][], nu: string) => `<label class="block text-sm"><span class="font-semibold">${naam}</span>
    <select data-keuze="${id}" class="${invoer}">${opties.map(([k, v]) => `<option value="${k}"${k === nu ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`;
  const t = c.teksten[c.taal] ?? { titel: '', tekst: '' };
  return `<div class="grid gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
    <div class="min-w-0 space-y-6">
      <div>
        <h3 class="font-bold">1. Türkçe yaz ve çevir</h3>
        ${ai ? '' : `<p class="mt-1 text-sm text-amber-900">Otomatik çeviri için Ayarlar sayfasında Claude API anahtarı gerekli. Anahtar olmadan da 2. adımda metni kendin yazabilirsin.</p>`}
        <label class="mt-2 block text-sm"><span class="font-semibold">Başlık</span>
          <input data-invoer="bld-titel" maxlength="80" value="${esc(c.titel)}" class="${invoer}" placeholder="Örneğin: 2027 kilometre ücretleri hazır" /></label>
        <label class="mt-2 block text-sm"><span class="font-semibold">Metin</span>
          <textarea data-invoer="bld-tekst" rows="3" maxlength="600" class="${invoer}" placeholder="Bir iki kısa cümle.">${esc(c.tekst)}</textarea></label>
        <button data-actie="bld-vertaal" class="${knop} mt-2"${ai && !c.bezig ? '' : ' disabled'}>${c.bezig === 'vertaal' ? 'Çevriliyor, birkaç saniye sürer' : '9 dile çevir'}</button>
      </div>
      <div>
        <h3 class="font-bold">2. Dilleri kontrol et</h3>
        <p class="text-sm text-slate-600">Herkes bildirimi uygulamayı kullandığı dilde görür. Türkçe metin kimseye gitmez.</p>
        <div class="mt-2 flex flex-wrap gap-1.5">${TALEN.map((x) => chip(`data-actie="bld-taal" data-taal="${x}"`, c.taal === x, `${TAAL_NAAM[x]}${c.teksten[x]?.titel.trim() ? ' ✓' : ''}`)).join('')}</div>
        <label class="mt-3 block text-sm"><span class="font-semibold">Başlık (${TAAL_NAAM[c.taal]})</span>
          <input data-invoer="bld-taal-titel" lang="${c.taal}" maxlength="120" value="${esc(t.titel)}" class="${invoer}" /></label>
        <label class="mt-2 block text-sm"><span class="font-semibold">Metin (${TAAL_NAAM[c.taal]})</span>
          <textarea data-invoer="bld-taal-tekst" lang="${c.taal}" rows="3" maxlength="1000" class="${invoer}">${esc(t.tekst)}</textarea></label>
      </div>
      <div>
        <h3 class="font-bold">3. Kime gitsin</h3>
        <div class="mt-2 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-3">
          ${keuze('bld-soort', 'Tür', [['belangrijk', 'Önemli (uygulama hakkında)'], ['nieuws', 'Kampanya veya ipucu']], c.soort)}
          ${keuze('bld-doel', 'Kime', Object.entries(DOEL_NAAM), c.doel)}
          ${keuze('bld-actie', 'Dokununca açılsın', Object.entries(ACTIE_NAAM), c.actie)}
        </div>
      </div>
      <div><h3 class="font-bold">4. Gönder</h3><div id="bld-verstuur" class="mt-1">${verstuurDeel(c)}</div></div>
    </div>
    <div id="bld-voorbeeld" class="min-w-0 lg:sticky lg:top-6 lg:self-start">${voorbeeld(c)}</div>
  </div>`;
}

function geschiedenis(rijen: Melding[]): string {
  if (rijen.length === 0) return leeg('Henüz bildirim göndermedin.');
  return `<ul class="divide-y divide-slate-100">${rijen.map((m) => {
    const t = m.teksten.nl ?? Object.values(m.teksten)[0];
    return `<li class="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 ${m.actief ? '' : 'opacity-60'}">
      <div class="min-w-0 flex-1 basis-64">
        <p class="break-words font-semibold">${esc(t?.titel)}</p>
        <p class="mt-0.5 break-words text-sm text-slate-600">${esc(t?.tekst)}</p>
        <p class="mt-1 text-xs text-slate-500">${afstand(m.created_at)} · ${DOEL_NAAM[m.doel]} · ${Object.keys(m.teksten).length} dil</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        ${badge(m.soort === 'nieuws' ? 'Kampanya' : 'Önemli', 'bg-slate-100 text-slate-700')}
        ${!m.actief ? badge('Kaldırıldı', 'bg-slate-100 text-slate-600') : m.push_op ? badge('Telefona gitti', 'bg-emerald-50 text-emerald-800') : badge('Yalnızca zilde', 'bg-amber-50 text-amber-900')}
        ${m.actief && !m.push_op && m.doel === 'alle' ? `<button data-actie="bld-push" data-id="${esc(m.id)}" class="${knop}">Telefona da gönder</button>` : ''}
        <button data-actie="bld-actief" data-id="${esc(m.id)}" class="${knop}">${m.actief ? 'Zilden kaldır' : 'Zile geri koy'}</button>
      </div>
    </li>`;
  }).join('')}</ul>`;
}

export function toonBildirimler(c: Concept, lijst: Lijst<Melding>, env: Record<string, boolean>): string {
  if (lijst.ontbreekt) {
    return melding('let-op', "Bildirimler için veritabanında yeni tablolar gerekli. Supabase Studio'da (SQL Editor) <code>backend/migration_2026-12-31_berichten.sql</code> dosyasını çalıştır, sonra sayfayı yenile.");
  }
  return `${lijst.fout ? `<div class="mb-4">${melding('fout', `Bildirimler alınamadı: ${esc(lijst.fout)}`)}</div>` : ''}
    ${env.fcm ? '' : `<div class="mb-4">${melding('let-op', 'Firebase anahtarı henüz girilmedi. Bildirimler uygulamadaki zilde görünür ama telefona düşmez. Anahtarı Ayarlar sayfasında girebilirsin.')}</div>`}
    ${blok('Yeni bildirim', formulier(c, !!env.ai))}
    <div class="mt-5">${blok('Gönderilenler', geschiedenis(lijst.rijen) + voet('Bir bildirim zilde 90 gün durur. Zilden kaldırınca uygulamada kaybolur; telefona düşmüş olan geri alınamaz. Zili ve telefon bildirimini yalnızca uygulamanın yeni sürümünü kuranlar alır.'))}</div>`;
}
