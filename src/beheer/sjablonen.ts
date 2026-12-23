// Standaardantwoorden voor supportberichten. Ze zijn een begin: lees ze na en
// pas ze aan op de vraag voor je verstuurt. De feiten hierin moeten kloppen met
// de app en met de site; verandert er iets (prijs, voorraad, iPhone), dan ook hier.
//
// De namen zijn Turks (die leest de beheerder), de teksten Nederlands (die leest
// de klant).

import { PRIJZEN, RELEASE } from '../consts';

export interface Sjabloon {
  id: string;
  naam: string;
  tekst: string;
}

export const SJABLONEN: Sjabloon[] = [
  {
    id: 'factuur',
    naam: 'Fatura veya fiş',
    tekst:
      'Je abonnement loopt via Google Play. Google rekent af en brengt de btw in rekening, daarom komt de factuur van Google en niet van ons.\n\n' +
      'Zo vind je hem: ga naar payments.google.com, log in met het Google-account waarmee je het abonnement afsloot en open Activiteit. Bij elke betaling kun je de btw-factuur downloaden. ' +
      'Direct na elke betaling stuurt Google ook een bevestiging naar het e-mailadres van dat account.\n\n' +
      'Staat de factuur er niet bij? Laat het weten, dan kijken we mee.',
  },
  {
    id: 'tweede-voertuig',
    naam: 'İkinci araç',
    tekst:
      `Meer dan een voertuig hoort bij Premium (${PRIJZEN.maand} per maand of ${PRIJZEN.jaar} per jaar). Met Premium voeg je een voertuig toe via Instellingen, Voertuigen. ` +
      'Daarna wissel je van voertuig door bovenaan het scherm op de naam van het voertuig te tikken.\n\n' +
      `Lukt dat niet, controleer dan of je versie ${RELEASE.versie} of nieuwer hebt (Google Play, Mijn apps). In oudere versies was het tweede voertuig niet goed te kiezen.`,
  },
  {
    id: 'wachtwoord',
    naam: 'Şifremi unuttum',
    tekst:
      'In het inlogscherm van de app staat onder het wachtwoordveld "Wachtwoord vergeten". Vul je e-mailadres in en je krijgt een mail met een link om een nieuw wachtwoord te kiezen. ' +
      'Kijk ook in je map met ongewenste mail als hij er na een paar minuten niet is.\n\n' +
      `Zie je de knop niet, werk de app dan bij naar versie ${RELEASE.versie} of nieuwer.`,
  },
  {
    id: 'inloggen',
    naam: 'Giriş yapamıyor',
    tekst:
      'Vervelend dat inloggen niet lukt. Wil je deze drie dingen nalopen?\n\n' +
      '1. Gebruik hetzelfde e-mailadres als bij het aanmaken van je account, zonder spatie erachter.\n' +
      '2. Tik op "Wachtwoord vergeten" in het inlogscherm en kies een nieuw wachtwoord.\n' +
      `3. Werk de app bij naar versie ${RELEASE.versie} of nieuwer.\n\n` +
      'Je ritten staan op je toestel en blijven bewaard, ook als je even niet kunt inloggen. Lukt het daarna nog niet, stuur dan de melding die je in beeld krijgt.',
  },
  {
    id: 'beacon',
    naam: 'Beacon',
    tekst:
      `De beacon is op dit moment niet op voorraad. Hij kost ${PRIJZEN.beacon} en is los van het abonnement te bestellen zodra hij er weer is; we zetten het dan op de site.\n\n` +
      'De app werkt ook zonder beacon: ritten worden herkend aan de bluetooth-verbinding met je auto of aan de beweging van je telefoon.',
  },
  {
    id: 'iphone',
    naam: 'iPhone',
    tekst:
      'De app is er nu alleen voor Android. Aan de iPhone-versie wordt gewerkt, maar we noemen nog geen datum: ritten betrouwbaar op de achtergrond vastleggen vraagt op de iPhone een andere aanpak en we brengen hem pas uit als dat goed werkt.\n\n' +
      'Op rittenregistratie.app/download/ staat de stand van zaken.',
  },
  {
    id: 'adres',
    naam: 'Adres veya posta kodu',
    tekst:
      `Vanaf versie ${RELEASE.versie} staat de postcode bij het vertrek- en aankomstadres van nieuwe ritten. Werk de app bij via Google Play als je die versie nog niet hebt. ` +
      'Een adres van een bestaande rit pas je aan door de rit te openen en op het adres te tikken.',
  },
  {
    id: 'opzeggen',
    naam: 'İptal veya para iadesi',
    tekst:
      'Opzeggen doe je in Google Play: tik op je profielfoto, dan Betalingen en abonnementen, Abonnementen, Rittenregistratie, Abonnement opzeggen. Premium blijft werken tot het einde van de betaalde periode.\n\n' +
      'Geld terug loopt via Google, want daar is betaald. Binnen 48 uur na de aankoop vraag je het aan in Google Play: play.google.com, Bestelgeschiedenis, de betaling kiezen en "Een probleem melden". Is het langer geleden, laat ons dan de datum van de betaling weten, dan kijken we er samen naar.',
  },
  {
    id: 'bedankt',
    naam: 'Öneri için teşekkür',
    tekst:
      'Dank voor je bericht en het meedenken. We hebben je idee genoteerd voor een volgende versie. Een datum kunnen we niet beloven, maar we lezen alles en dit soort berichten bepaalt wat we als eerste oppakken.',
  },
];
