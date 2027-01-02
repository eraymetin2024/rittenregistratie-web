// Centrale site-configuratie (merk, navigatie, prijzen, SEO-defaults).

export const SITE = {
  naam: 'Rittenregistratie.app',
  domein: 'https://rittenregistratie.app',
  slogan: 'Rittenregistratie app: automatisch je kilometers bijhouden',
  beschrijving:
    'Rittenregistratie app voor Android die je ritten vanzelf vastlegt, met de gegevens die de ' +
    'Belastingdienst vraagt. Gratis te gebruiken, met Excel-export.',
  email: 'hello@raysel.nl',
  bedrijf: 'Raysel Digital Solutions',
  kvk: '42063011',
  btw: 'NL005467477B07',
  adres: 'Sloestraat 15, 4456 AN Lewedorp',
  // Google Play is live. De iPhone-versie is nog in ontwikkeling: geen datum beloven.
  playUrl: 'https://play.google.com/store/apps/details?id=app.rittenregistratie',
  appStoreUrl: '#',
};

export const NAV = [
  { label: 'Functies', href: '/functies/' },
  { label: 'Hoe het werkt', href: '/hoe-het-werkt/' },
  { label: 'Prijzen', href: '/prijzen/' },
  { label: 'Voor ZZP', href: '/voor-zzp/' },
  { label: 'Voor bedrijven', href: '/voor-bedrijven/' },
  { label: 'Kennisbank', href: '/kennisbank/' },
  { label: 'FAQ', href: '/faq/' },
  { label: 'Updates', href: '/updates/' },
];

// SEO-pillarpagina's (voor interne links in footer + home).
export const TOPICS = [
  { label: 'Rittenregistratie 2027', href: '/rittenregistratie-2027/' },
  { label: 'Gratis rittenregistratie app', href: '/gratis-rittenregistratie-app/' },
  { label: 'Kilometerregistratie app', href: '/kilometerregistratie-app/' },
  { label: 'Rittenregistratie Belastingdienst', href: '/rittenregistratie-belastingdienst/' },
  { label: 'Automatische rittenregistratie', href: '/automatische-rittenregistratie/' },
  { label: 'Rittenregistratie software', href: '/rittenregistratie-software/' },
  { label: 'Rittenregistratie Excel', href: '/rittenregistratie-excel/' },
  { label: 'Rittenregistratie kastje', href: '/rittenregistratie-kastje/' },
  { label: 'Kilometers bijhouden', href: '/kilometers-bijhouden/' },
  { label: 'Kilometervergoeding 2027', href: '/kilometervergoeding/' },
  { label: 'Beste rittenregistratie app', href: '/beste-rittenregistratie-app/' },
  { label: 'Verklaring geen privégebruik auto', href: '/verklaring-geen-privegebruik-auto/' },
  { label: 'Kilometervergoeding berekenen', href: '/kilometervergoeding-berekenen/' },
  { label: 'Bijtelling berekenen', href: '/bijtelling-berekenen/' },
  { label: 'Pseudo-eindheffing berekenen', href: '/pseudo-eindheffing-berekenen/' },
];

// Prijzen zoals ze in Google Play staan voor Nederland. In andere landen toont
// de winkel de prijs in de eigen valuta.
export const PRIJZEN = {
  maand: '€ 4,99',
  jaar: '€ 39,99',
  jaarPerMaand: '€ 3,33',
  beacon: '€ 17,95',
};

// De beacon is uitverkocht. Zet op true zodra er weer voorraad is.
export const BEACON_OP_VOORRAAD = false;

// Onbelaste kilometervergoeding per jaar (bron: Belastingdienst).
export const KM_TARIEF = { 2024: 0.23, 2025: 0.23, 2026: 0.25, 2027: 0.25 } as const;

// De nieuwste versie, voor de aankondiging in de kop van de homepage en op /updates.
//
// Staat de versie voor iedereen in Google Play? Zet dan `live` op true en vul bij
// `datum` de dag in. Verder hoeft er niets: de teksten, de schermafbeeldingen, het
// deelplaatje en het versienummer voor zoekmachines gaan vanzelf mee.
export const RELEASE = {
  versie: '1.5.0',
  maand: 'januari 2027',
  datum: 'januari 2027',
  live: false,
  punten: [
    { titel: 'Ritherkenning vernieuwd', tekst: 'Een rit begint pas als je echt rijdt en sluit nadat je hebt geparkeerd.' },
    { titel: 'Nieuw ontwerp', tekst: 'Een rustiger rittenlijst en je instellingen bij elkaar.' },
    { titel: 'Klaar voor 2027', tekst: 'Bijtelling met de regels van dit jaar, en een plek voor je kilometerstand van 1 januari.' },
    { titel: 'Hulp in de app', tekst: 'Meld een fout of stel een vraag. Het antwoord lees je in de app.' },
  ],
};

// De versie die nu in Google Play te downloaden is.
export const IN_PLAY = RELEASE.live
  ? { versie: RELEASE.versie, datum: RELEASE.datum }
  : { versie: '1.4.0', datum: '21 december 2026' };

// Welke schermafbeeldingen de site toont: wat een bezoeker vandaag kan installeren.
// 'v15' is het ontwerp van versie 1.5.0, 'v14' dat van 1.4.0. Zie Phone.astro.
export const SCHERMEN: 'v14' | 'v15' = RELEASE.live ? 'v15' : 'v14';

// Het adres van het beheerpaneel, zonder schuine strepen. Bewust geen /admin,
// /beheer of /login: daar zoeken scanners als eerste. Nergens naar linken.
// Verander je dit, verander dan ook de location in nginx.conf: die zet de
// koppen die zoekmachines en caches weghouden.
export const BEHEER_PAD = 'kantoor-7h3k';
