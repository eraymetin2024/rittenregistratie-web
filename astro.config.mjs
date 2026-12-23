import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';
import { BEHEER_PAD } from './src/consts.ts';

// https://astro.build/config
export default defineConfig({
  site: 'https://rittenregistratie.app',
  trailingSlash: 'ignore',
  integrations: [
    tailwind(),
    // Het beheerpaneel en de wachtwoordpagina horen niet in de sitemap.
    sitemap({ filter: (page) => !page.includes('/' + BEHEER_PAD) && !page.includes('/wachtwoord') }),
  ],
  build: { inlineStylesheets: 'auto' },
  compressHTML: true,
});
