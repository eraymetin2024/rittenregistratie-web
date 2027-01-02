// Veelgestelde vragen, op één plek. De FAQ-pagina toont ze allemaal, de
// homepage en de prijzenpagina een selectie. De antwoorden volgen de mails die
// we van gebruikers krijgen: liever hier het hele antwoord dan drie keer mailen.
import { PRIJZEN } from '../consts';

export interface Vraag {
  id: string;
  groep: 'app' | 'betalen' | 'account' | 'belasting' | 'privacy';
  v: string;
  a: string;
}

export const GROEPEN: Record<Vraag['groep'], string> = {
  app: 'De app gebruiken',
  betalen: 'Abonnement, betalen en factuur',
  account: 'Account en inloggen',
  belasting: 'Belastingdienst en bijtelling',
  privacy: 'Privacy en gegevens',
};

export const VRAGEN: Vraag[] = [
  // ---------- De app gebruiken ----------
  {
    id: 'android-iphone',
    groep: 'app',
    v: 'Is de app er voor Android en voor iPhone?',
    a:
      'De app staat in Google Play en werkt op Android-telefoons. Een iPhone-versie is er nog niet. ' +
      'We bouwen eraan, maar brengen hem pas uit als ritten op de iPhone net zo betrouwbaar vanzelf ' +
      'worden vastgelegd als op Android. Een datum noemen we daarom niet.',
  },
  {
    id: 'iphone-waarom',
    groep: 'app',
    v: 'Waarom duurt de iPhone-versie zo lang?',
    a:
      'Een rittenregistratie is pas iets waard als er geen ritten ontbreken. Op de iPhone is dat lastiger ' +
      'dan op Android. iOS sluit apps op de achtergrond af om de accu te sparen en bepaalt zelf wanneer ' +
      'een app weer wakker mag worden. Een rit moet ook dan vanzelf starten, zonder dat jij de app opent. ' +
      'Dat testen we op de weg, rit na rit, en we zijn nog niet tevreden. Daarna moet Apple de app ' +
      'beoordelen, en voor de verkoop in de EU controleert Apple eerst onze bedrijfsgegevens. ' +
      'We leveren liever later dan een app die ritten mist.',
  },
  {
    id: 'automatisch',
    groep: 'app',
    v: 'Hoe werkt het automatisch vastleggen van ritten?',
    a:
      'Je zet de detectie één keer aan. Daarna herkent je telefoon dat je rijdt, via bewegingsherkenning ' +
      'en gps, en legt de rit vast met datum, tijden, adressen en afstand. De app hoeft daarvoor niet ' +
      'open te staan. Koppel je de Bluetooth van je auto, dan start de rit al bij het instappen. ' +
      'Na de rit kies je met één tik zakelijk, woon-werk of privé.',
  },
  {
    id: 'tweede-auto',
    groep: 'app',
    v: 'Hoe voeg ik een tweede auto toe en hoe wissel ik?',
    a:
      'Ga naar Instellingen en tik op Voertuig toevoegen. Vul je het kenteken in, dan haalt ' +
      'de app merk, type, brandstof en APK-datum op bij de RDW. Wisselen doe je in de kop van je ' +
      'rittenlijst: tik op de naam van de auto en kies een andere. Meerdere voertuigen zit in Premium. ' +
      'Geef je elke auto zijn eigen Bluetooth, dan zet de app een rit vanzelf op de juiste auto. ' +
      'Lukte toevoegen eerder niet? Dat is opgelost in versie 1.4.0; werk de app bij via Google Play.',
  },
  {
    id: 'postcode',
    groep: 'app',
    v: 'Staat de postcode in het adres van een rit?',
    a:
      'Ja, vanaf versie 1.4.0 staat de postcode in het vertrek- en aankomstadres van nieuwe ritten, ' +
      'ook in het PDF-rapport en in Excel. Ritten die je eerder reed houden het adres dat toen is ' +
      'vastgelegd. Je kunt het adres van een rit altijd zelf aanpassen.',
  },
  {
    id: 'mist-rit',
    groep: 'app',
    v: 'De app mist ritten of start te laat. Wat kan ik doen?',
    a:
      'Bijna altijd ligt het aan een instelling van de telefoon. Open Instellingen, Achtergrond-detectie: ' +
      'de app controleert daar zelf of locatie op "Altijd toestaan" staat, of batterijbesparing voor de app ' +
      'uit staat en of meldingen aan staan, en zegt wat er nog ontbreekt. Telefoons van Samsung, Xiaomi, ' +
      'Oppo en Huawei sluiten apps extra streng af; zet de app daar op "niet optimaliseren". ' +
      'Een gemiste rit voer je altijd zelf in, met dezelfde gegevens.',
  },
  {
    id: 'beacon',
    groep: 'app',
    v: 'Heb ik een beacon nodig, en kan ik er een bestellen?',
    a:
      'Nee, je hebt hem niet nodig. Op Android werkt het vastleggen goed met de Bluetooth van je auto of ' +
      'met bewegingsherkenning. De beacon is een extra voor auto’s zonder Bluetooth. Op dit moment is ' +
      'hij uitverkocht. Zodra er nieuwe voorraad is, staat hij weer op de beaconpagina. Een beacon van ' +
      'een ander merk die het iBeacon-signaal uitzendt kun je in de app ook koppelen.',
  },
  {
    id: 'offline',
    groep: 'app',
    v: 'Werkt de app zonder internet?',
    a:
      'Ja. Ritten worden op je telefoon vastgelegd, ook zonder verbinding. Het adres bij een rit wordt ' +
      'opgezocht zodra er weer internet is. Heb je een account, dan wordt je administratie daarna ' +
      'bijgewerkt in de back-up.',
  },
  {
    id: 'export',
    groep: 'app',
    v: 'Kan ik exporteren naar Excel en PDF?',
    a:
      'Excel is gratis, altijd, per maand of per jaar. Het PDF-rapport zit in Premium. Met Premium kun je ' +
      'ook een maandrapport laten mailen, naar jezelf of rechtstreeks naar je boekhouder, met PDF en Excel ' +
      'als bijlage.',
  },
  {
    id: 'talen',
    groep: 'app',
    v: 'In welke landen en talen werkt de app?',
    a:
      'De app is gemaakt voor Nederland en werkt daarnaast in veertien andere landen, in negen talen. ' +
      'Je kiest je land bij de start; de app rekent dan met het kilometertarief van dat land en ' +
      'toont de officiële bron erbij.',
  },

  {
    id: 'versie',
    groep: 'app',
    v: 'Hoe krijg ik de nieuwste versie van de app?',
    a:
      'Open Google Play, zoek Rittenregistratie en tik op Bijwerken. Staat automatisch bijwerken aan, dan gebeurt ' +
      'het vanzelf. Een update komt niet bij iedereen op hetzelfde moment aan. Je ritten en je abonnement blijven ' +
      'gewoon staan. Wat er per versie is veranderd, lees je op de pagina Updates.',
  },

  // ---------- Abonnement, betalen en factuur ----------
  {
    id: 'kosten',
    groep: 'betalen',
    v: 'Wat kost de app?',
    a:
      `Beginnen is gratis en dat blijft zo. Premium kost ${PRIJZEN.maand} per maand of ${PRIJZEN.jaar} per jaar; ` +
      `per jaar komt dat neer op ${PRIJZEN.jaarPerMaand} per maand. Dit zijn de prijzen in Google Play voor ` +
      'Nederland, inclusief btw. In andere landen zie je de prijs in je eigen valuta. De prijs staat altijd ' +
      'in de app voordat je iets koopt.',
  },
  {
    id: 'gratis',
    groep: 'betalen',
    v: 'Wat zit er in de gratis versie?',
    a:
      'Onbeperkt zelf ritten invoeren, tien automatisch vastgelegde ritten per maand, de Excel-export, ' +
      'één voertuig en de controle of je administratie compleet is. Zijn de tien automatische ritten op, ' +
      'dan legt de app nieuwe ritten nog wel vast, maar blijven ze vergrendeld tot je Premium neemt; zelf ' +
      'invoeren blijft gratis. Premium voegt onbeperkt automatisch ' +
      'vastleggen toe, het PDF-rapport, het maandrapport per mail, het bijtellingoverzicht, meerdere ' +
      'voertuigen en back-up en synchronisatie met een account.',
  },
  {
    id: 'factuur',
    groep: 'betalen',
    v: 'Krijg ik een factuur voor mijn abonnement?',
    a:
      'Ja, via Google. Je koopt het abonnement in Google Play, en Google stuurt je na de aankoop een ' +
      'bevestiging per e-mail. Een btw-factuur download je zelf: ga naar payments.google.com, log in met ' +
      'het Google-account waarmee je kocht, klik op de transactie en kies onderaan de optie om de ' +
      'belastingfactuur te downloaden. Google vraagt daarbij soms om je adres of je btw-nummer. ' +
      'Die factuur van Google kun je in je boekhouding gebruiken. Wij kunnen zelf geen aparte factuur ' +
      'maken, omdat de betaling en de btw via Google lopen. Zie je de optie niet, mail ons dan, ' +
      'dan zoeken we het met je uit.',
  },
  {
    id: 'zakelijk',
    groep: 'betalen',
    v: 'Kan ik het abonnement op naam van mijn bedrijf zetten?',
    a:
      'Het abonnement hoort bij het Google-account waarmee je koopt. Vul bij het downloaden van de ' +
      'btw-factuur op payments.google.com je bedrijfsnaam, adres en btw-nummer in; die komen dan op de ' +
      'factuur. Wil je voor meerdere medewerkers afnemen, mail ons dan eerst, dan denken we mee.',
  },
  {
    id: 'opzeggen',
    groep: 'betalen',
    v: 'Hoe zeg ik op?',
    a:
      'In Google Play: tik op je profielfoto, Betalingen en abonnementen, Abonnementen, kies ' +
      'Rittenregistratie en tik op Abonnement opzeggen. Je houdt Premium tot het einde van de periode ' +
      'die je al betaald hebt. De app verwijderen zegt het abonnement niet op.',
  },
  {
    id: 'geld-terug',
    groep: 'betalen',
    v: 'Kan ik mijn geld terugkrijgen?',
    a:
      'Binnen 48 uur na de aankoop vraag je terugbetaling aan bij Google Play. Daarna kun je ons mailen; ' +
      'we kijken er dan samen naar. Terugbetalingen lopen altijd via Google, omdat daar ook de betaling ' +
      'is gedaan. Als consument houd je de rechten die de wet je geeft.',
  },
  {
    id: 'premium-weg',
    groep: 'betalen',
    v: 'Ik heb betaald, maar de app toont geen Premium.',
    a:
      'Open het Premium-scherm in de app en tik onderaan op Aankopen herstellen. Controleer ook of je in Google Play bent ' +
      'ingelogd met het account waarmee je kocht. Blijft het hangen, mail ons dan het e-mailadres van ' +
      'dat Google-account en het bestelnummer uit de bevestiging van Google (begint met GPA).',
  },

  // ---------- Account en inloggen ----------
  {
    id: 'wachtwoord',
    groep: 'account',
    v: 'Ik ben mijn wachtwoord vergeten.',
    a:
      'Open Instellingen, Account, en tik op "Wachtwoord vergeten?". Vul je e-mailadres in; je krijgt een ' +
      'mail met een link waarmee je een nieuw wachtwoord kiest. Kijk ook in je spam-map. Deze knop zit ' +
      'in de app vanaf versie 1.4.0; werk de app eerst bij als je hem niet ziet.',
  },
  {
    id: 'inloggen-lukt-niet',
    groep: 'account',
    v: 'Inloggen lukt niet. Wat nu?',
    a:
      'Loop dit even na. Klopt het e-mailadres, zonder spatie erachter? Heb je je adres bevestigd via de ' +
      'mail die je na het aanmelden kreeg? Heb je verbinding met internet? Kies anders "Wachtwoord ' +
      'vergeten?" en stel een nieuw wachtwoord in. Je ritten raak je niet kwijt: ze staan op je telefoon, ' +
      'ook als je niet bent ingelogd. Kom je er niet uit, mail ons dan het adres waarmee je het probeert.',
  },
  {
    id: 'account-nodig',
    groep: 'account',
    v: 'Heb ik een account nodig?',
    a:
      'Nee. De app werkt zonder account; je ritten staan dan alleen op je telefoon. Een account is gratis ' +
      'en nodig voor de back-up, voor synchronisatie tussen toestellen en voor het maandrapport per mail.',
  },
  {
    id: 'nieuwe-telefoon',
    groep: 'account',
    v: 'Ik heb een nieuwe telefoon. Hoe neem ik mijn ritten mee?',
    a:
      'Log op de nieuwe telefoon in met hetzelfde account; je ritten worden dan opgehaald. Gebruik je geen ' +
      'account, maak dan op de oude telefoon een back-upbestand via Instellingen, Back-up maken, en zet ' +
      'dat op de nieuwe telefoon terug. Premium verhuist mee met je Google-account.',
  },
  {
    id: 'verwijderen',
    groep: 'account',
    v: 'Hoe verwijder ik mijn account en gegevens?',
    a:
      'In de app onder Instellingen, Account, Account verwijderen. Daarmee wissen wij je gegevens van onze ' +
      'servers. Lukt het niet in de app, gebruik dan de pagina Account verwijderen op deze website.',
  },

  // ---------- Belastingdienst en bijtelling ----------
  {
    id: 'eisen',
    groep: 'belasting',
    v: 'Kan ik hiermee een rittenregistratie bijhouden volgens de eisen van de Belastingdienst?',
    a:
      'De app legt per rit vast wat de Belastingdienst vraagt: datum, begin- en eindstand van de ' +
      'kilometerteller, vertrek- en aankomstadres, de route als je omrijdt en of de rit zakelijk of privé ' +
      'was. Daarbij horen merk, type en kenteken van de auto en de periode waarin je hem gebruikte. ' +
      'De app controleert ook of de kilometerstanden op elkaar aansluiten. Wij zijn een onafhankelijke ' +
      'app en geen dienst van de Belastingdienst; of jouw administratie wordt geaccepteerd, beoordeelt ' +
      'de Belastingdienst zelf.',
  },
  {
    id: 'hulp-in-app',
    groep: 'app',
    v: 'Hoe meld ik een fout of stel ik een vraag?',
    a:
      'In de app onder Instellingen, Contact & support. Vanaf versie 1.5.0 staat er ook een knop Fout melden naast ' +
      'het belletje boven je ritten, en lees je ons antwoord in de app. Mailen kan altijd, naar hello@raysel.nl.',
  },
  {
    id: '500km',
    groep: 'belasting',
    v: 'Wat is de grens van 500 kilometer privé?',
    a:
      'Rijd je in een auto van de zaak en wil je geen bijtelling, dan moet je kunnen aantonen dat je op ' +
      'jaarbasis niet meer dan 500 kilometer privé rijdt. Dat doe je met een sluitende rittenregistratie. ' +
      'De app telt je privékilometers op en laat zien hoeveel ruimte je nog hebt.',
  },
  {
    id: 'kmvergoeding',
    groep: 'belasting',
    v: 'Hoeveel is de kilometervergoeding in 2027?',
    a:
      'In 2027 is dat € 0,25 per zakelijke kilometer, net als in 2026. In 2024 en 2025 was het € 0,23. Als ondernemer ' +
      'trek je dat bedrag af van je winst voor zakelijke ritten met je privéauto; een werkgever mag ' +
      'hetzelfde bedrag onbelast vergoeden. De app rekent per jaar met het bedrag dat toen gold.',
  },
  {
    id: 'woonwerk',
    groep: 'belasting',
    v: 'Is woon-werkverkeer zakelijk of privé?',
    a:
      'Voor de bijtelling en de inkomstenbelasting telt woon-werkverkeer als zakelijk. Voor de btw telt ' +
      'het juist als privé. Daarom houdt de app woon-werk als aparte soort rit bij, naast zakelijk en ' +
      'privé, zodat je boekhouder beide kanten kan uitrekenen.',
  },
  {
    id: 'bewaren',
    groep: 'belasting',
    v: 'Hoe lang moet ik mijn rittenregistratie bewaren?',
    a:
      'Zeven jaar, net als de rest van je administratie. Maak daarom een account aan voor de back-up, of ' +
      'bewaar aan het eind van elk jaar het Excel-bestand en het PDF-rapport op een veilige plek.',
  },

  // ---------- Privacy en gegevens ----------
  {
    id: 'gegevens',
    groep: 'privacy',
    v: 'Waar staan mijn gegevens en wie kan erbij?',
    a:
      'Je ritten staan op je eigen telefoon. Maak je een account aan, dan staat er ook een kopie op onze ' +
      'servers in de Europese Unie. We tonen geen advertenties in de app en verkopen je gegevens niet. ' +
      'Wat we precies verwerken en met welke partijen, staat in het privacybeleid.',
  },
  {
    id: 'locatie',
    groep: 'privacy',
    v: 'Waarom vraagt de app om mijn locatie, ook op de achtergrond?',
    a:
      'Om een rit vast te leggen terwijl de app dicht is. Zonder die toestemming kan de app niet weten dat ' +
      'je rijdt. Met werktijden bepaal je zelf op welke dagen en uren de detectie aan staat; daarbuiten ' +
      'legt de app niets vast. Zelf ritten invoeren kan altijd, ook zonder locatie.',
  },
];

export const vragenVan = (...ids: string[]): Vraag[] =>
  ids.map((id) => VRAGEN.find((x) => x.id === id)).filter((x): x is Vraag => Boolean(x));

/** Schema.org FAQPage voor een lijst vragen. */
export const faqSchema = (lijst: Vraag[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: lijst.map((x) => ({
    '@type': 'Question',
    name: x.v,
    acceptedAnswer: { '@type': 'Answer', text: x.a },
  })),
});
