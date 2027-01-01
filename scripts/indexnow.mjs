// Meldt alle adressen uit de live sitemap aan bij IndexNow (Bing en andere
// deelnemers, niet Google). Draaien ná een publicatie: npm run indexnow
// De sleutel is volgens het protocol openbaar: hij staat ook als bestand op de site.
const SLEUTEL = 'b259de6509d9eaf08e408a6a7d77faa7';
const HOST = 'rittenregistratie.app';

const haal = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} gaf ${r.status}`);
  return r.text();
};

if ((await haal(`https://${HOST}/${SLEUTEL}.txt`)).trim() !== SLEUTEL) throw new Error('Sleutelbestand klopt niet');
const xml = await haal(`https://${HOST}/sitemap-0.xml`);
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const r = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: SLEUTEL, keyLocation: `https://${HOST}/${SLEUTEL}.txt`, urlList }),
});
console.log(`${urlList.length} adressen gemeld, antwoord ${r.status}`);
if (!r.ok) process.exit(1);
