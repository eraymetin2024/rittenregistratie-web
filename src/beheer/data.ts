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
import type { Abonnement, Maandcijfer, RcEvent } from './reken';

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
}

export interface Gebruiker {
  id: string;
  email: string | null;
  aangemaakt_op: string;
  laatst_ingelogd: string | null;
  bevestigd: boolean;
  voertuigen: number;
  ritten: number;
  laatste_rit: string | null;
  tickets: number;
  totaal: number;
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
  bewaarNotitie(id: string, tekst: string): Promise<string | null>;
  verwijderTicket(id: string): Promise<string | null>;
  kerncijfers(): Promise<Record<string, number> | null>;
  gebruikers(zoek: string): Promise<Lijst<Gebruiker>>;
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
    return data && data.length > 0 ? null : 'Verwijderen is nog niet toegestaan: voer eerst de migratie uit.';
  },

  async kerncijfers() {
    const { data, error } = await supabase.rpc('admin_kerncijfers');
    return error || !data ? null : (data as Record<string, number>);
  },

  async gebruikers(zoek) {
    const { data, error } = await supabase.rpc('admin_gebruikers', { p_zoek: zoek || null, p_limit: 300, p_offset: 0 });
    if (error) return { rijen: [], ontbreekt: BESTAAT_NIET.includes(error.code ?? ''), fout: error.message };
    return { rijen: (data ?? []) as Gebruiker[], ontbreekt: false };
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
