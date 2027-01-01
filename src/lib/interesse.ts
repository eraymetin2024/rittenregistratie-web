// Aanvraag van een bedrijf versturen, los van hoe het formulier eruitziet.
// 1. ticket_aanmaken() slaat de aanvraag op, dezelfde functie als het contactformulier in
//    de app. Hij staat daarna in het beheerpaneel, onder Support.
// 2. De serverfunctie bedrijfsaanvraag mailt ons dat er een nieuwe is. Lukt dat niet, dan
//    is de aanvraag toch binnen; de bezoeker hoeft daar niets van te merken.
import { SITE } from '../consts';
import { SUPABASE_URL, SUPABASE_ANON } from './supabase-adres';

export interface Interesse {
  doel: string;
  bedrijf: string;
  naam: string;
  email: string;
  telefoon: string;
  aantal: string;
  telefoons: string;
  wensen: string[];
  toelichting: string;
}

/** 'proef' = niet op het echte domein, er is niets verstuurd. 'dubbel' = er loopt al een bericht van dit adres. */
export type Verzending = 'verstuurd' | 'proef' | 'dubbel' | 'mislukt';

const post = (pad: string, inhoud: object) =>
  fetch(SUPABASE_URL + pad, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify(inhoud),
    // Ook afmaken als de bezoeker de pagina meteen sluit.
    keepalive: true,
  });

export async function stuurInteresse(i: Interesse): Promise<Verzending> {
  if (location.hostname.replace(/^www\./, '') !== new URL(SITE.domein).hostname) return 'proef';
  const of = (s: string) => s || 'niet ingevuld';
  try {
    const r = await post('/rest/v1/rpc/ticket_aanmaken', {
      p_email: i.email,
      p_categorie: 'overig',
      // De serverfunctie herkent een aanvraag aan het begin van dit onderwerp.
      p_onderwerp: `Interesse bedrijfsversie: ${i.bedrijf} (${i.aantal} auto’s)`,
      p_bericht: [
        `Vraag: ${i.doel}`,
        `Bedrijf: ${i.bedrijf}`,
        `Contactpersoon: ${i.naam}`,
        `Telefoonnummer: ${of(i.telefoon)}`,
        `Aantal auto’s: ${i.aantal}`,
        `Telefoons van de rijders: ${of(i.telefoons)}`,
        `Waar heeft het bedrijf wat aan: ${of(i.wensen.join('; '))}`,
        `Toelichting: ${of(i.toelichting)}`,
        'Mag benaderd worden over de bedrijfsversie: ja',
      ].join('\n'),
      p_app_versie: 'website',
      p_platform: 'web',
      p_land: 'NL',
      p_taal: 'nl',
    });
    if (!r.ok) return (await r.text()).includes('ticket_drempel') ? 'dubbel' : 'mislukt';
    const ticket = await r.json().catch(() => null);
    if (typeof ticket === 'string') post('/functions/v1/bedrijfsaanvraag', { ticket }).catch(() => {});
    return 'verstuurd';
  } catch {
    return 'mislukt';
  }
}
