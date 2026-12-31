// Bouwstenen van het beheerpaneel: opmaak van bedragen en datums, namen in het
// Turks, en de stukjes HTML waar elk scherm uit bestaat. Geen stand, geen
// netwerk. Het paneel is Turks (voor de eigenaar), bedragen zijn in euro's.

import * as R from './reken';
import type { RcEvent, Status } from './reken';

export type View = 'overzicht' | 'analiz' | 'abonnementen' | 'inkomsten' | 'support' | 'bildirimler' | 'gebruikers' | 'systeem';

export const TITEL: Record<View, string> = {
  overzicht: 'Genel bakış',
  analiz: 'Analiz ve tahmin',
  abonnementen: 'Abonelikler',
  inkomsten: 'Gelirler',
  support: 'Destek',
  bildirimler: 'Bildirimler',
  gebruikers: 'Kullanıcılar',
  systeem: 'Ayarlar',
};

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const EUR = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'EUR' });
const EUR0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const euro = (n: number | null | undefined, geschat = false) =>
  n === null || n === undefined || !Number.isFinite(n) ? '-' : (geschat && Math.abs(n) >= 0.005 ? '≈ ' : '') + EUR.format(n);
export const euro0 = (n: number) => EUR0.format(n);
export const getal = (n: number, decimalen = 0) =>
  new Intl.NumberFormat('tr-TR', { maximumFractionDigits: decimalen }).format(n);
export const procent = (x: number, decimalen = 0) => `%${getal(x * 100, decimalen)}`;

export const dag = (s: string | Date | null | undefined) =>
  s ? new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
export const dagTijd = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
export const maandNaam = (m: string, kort = false) => {
  const [j, mnd] = m.split('-').map(Number);
  return new Date(j, mnd - 1, 1).toLocaleDateString('tr-TR', kort ? { month: 'short' } : { month: 'long', year: 'numeric' });
};
/// "3 gün sonra", "dün", "5 gün önce"
export function afstand(s: string | Date | null | undefined): string {
  if (!s) return '';
  const d = new Date(s);
  const nu = new Date();
  const dagen = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(nu.getFullYear(), nu.getMonth(), nu.getDate()).getTime()) / 86400000,
  );
  if (dagen === 0) return 'bugün';
  if (dagen === 1) return 'yarın';
  if (dagen === -1) return 'dün';
  return dagen > 0 ? `${dagen} gün sonra` : `${-dagen} gün önce`;
}

export const STATUS_KLEUR: Record<Status, string> = {
  actief: 'bg-emerald-50 text-emerald-800',
  proef: 'bg-sky-50 text-sky-800',
  opgezegd: 'bg-amber-50 text-amber-900',
  betaalprobleem: 'bg-red-50 text-red-800',
  verlopen: 'bg-slate-100 text-slate-600',
  terugbetaald: 'bg-rose-50 text-rose-800',
  eenmalig: 'bg-violet-50 text-violet-800',
  cadeau: 'bg-slate-100 text-slate-600',
};
export const badge = (tekst: string, kleur: string, uitleg = '') =>
  `<span${uitleg ? ` title="${esc(uitleg)}"` : ''} class="inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${kleur}">${esc(tekst)}</span>`;
export const statusBadge = (s: Status) => badge(R.STATUS_NAAM[s], STATUS_KLEUR[s]);

export const REDEN: Record<string, string> = {
  UNSUBSCRIBE: 'kendisi iptal etti',
  COMMITMENT_UNSUBSCRIBE: 'kendisi iptal etti',
  BILLING_ERROR: 'ödeme alınamadı',
  DEVELOPER_INITIATED: 'bizim tarafımızdan sonlandırıldı',
  PRICE_INCREASE: 'fiyat artışını kabul etmedi',
  CUSTOMER_SUPPORT: 'Google para iadesi yaptı',
  SUBSCRIPTION_PAUSED: 'duraklattı',
  UNKNOWN: 'neden bilinmiyor',
};

export function eventNaam(e: RcEvent): string {
  if (e.type === 'INITIAL_PURCHASE') return e.periode_type === 'trial' ? 'Deneme başladı' : 'Yeni satın alma';
  if (e.type === 'RENEWAL') return e.proef_conversie ? 'Deneme ücretliye döndü' : 'Yenileme';
  if (e.type === 'CANCELLATION') return e.reden === 'CUSTOMER_SUPPORT' || (e.prijs ?? 0) < 0 ? 'Para iadesi' : 'İptal';
  return ({
    UNCANCELLATION: 'İptalden vazgeçti',
    EXPIRATION: 'Süresi doldu',
    BILLING_ISSUE: 'Ödeme alınamadı',
    PRODUCT_CHANGE: 'Plan değiştirdi',
    SUBSCRIPTION_PAUSED: 'Duraklattı',
    SUBSCRIPTION_EXTENDED: 'Süre uzatıldı',
    NON_RENEWING_PURCHASE: 'Tek seferlik satın alma',
    TRANSFER: 'Başka hesaba geçti',
    REFUND_REVERSED: 'Para iadesi geri alındı',
    TEST: 'Test mesajı',
  } as Record<string, string>)[e.type] ?? e.type;
}

