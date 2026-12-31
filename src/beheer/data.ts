// Waar het paneel zijn gegevens vandaan haalt.
//
// Alles loopt via een `Bron`. De echte bron praat met Supabase en met de
// edge-functie 'beheer'; de demobron (alleen tijdens ontwikkelen, met ?demo in
// het adres) geeft verzonnen gegevens terug, zodat het paneel te bekijken is
// zonder in te loggen op de productiedatabase.
//
// De beveiliging zit niet hier. Wie geen beheerder is krijgt van de database
// lege lijsten terug (Row-Level Security) en van de functie een weigering.

import { supabase, SUPABASE_ANON, SUPABASE_URL } from '../lib/supabase';
import type { Gebruiker, Gebruiksanalyse } from './analyse';
import type { Abonnement, Maandcijfer, RcEvent } from './reken';

export type { Gebruiker, Gebruiksanalyse } from './analyse';

export interface Ticket {
  id: string;
  created_at: string;
  bijgewerkt_op?: string | null;
  user_id: string | null;
  email: string;
  categorie: string;
  onderwerp: string;
  bericht: string;
  app_versie: string | null;
  platform: string | null;
  land: string | null;
  taal: string | null;
  status: string;
  antwoord: string | null;
  beantwoord_op: string | null;
  /// Pas gevuld als de berichtenmigratie is uitgevoerd.
  laatste_van?: 'klant' | 'team' | null;
  laatste_bericht_op?: string | null;
}

export interface Bericht {
  id: string;
  created_at: string;
  van: 'klant' | 'team';
  tekst: string;
  push_op: string | null;
}

export type Teksten = Record<string, { titel: string; tekst: string }>;

export interface NieuweMelding {
  soort: 'belangrijk' | 'nieuws';
  doel: 'alle' | 'gratis' | 'premium';
  teksten: Teksten;
  actie: string | null;
}

export interface Melding extends NieuweMelding {
  id: string;
  created_at: string;
  actief: boolean;
  push_op: string | null;
}

export interface StatusRij {
  sleutel: string;
  waarde: Record<string, unknown>;
  bijgewerkt_op: string;
}

/// `ontbreekt` is waar als de tabel of functie nog niet bestaat: de migratie is
/// dan nog niet uitgevoerd. Dat is geen storing en krijgt een eigen uitleg.
export interface Lijst<T> {
  rijen: T[];
  ontbreekt: boolean;
  fout?: string;
}

// deno-lint-ignore no-explicit-any
export type Antwoord = Record<string, any>;

export interface Bron {
  demo: boolean;
  sessie(): Promise<string | null>;
  inloggen(email: string, wachtwoord: string): Promise<string | null>;
  uitloggen(): Promise<void>;
  isBeheerder(): Promise<boolean>;
  abonnementen(): Promise<Lijst<Abonnement>>;
  events(): Promise<Lijst<RcEvent>>;
  maandcijfers(): Promise<Lijst<Maandcijfer>>;
  status(): Promise<Lijst<StatusRij>>;
  tickets(): Promise<Lijst<Ticket>>;
  notities(): Promise<Lijst<{ ticket_id: string; notitie: string }>>;
  bewaarTicket(id: string, velden: { antwoord?: string | null; status?: string }): Promise<string | null>;
  /// Het gesprek bij een ticket, oudste bericht eerst.
  berichten(ticketId: string): Promise<Lijst<Bericht>>;
  /// Zet ons antwoord in het gesprek. Geeft de id van het bericht terug.
  antwoord(ticketId: string, tekst: string, status: string): Promise<{ id?: string; fout?: string }>;
  meldingen(): Promise<Lijst<Melding>>;
  nieuweMelding(m: NieuweMelding): Promise<{ id?: string; fout?: string }>;
  zetMelding(id: string, actief: boolean): Promise<string | null>;
  bewaarNotitie(id: string, tekst: string): Promise<string | null>;
  verwijderTicket(id: string): Promise<string | null>;
  kerncijfers(): Promise<Record<string, number> | null>;
  /// Alle accounts met hun gebruik. `beperkt` is waar zolang de analysemigratie
  /// niet is uitgevoerd: dan komt de lijst uit de oude functie, zonder de
  /// kolommen over gebruik.
  gebruikers(): Promise<Lijst<Gebruiker> & { beperkt: boolean }>;
  analyse(): Promise<Gebruiksanalyse | null>;
  functie(actie: string, extra?: Record<string, unknown>): Promise<Antwoord>;
}

const BESTAAT_NIET = ['PGRST205', 'PGRST202', '42P01', '42883'];

/// Haalt een hele tabel op, in stukken. De server geeft per verzoek een
/// begrensd aantal rijen terug; hoeveel precies weten we niet, dus we lopen
/// door tot er een leeg stuk komt.
async function alles<T>(tabel: string, kolommen: string, orde: string, oplopend: boolean, max = 20000): Promise<Lijst<T>> {
  const rijen: T[] = [];
  while (rijen.length < max) {
    const { data, error } = await supabase
      .from(tabel)
      .select(kolommen)
      .order(orde, { ascending: oplopend })
      .range(rijen.length, rijen.length + 999);
    if (error) {
      return { rijen, ontbreekt: BESTAAT_NIET.includes(error.code ?? ''), fout: error.message };
    }
    if (!data || data.length === 0) break;
    rijen.push(...(data as T[]));
  }
  return { rijen, ontbreekt: false };
}

const EVENT_KOLOMMEN =
  'id,type,event_op,klant_id,product,plan,periode_type,store,sandbox,land,valuta,prijs,prijs_usd,' +
  'btw_deel,commissie_deel,reden,proef_conversie,vernieuwing_nr,gekocht_op,verloopt_op,abonnement_id';

