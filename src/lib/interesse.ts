// Interesse voor de bedrijfsversie versturen, los van hoe het formulier eruitziet.
// Maakt een bericht aan met ticket_aanmaken(), dezelfde functie als het contactformulier
// in de app. Het staat daarna in het beheerpaneel, onder Support.
import { SITE } from '../consts';
import { SUPABASE_URL, SUPABASE_ANON } from './supabase-adres';

export interface Interesse {
  bedrijf: string;
  email: string;
  aantal: string;
  wensen: string[];
  toelichting: string;
}

/** 'proef' = niet op het echte domein, er is niets verstuurd. 'dubbel' = er loopt al een bericht van dit adres. */
export type Verzending = 'verstuurd' | 'proef' | 'dubbel' | 'mislukt';

export async function stuurInteresse(i: Interesse): Promise<Verzending> {
  if (location.hostname.replace(/^www\./, '') !== new URL(SITE.domein).hostname) return 'proef';
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/ticket_aanmaken', {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_email: i.email,
        p_categorie: 'overig',
        p_onderwerp: `Interesse bedrijfsversie: ${i.bedrijf} (${i.aantal} auto’s)`,
        p_bericht: [
          `Bedrijf: ${i.bedrijf}`,
          `Aantal auto’s: ${i.aantal}`,
          `Waar heeft het bedrijf wat aan: ${i.wensen.length ? i.wensen.join('; ') : 'niet ingevuld'}`,
          `Toelichting: ${i.toelichting || 'niet ingevuld'}`,
          'Mag gemaild worden over de bedrijfsversie: ja',
        ].join('\n'),
        p_app_versie: 'website',
        p_platform: 'web',
        p_land: 'NL',
        p_taal: 'nl',
      }),
    });
    if (r.ok) return 'verstuurd';
    return (await r.text()).includes('ticket_drempel') ? 'dubbel' : 'mislukt';
  } catch {
    return 'mislukt';
  }
}