export const klantNaam = (a: { email: string | null; klant_id: string }) =>
  a.email ?? (a.klant_id.startsWith('$RCAnonymousID:') ? `Hesapsız (${a.klant_id.slice(-6)})` : a.klant_id.slice(0, 13));
export const periodeNaam = (p: string | null) =>
  ({ maand: 'Aylık', jaar: 'Yıllık', week: 'Haftalık', eenmalig: 'Tek seferlik' } as Record<string, string>)[p ?? ''] ?? 'Bilinmiyor';

export const CATEGORIE: Record<string, string> = {
  hulp: 'Yardım', bug: 'Hata', factuur: 'Fatura ve abonelik', idee: 'Öneri', overig: 'Diğer',
};
export const TICKET_STATUS: Record<string, string> = {
  nieuw: 'Yeni', in_behandeling: 'İnceleniyor', beantwoord: 'Cevaplandı', gesloten: 'Kapandı',
};
export const TICKET_KLEUR: Record<string, string> = {
  nieuw: 'bg-merk/10 text-merk-dark',
  in_behandeling: 'bg-amber-50 text-amber-900',
  beantwoord: 'bg-emerald-50 text-emerald-800',
  gesloten: 'bg-slate-100 text-slate-600',
};

// ---------------------------------------------------------------------------
// Stukjes scherm
// ---------------------------------------------------------------------------

export const tegel = (label: string, waarde: string, sub = '', nadruk = '') => `
  <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
    <p class="text-xs font-semibold text-slate-500">${label}</p>
    <p class="mt-1 text-lg font-extrabold tabular-nums sm:text-2xl ${nadruk}">${waarde}</p>
    ${sub ? `<p class="mt-1 text-xs leading-snug text-slate-500">${sub}</p>` : ''}
  </div>`;

export const blok = (titel: string, inhoud: string, rechts = '') => `
  <section class="min-w-0 rounded-xl border border-slate-200 bg-white">
    <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
      <h2 class="font-bold">${titel}</h2>${rechts ? `<div class="ml-auto">${rechts}</div>` : ''}
    </div>
    ${inhoud}
  </section>`;

export const melding = (soort: 'info' | 'let-op' | 'fout', tekst: string) => {
  const kleur = soort === 'fout' ? 'border-red-200 bg-red-50 text-red-900'
    : soort === 'let-op' ? 'border-amber-200 bg-amber-50 text-amber-900'
    : 'border-slate-200 bg-white text-slate-700';
  return `<div class="rounded-xl border px-4 py-3 text-sm ${kleur}">${tekst}</div>`;
};

export const leeg = (tekst: string) => `<p class="px-4 py-8 text-center text-sm text-slate-500">${tekst}</p>`;
export const voet = (tekst: string) => `<p class="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-500">${tekst}</p>`;
export const knop = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold hover:border-merk hover:text-merk disabled:opacity-50';
export const knopVol = 'rounded-lg bg-merk px-3 py-1.5 text-sm font-semibold text-white hover:bg-merk-dark disabled:opacity-50';
export const veld = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm';
export const naarView = (v: View, tekst: string) => `<button data-actie="view" data-view="${v}" class="font-semibold text-merk underline">${tekst}</button>`;
export const chip = (attrs: string, aan: boolean, naam: string, aantal?: number) =>
  `<button ${attrs} aria-pressed="${aan}" class="rounded-full border px-3 py-1 text-sm font-semibold ${aan ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white hover:border-merk'}">${naam}${aantal === undefined ? '' : ` <span class="tabular-nums opacity-70">${aantal}</span>`}</button>`;

export interface Sortering {
  kolom: string;
  af: boolean;
}

/// Een kolomkop waar je op klikt om te sorteren. Nog een keer klikken draait om.
export function sorteerKop(tabel: string, s: Sortering, kolom: string, naam: string, rechts = false): string {
  const aan = s.kolom === kolom;
  return `<th class="px-3 py-1 font-semibold ${rechts ? 'text-right' : 'text-left'}" aria-sort="${aan ? (s.af ? 'descending' : 'ascending') : 'none'}">
    <button data-actie="sorteer" data-tabel="${tabel}" data-kolom="${kolom}" class="inline-flex items-center gap-1 whitespace-nowrap rounded py-1 hover:text-merk ${aan ? 'text-ink' : ''}">${naam}<span aria-hidden="true" class="w-2.5 ${aan ? '' : 'text-slate-300'}">${aan ? (s.af ? '↓' : '↑') : '↕'}</span></button></th>`;
}

