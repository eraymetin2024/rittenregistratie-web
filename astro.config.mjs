import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';
import { BEHEER_PAD } from './src/consts.ts';

// Pagina's met noindex horen niet in de sitemap, net als het beheerpaneel.
const NIET = ['/' + BEHEER_PAD, '/wachtwoord', '/privacy', '/voorwaarden', '/account-verwijderen'];

// De lastmod in de sitemap is de dateModified van de pagina zelf. Pagina's zonder
// datum krijgen er geen: een verzonnen datum maakt ook de echte ongeloofwaardig.
const gewijzigd = (url) => {
  const naam = new URL(url).pathname.replace(/^\/|\/$/g, '') || 'index';
  const bestand = new URL(`./src/pages/${naam}.astro`, import.meta.url);
  if (!existsSync(bestand)) return undefined;
  return readFileSync(bestand, 'utf8').match(/(?:dateModified: '|gewijzigd=")(\d{4}-\d{2}-\d{2})/)?.[1];
};

// https://astro.build/config
export default defineConfig({
  site: 'https://rittenregistratie.app',
  trailingSlash: 'ignore',
  integrations: [
    tailwind(),
    sitemap({
      filter: (page) => !NIET.some((pad) => page.includes(pad)),
      serialize: (item) => {
        const datum = gewijzigd(item.url);
        return datum ? { ...item, lastmod: new Date(datum).toISOString() } : item;
      },
    }),
  ],
  build: { inlineStylesheets: 'auto' },
  compressHTML: true,
});