const echt: Bron = {
  demo: false,

  async sessie() {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.email ?? null;
  },

  async inloggen(email, wachtwoord) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: wachtwoord });
    return error ? error.message : null;
  },

  async uitloggen() {
    await supabase.auth.signOut();
  },

  async isBeheerder() {
    const { data, error } = await supabase.rpc('is_admin');
    return !error && data === true;
  },

  abonnementen: () => alles<Abonnement>('abonnementen', '*', 'aangemaakt_op', false),
  events: () => alles<RcEvent>('rc_events', EVENT_KOLOMMEN, 'event_op', false, 10000),
  maandcijfers: () => alles<Maandcijfer>('rc_maandcijfers', '*', 'maand', false),
  status: () => alles<StatusRij>('beheer_status', '*', 'sleutel', true),
  tickets: () => alles<Ticket>('support_tickets', '*', 'created_at', false, 5000),
  notities: () => alles<{ ticket_id: string; notitie: string }>('ticket_notities', 'ticket_id,notitie', 'ticket_id', true),

  async bewaarTicket(id, velden) {
    const { error } = await supabase.from('support_tickets').update(velden).eq('id', id);
    return error ? error.message : null;
  },

  async berichten(ticketId) {
    const { data, error } = await supabase
      .from('support_berichten')
      .select('id,created_at,van,tekst,push_op')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });
    if (error) return { rijen: [], ontbreekt: BESTAAT_NIET.includes(error.code ?? ''), fout: error.message };
    return { rijen: (data ?? []) as Bericht[], ontbreekt: false };
  },

  async antwoord(ticketId, tekst, status) {
    const { data, error } = await supabase.rpc('ticket_antwoord', { p_ticket: ticketId, p_tekst: tekst, p_status: status });
    return error ? { fout: error.message } : { id: String(data) };
  },

  meldingen: () => alles<Melding>('meldingen', '*', 'created_at', false, 1000),

  async nieuweMelding(m) {
    const { data, error } = await supabase.from('meldingen').insert(m).select('id').single();
    return error ? { fout: error.message } : { id: data.id as string };
  },

  async zetMelding(id, actief) {
    const { error } = await supabase.from('meldingen').update({ actief }).eq('id', id);
    return error ? error.message : null;
  },

  async bewaarNotitie(id, tekst) {
    const { error } = await supabase
      .from('ticket_notities')
      .upsert({ ticket_id: id, notitie: tekst, bijgewerkt_op: new Date().toISOString() });
    return error ? error.message : null;
  },

  async verwijderTicket(id) {
    const { data, error } = await supabase.from('support_tickets').delete().eq('id', id).select('id');
    if (error) return error.message;
    // Zonder de verwijderregel in de database gebeurt er niets, zonder foutmelding.
    return data && data.length > 0 ? null : 'Silme henüz açık değil: önce SQL dosyasını çalıştır (Ayarlar sayfası).';
  },

  async kerncijfers() {
    const { data, error } = await supabase.rpc('admin_kerncijfers');
    return error || !data ? null : (data as Record<string, number>);
  },

  async gebruikers() {
    const nieuw = await supabase.rpc('admin_gebruikers_alles');
    if (!nieuw.error) return { rijen: (nieuw.data ?? []) as Gebruiker[], ontbreekt: false, beperkt: false };
    if (!BESTAAT_NIET.includes(nieuw.error.code ?? '')) {
      return { rijen: [], ontbreekt: false, beperkt: false, fout: nieuw.error.message };
    }
    const rijen: Gebruiker[] = [];
    while (rijen.length < 20000) {
      const { data, error } = await supabase.rpc('admin_gebruikers', { p_zoek: null, p_limit: 500, p_offset: rijen.length });
      if (error) return { rijen, ontbreekt: BESTAAT_NIET.includes(error.code ?? ''), beperkt: true, fout: error.message };
      const stuk = (data ?? []) as Partial<Gebruiker>[];
      if (stuk.length === 0) break;
      rijen.push(...stuk.map((g) => ({
        aanmelding: null, ritten_7d: 0, ritten_30d: 0, ritten_auto: 0, km: 0, eerste_rit: null, kosten: 0, laatst_actief: null, ...g,
      }) as Gebruiker));
    }
    return { rijen, ontbreekt: false, beperkt: true };
  },

  async analyse() {
    const { data, error } = await supabase.rpc('admin_analyse');
    return error || !data ? null : (data as Gebruiksanalyse);
  },

  async functie(actie, extra = {}) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { fout: 'niet-ingelogd' };
    let res: Response;
    try {
      res = await fetch(`${SUPABASE_URL}/functions/v1/beheer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON },
        body: JSON.stringify({ actie, ...extra }),
      });
    } catch (_) {
      // Bestaat de functie niet, dan komt er een antwoord zonder CORS-koppen
      // terug en mag de browser het niet lezen. Voor ons is dat hetzelfde.
      return { fout: 'niet-uitgerold' };
    }
    let inhoud: Antwoord | null = null;
    try {
      inhoud = await res.json();
    } catch (_) {
      inhoud = null;
    }
    if (!inhoud || typeof inhoud !== 'object') return { fout: `fout-${res.status}` };
    // Zo antwoordt de edge-runtime zelf als de map met de functie ontbreekt.
    if ('msg' in inhoud && !('fout' in inhoud)) return { fout: 'niet-uitgerold' };
    if (!res.ok && !inhoud.fout) return { ...inhoud, fout: `fout-${res.status}` };
    return inhoud;
  },
};

export async function kiesBron(): Promise<Bron> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    const { maakDemo } = await import('./demo');
    return maakDemo();
  }
  return echt;
}