/// Waarden vergelijken voor een tabel. Leeg komt altijd onderaan, welke kant
/// de sortering ook op staat.
export function vergelijk(a: string | number | null, b: string | number | null, af: boolean): number {
  if (a === null || a === '') return b === null || b === '' ? 0 : 1;
  if (b === null || b === '') return -1;
  const u = typeof a === 'string' || typeof b === 'string' ? String(a).localeCompare(String(b), 'tr') : a - b;
  return af ? -u : u;
}

/// Liggende balkjes met het aantal erachter.
export function balken(rijen: [string, number][], totaal?: number): string {
  const hoogste = Math.max(1, ...rijen.map((r) => r[1]));
  return `<ul class="grafiek space-y-2.5 px-4 py-4 text-sm">${rijen.map(([naam, n]) => `
    <li><span class="flex items-baseline gap-3"><span class="min-w-0 flex-1 truncate">${esc(naam)}</span>
      <span class="font-semibold tabular-nums">${getal(n)}</span>${totaal ? `<span class="w-12 text-right text-xs tabular-nums text-slate-500">${procent(n / totaal)}</span>` : ''}</span>
      <span class="mt-1 block h-2 rounded-full bg-slate-100"><span class="block h-2 rounded-full" style="width:${n > 0 ? Math.max(1, (n / hoogste) * 100).toFixed(1) : 0}%;background:var(--reeks-1)"></span></span></li>`).join('')}</ul>`;
}

export interface Reeks {
  naam: string;
  kleur: string;
  /// Lichte staaf met een rand: een verwachting in plaats van een meting.
  licht?: boolean;
}

/// Staven per maand. `stapel` zet de reeksen op elkaar, anders staan ze naast
/// elkaar. Aanwijzen of met Tab erlangs geeft de waarden; de tabel eronder of
/// ernaast hoort bij de aanroeper.
export function staven(o: {
  rijen: { maand: string; waarden: number[] }[];
  reeksen: Reeks[];
  stapel?: boolean;
  toon: (n: number) => string;
  as?: (n: number) => string;
  uitleg: string;
  /// Laat de totale hoogte zien boven de laatste staaf.
  topLabel?: boolean;
  /// Voor een grafiek van een halve schermbreedte, zodat de letters leesbaar blijven.
  smal?: boolean;
  extraTip?: (i: number) => [string, string][];
}): string {
  const { rijen, reeksen, stapel = false } = o;
  if (rijen.length === 0) return '';
  const B = o.smal ? 520 : 820, H = 230, links = 58, onder = 28, boven = 22;
  const som = (w: number[]) => w.reduce((t, x) => t + Math.max(0, x), 0);
  const hoogste = Math.max(1, ...rijen.map((r) => (stapel ? som(r.waarden) : Math.max(...r.waarden))));
  const basis = 10 ** Math.floor(Math.log10(hoogste / 3));
  const stap = Math.max([1, 2, 2.5, 5, 10].map((m) => m * basis).find((s) => hoogste / s <= 4) ?? hoogste, hoogste <= 4 ? 1 : 0);
  const top = Math.ceil(hoogste / stap) * stap;
  const y = (v: number) => boven + (H - boven - onder) * (1 - v / top);
  const vak = (B - links - 8) / rijen.length;
  const groep = Math.min(stapel ? 34 : 18 * reeksen.length, vak * 0.68);
  const lijnen: string[] = [];
  for (let v = 0; v <= top + 1e-9; v += stap) {
    lijnen.push(`<line x1="${links}" x2="${B - 4}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94a3b8' : '#e2e8f0'}" stroke-width="1"/>
      <text x="${links - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#64748b">${esc((o.as ?? o.toon)(v))}</text>`);
  }
  const vorm = (x: number, y1: number, b: number, h: number, rond: boolean, r: Reeks) => {
    const kleur = r.licht ? `fill="${r.kleur}" fill-opacity="0.2" stroke="${r.kleur}" stroke-width="1"` : `fill="${r.kleur}"`;
    const q = Math.min(4, b / 2);
    return rond && h >= 6
      ? `<path d="M${x},${y1 + h} V${y1 + q} Q${x},${y1} ${x + q},${y1} H${x + b - q} Q${x + b},${y1} ${x + b},${y1 + q} V${y1 + h} Z" ${kleur}/>`
      : `<rect x="${x}" y="${y1}" width="${b}" height="${h}" ${kleur}/>`;
  };
  const elke = rijen.length > 14 ? 2 : 1;
  const uit = rijen.map((r, i) => {
    const x = links + vak * i + (vak - groep) / 2;
    let onderkant = 0;
    const laatste = r.waarden.reduce((l, w, n) => (w > 0 ? n : l), -1);
    const delen = r.waarden.map((waarde, n) => {
      const w = Math.max(0, waarde);
      if (w === 0) return '';
      if (stapel) {
        const y1 = y(onderkant + w);
        // twee pixels wit tussen de delen, zodat ze ook zonder kleur te scheiden zijn
        const h = Math.max(0, y(onderkant) - y1 - (onderkant > 0 ? 2 : 0));
        onderkant += w;
        return h > 0 ? vorm(x, y1, groep, h, n === laatste, reeksen[n]) : '';
      }
      const b = groep / reeksen.length - 2;
      return vorm(x + n * (b + 2), y(w), b, y(0) - y(w), true, reeksen[n]);
    }).join('');
    const tip = [maandNaam(r.maand), ...reeksen.flatMap((q, n) => (stapel && reeksen.some((z) => z.licht) && r.waarden[n] === 0 ? [] : [[q.naam, o.toon(r.waarden[n])]])), ...(o.extraTip?.(i) ?? [])];
    return `<g class="staaf" tabindex="0" data-tip="${esc(JSON.stringify(tip))}">
      <rect x="${links + vak * i}" y="${boven}" width="${vak}" height="${H - boven - onder}" fill="transparent"/>${delen}
      ${(rijen.length - 1 - i) % elke === 0 ? `<text x="${links + vak * i + vak / 2}" y="${H - 9}" text-anchor="middle" font-size="11" fill="#64748b">${esc(maandNaam(r.maand, true))}</text>` : ''}
      ${o.topLabel && i === rijen.length - 1 ? `<text x="${links + vak * i + vak / 2}" y="${y(som(r.waarden)) - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#0B1020">${esc(o.toon(som(r.waarden)))}</text>` : ''}
    </g>`;
  }).join('');
  const sleutel = reeksen.length < 2 ? '' : `<div class="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">${reeksen.map((r) =>
    `<span class="inline-flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 rounded-sm" style="${r.licht ? `border:1px solid ${r.kleur};background:color-mix(in srgb, ${r.kleur} 20%, white)` : `background:${r.kleur}`}"></span>${esc(r.naam)}</span>`).join('')}</div>`;
  return `<div class="grafiek relative px-4 pb-3 pt-4">${sleutel}
    <div class="overflow-x-auto"><svg viewBox="0 0 ${B} ${H}" class="w-full ${o.smal ? 'min-w-[440px]' : 'min-w-[680px]'}" role="img" aria-label="${esc(o.uitleg)}">${lijnen.join('')}${uit}</svg></div>
    <div class="tip pointer-events-none absolute z-10 hidden rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-soft"></div>
  </div>`;
}

