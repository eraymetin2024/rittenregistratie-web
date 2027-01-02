// Alle kennispagina's op één plek, met per pagina de verwante onderwerpen.
// Het blok "Lees verder" onder elk artikel wordt hieruit opgebouwd.

export interface Pagina {
  href: string;
  titel: string;
  tekst: string;
  /** Sleutels van de pagina's die het best aansluiten, in volgorde. */
  verwant: string[];
}

export const PAGINAS: Record<string, Pagina> = {
  jaar: {
    href: '/rittenregistratie-2027/',
    titel: 'Rittenregistratie 2027',
    tekst: 'Op 1 januari goed beginnen: de kilometerstand, de bedragen en een checklist.',
    verwant: ['bijtelling', 'belastingdienst', 'bijhouden', 'vergoeding', 'excel', 'verklaring'],
  },
  bijtelling: {
    href: '/bijtelling-berekenen/',
    titel: 'Bijtelling berekenen 2027',
    tekst: 'Rekenhulp voor de auto van de zaak: benzine, hybride, elektrisch of youngtimer.',
    verwant: ['verklaring', 'jaar', 'belastingdienst', 'eindheffing', 'zzp', 'bijhouden'],
  },
  eindheffing: {
    href: '/pseudo-eindheffing-berekenen/',
    titel: 'Pseudo-eindheffing berekenen',
    tekst: 'Voor werkgevers: de 12% over fossiele auto’s van de zaak in 2027, per maand uitgerekend.',
    verwant: ['bijtelling', 'verklaring', 'jaar', 'belastingdienst', 'software', 'bijhouden'],
  },
  belastingdienst: {
    href: '/rittenregistratie-belastingdienst/',
    titel: 'Rittenregistratie en de Belastingdienst',
    tekst: 'Welke gegevens moeten erin staan, en wanneer is een administratie sluitend?',
    verwant: ['verklaring', 'bijtelling', 'jaar', 'excel', 'bijhouden', 'automatisch'],
  },
  verklaring: {
    href: '/verklaring-geen-privegebruik-auto/',
    titel: 'Verklaring geen privégebruik auto',
    tekst: 'Aanvragen, wijzigen en intrekken, en hoe je de 500 kilometer bewijst.',
    verwant: ['bijtelling', 'belastingdienst', 'jaar', 'bijhouden', 'automatisch', 'excel'],
  },
  vergoeding: {
    href: '/kilometervergoeding/',
    titel: 'Kilometervergoeding 2027',
    tekst: '€ 0,25 per kilometer: voor wie het geldt en wat je moet bijhouden.',
    verwant: ['berekenen', 'jaar', 'zzp', 'bijhouden', 'belastingdienst', 'app'],
  },
  berekenen: {
    href: '/kilometervergoeding-berekenen/',
    titel: 'Kilometervergoeding berekenen',
    tekst: 'Rekenhulp: vul je kilometers in en zie het bedrag per jaar.',
    verwant: ['vergoeding', 'bijhouden', 'zzp', 'app', 'belastingdienst', 'excel'],
  },
  app: {
    href: '/kilometerregistratie-app/',
    titel: 'Kilometerregistratie app',
    tekst: 'Wat een app voor je bijhoudt en waar je op let bij het kiezen.',
    verwant: ['automatisch', 'gratis', 'beste', 'bijhouden', 'software', 'kastje'],
  },
  automatisch: {
    href: '/automatische-rittenregistratie/',
    titel: 'Automatische rittenregistratie',
    tekst: 'Hoe je telefoon een rit herkent, en wat je daarvoor moet instellen.',
    verwant: ['app', 'kastje', 'gratis', 'belastingdienst', 'beste', 'software'],
  },
  gratis: {
    href: '/gratis-rittenregistratie-app/',
    titel: 'Gratis rittenregistratie app',
    tekst: 'Wat je gratis krijgt, en wanneer Premium de moeite waard is.',
    verwant: ['app', 'excel', 'beste', 'automatisch', 'bijhouden', 'belastingdienst'],
  },
  excel: {
    href: '/rittenregistratie-excel/',
    titel: 'Rittenregistratie in Excel',
    tekst: 'Formulier en voorbeeld, en de valkuilen van zelf bijhouden.',
    verwant: ['belastingdienst', 'jaar', 'gratis', 'bijhouden', 'app', 'verklaring'],
  },
  kastje: {
    href: '/rittenregistratie-kastje/',
    titel: 'Rittenregistratie kastje',
    tekst: 'Kastje in de auto of app op je telefoon: de verschillen op een rij.',
    verwant: ['automatisch', 'software', 'app', 'beste', 'belastingdienst', 'gratis'],
  },
  software: {
    href: '/rittenregistratie-software/',
    titel: 'Rittenregistratie software',
    tekst: 'Voor zzp en mkb: waar goede software aan moet voldoen.',
    verwant: ['app', 'kastje', 'beste', 'automatisch', 'zzp', 'excel'],
  },
  bijhouden: {
    href: '/kilometers-bijhouden/',
    titel: 'Kilometers bijhouden',
    tekst: 'Zakelijk, woon-werk en privé uit elkaar houden zonder gedoe.',
    verwant: ['jaar', 'vergoeding', 'app', 'excel', 'belastingdienst', 'berekenen'],
  },
  beste: {
    href: '/beste-rittenregistratie-app/',
    titel: 'Beste rittenregistratie app',
    tekst: 'Zes punten waarop je een rittenapp eerlijk kunt vergelijken.',
    verwant: ['app', 'gratis', 'automatisch', 'kastje', 'software', 'belastingdienst'],
  },
  zzp: {
    href: '/voor-zzp/',
    titel: 'Rittenregistratie voor zzp’ers',
    tekst: 'Auto van de zaak of privéauto: wat je als ondernemer vastlegt.',
    verwant: ['jaar', 'bijtelling', 'vergoeding', 'belastingdienst', 'berekenen', 'bijhouden'],
  },
};

/** De verwante pagina's bij een pad (met of zonder slash aan het eind). */
export function verwant(pad: string, aantal = 6) {
  const schoon = pad.replace(/\/+$/, '') + '/';
  const eigen = Object.values(PAGINAS).find((p) => p.href === schoon);
  const sleutels = eigen ? eigen.verwant : ['belastingdienst', 'app', 'vergoeding', 'verklaring', 'automatisch', 'gratis'];
  return sleutels.slice(0, aantal).map((k) => PAGINAS[k]).filter(Boolean);
}
