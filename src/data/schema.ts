// Gestructureerde gegevens (schema.org) op één plek. Elke pagina krijgt één
// samenhangende @graph: dezelfde organisatie, website en app, met vaste @id's.
// Zo is voor een zoekmachine duidelijk dat "Rittenregistratie.app", de app in
// Google Play en Raysel Digital Solutions bij elkaar horen.
//
// Regel: hier staat alleen wat ook echt zo is en wat de bezoeker kan zien. Dus
// geen sterren, beoordelingen of aantallen gebruikers zonder bron.
import { SITE, IN_PLAY } from '../consts';

type Knoop = Record<string, any>;

const ORG_ID = `${SITE.domein}/#organisatie`;
const SITE_ID = `${SITE.domein}/#website`;
const APP_ID = `${SITE.domein}/#app`;

const orgRef = { '@type': 'Organization', '@id': ORG_ID, name: SITE.bedrijf, url: SITE.domein };

const organisatie: Knoop = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: SITE.bedrijf,
  url: SITE.domein,
  logo: { '@type': 'ImageObject', url: `${SITE.domein}/icon-512.png`, width: 512, height: 512 },
  email: SITE.email,
  vatID: SITE.btw,
  identifier: { '@type': 'PropertyValue', propertyID: 'KvK', value: SITE.kvk },
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Sloestraat 15',
    postalCode: '4456 AN',
    addressLocality: 'Lewedorp',
    addressCountry: 'NL',
  },
  brand: { '@type': 'Brand', name: SITE.naam },
};

const website: Knoop = {
  '@type': 'WebSite',
  '@id': SITE_ID,
  name: SITE.naam,
  alternateName: 'Rittenregistratie',
  url: `${SITE.domein}/`,
  inLanguage: 'nl-NL',
  publisher: { '@id': ORG_ID },
};

/** De app zelf. Zet `premium` alleen aan op pagina's waar de prijzen ook te lezen zijn. */
export const appSchema = ({ premium = false, ...extra }: { premium?: boolean } & Knoop = {}): Knoop => {
  const gratis = { '@type': 'Offer', name: 'Gratis versie', price: '0', priceCurrency: 'EUR' };
  const betaald = (name: string, price: string, unitCode: string) => ({
    '@type': 'Offer',
    name,
    price,
    priceCurrency: 'EUR',
    url: `${SITE.domein}/prijzen/`,
    availability: 'https://schema.org/InStock',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price,
      priceCurrency: 'EUR',
      valueAddedTaxIncluded: true,
      referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode },
    },
  });
  return {
    '@type': 'SoftwareApplication',
    '@id': APP_ID,
    name: 'Rittenregistratie',
    alternateName: [SITE.naam, 'Rittenregistratie & Bijtelling'],
    url: `${SITE.domein}/`,
    sameAs: [SITE.playUrl],
    downloadUrl: SITE.playUrl,
    installUrl: SITE.playUrl,
    image: `${SITE.domein}/icon-512.png`,
    description: SITE.beschrijving,
    operatingSystem: 'Android',
    applicationCategory: 'BusinessApplication',
    softwareVersion: IN_PLAY.versie,
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    offers: premium
      ? [gratis, betaald('Premium per jaar', '39.99', 'ANN'), betaald('Premium per maand', '4.99', 'MON')]
      : gratis,
    ...extra,
  };
};

const PAGINA_TYPES = ['WebPage', 'AboutPage', 'ContactPage', 'CollectionPage'];

interface Pagina {
  url: string;
  naam: string;
  beschrijving: string;
  gewijzigd?: string;
}

/** Voegt de losse blokken van een pagina samen tot één graph met de vaste knopen. */
export function maakGraph(blokken: object[], { url, naam, beschrijving, gewijzigd }: Pagina) {
  const paginaId = `${url}#pagina`;
  const knopen = blokken.map((b) => {
    const { '@context': _, ...rest } = b as Knoop;
    return rest as Knoop;
  });
  const vind = (type: string) => knopen.find((k) => k['@type'] === type);

  const artikel = vind('Article');
  const kruimels = vind('BreadcrumbList');
  const vragen = vind('FAQPage');
  const app = vind('SoftwareApplication');

  if (artikel) {
    artikel['@id'] = `${url}#artikel`;
    artikel.author = orgRef;
    artikel.publisher = orgRef;
    artikel.mainEntityOfPage = { '@id': paginaId };
    artikel.isPartOf = { '@id': paginaId };
    artikel.image ??= `${SITE.domein}/og.png`;
  }
  if (kruimels) kruimels['@id'] = `${url}#kruimelpad`;
  if (vragen) {
    vragen['@id'] = `${url}#veelgestelde-vragen`;
    vragen.isPartOf = { '@id': paginaId };
  }

  let pagina = knopen.find((k) => PAGINA_TYPES.includes(k['@type']));
  if (!pagina) {
    pagina = { '@type': 'WebPage' };
    knopen.unshift(pagina);
  }
  pagina['@id'] = paginaId;
  pagina.url = url;
  pagina.name ??= naam;
  pagina.description ??= beschrijving;
  pagina.inLanguage = 'nl-NL';
  pagina.isPartOf = { '@id': SITE_ID };
  pagina.publisher = { '@id': ORG_ID };
  if (artikel?.datePublished) pagina.datePublished ??= artikel.datePublished;
  if (artikel?.dateModified) pagina.dateModified ??= artikel.dateModified;
  if (gewijzigd) pagina.dateModified ??= gewijzigd;
  if (kruimels) pagina.breadcrumb = { '@id': kruimels['@id'] };
  if (app) pagina.about = { '@id': APP_ID };
  if (pagina['@type'] === 'AboutPage') pagina.mainEntity = { '@id': ORG_ID };

  return { '@context': 'https://schema.org', '@graph': [organisatie, website, ...knopen] };
}