/// Aanwijzen of met het toetsenbord langs een staaf: de waarden van die maand.
export function toonTip(el: Element | null) {
  const staaf = el?.closest<SVGGElement>('.staaf');
  document.querySelectorAll<HTMLElement>('.grafiek .tip').forEach((t) => t.classList.add('hidden'));
  const tip = staaf?.closest('.grafiek')?.querySelector<HTMLElement>('.tip');
  if (!staaf || !tip) return;
  const [titel, ...regels] = JSON.parse(staaf.dataset.tip ?? '[""]') as [string, ...[string, string][]];
  tip.innerHTML = `<p class="font-bold">${esc(titel)}</p>${regels.map(([naam, waarde]) =>
    `<p class="mt-0.5 flex justify-between gap-6"><span>${esc(naam)}</span><span class="font-semibold tabular-nums">${esc(waarde)}</span></p>`).join('')}`;
  tip.classList.remove('hidden');
  const kader = tip.parentElement!.getBoundingClientRect();
  const r = staaf.getBoundingClientRect();
  const links = Math.min(Math.max(r.left + r.width / 2 - kader.left - tip.offsetWidth / 2, 8), kader.width - tip.offsetWidth - 8);
  tip.style.left = `${links}px`;
  tip.style.top = `${Math.max(r.top - kader.top - tip.offsetHeight + 24, 0)}px`;
}

export function downloadCsv(naam: string, kop: string[], rijen: unknown[][]) {
  // Een cel die met = + - of @ begint voert Excel uit als formule. E-mailadressen
  // komen van onbekenden, dus daar zetten we een aanhalingsteken voor.
  const cel = (v: unknown) => {
    const s = String(v ?? '');
    return `"${(typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const blob = new Blob(['\ufeff' + [kop, ...rijen].map((r) => r.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${naam}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const csvDatum = (s: string | null | undefined) => (s ? new Date(s).toISOString().slice(0, 10) : '');
export const csvBedrag = (n: number | null) => (n === null ? '' : n.toFixed(2).replace('.', ','));
