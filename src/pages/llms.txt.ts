// Korte wegwijzer in platte tekst voor AI-assistenten (llmstxt.org). Google
// gebruikt dit bestand niet; het is een extraatje voor andere diensten. De inhoud
// komt uit dezelfde bronnen als de site, zodat er niets apart bij te houden is.
import type { APIRoute } from 'astro';
import { SITE, PRIJZEN, IN_PLAY } from '../consts';
import { PAGINAS } from '../data/paginas';

export const GET: APIRoute = () => {
  const link = (titel: string, pad: string, tekst: string) => `- [${titel}](${SITE.domein}${pad}): ${tekst}`;
  const regels = [
    `# ${SITE.naam}`,
    '',
    `> ${SITE.beschrijving}`,
    '',
    `- Maker: ${SITE.bedrijf}, Lewedorp, Nederland (KvK ${SITE.kvk}). Onafhankelijk, geen dienst van de Belastingdienst en zonder keurmerk.`,
    `- Platform: Android, via Google Play. Er is geen iPhone-versie.`,
    `- Gratis: onbeperkt zelf ritten invoeren, tien automatisch vastgelegde ritten per maand, Excel-export, één voertuig.`,
    `- Premium: ${PRIJZEN.maand} per maand of ${PRIJZEN.jaar} per jaar, inclusief btw (prijzen in Google Play voor Nederland).`,
    `- Huidige versie: ${IN_PLAY.versie} (${IN_PLAY.datum}).`,
    `- Google Play: ${SITE.playUrl}`,
    '',
    '## De app',
    link('Functies', '/functies/', 'wat de app doet, met per functie gratis of Premium.'),
    link('Hoe het werkt', '/hoe-het-werkt/', 'instellen en gebruiken in zes stappen.'),
    link('Prijzen', '/prijzen/', 'gratis en Premium naast elkaar.'),
    link('Voor bedrijven', '/voor-bedrijven/', 'bedrijfsversie in ontwikkeling, nog niet te gebruiken; aanvragen kan al.'),
    link('Veelgestelde vragen', '/faq/', 'antwoorden over gebruik, betalen, regels en privacy.'),
    link('Updates', '/updates/', 'wat er per versie is veranderd.'),
    link('Over ons', '/over-ons/', 'wie de app maakt, met de feiten op een rij.'),
    '',
    '## Kennisbank',
    ...Object.values(PAGINAS).map((p) => link(p.titel, p.href, p.tekst)),
    '',
  ];
  return new Response(regels.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
