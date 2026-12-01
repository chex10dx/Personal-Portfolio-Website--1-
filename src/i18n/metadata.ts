import portrait from '../assets/TareqPic.png';
import { portfolioLinks } from '../app/data/career';
import { caseStudies } from '../app/data/caseStudies';
import type { Messages } from './catalogs';
import { defaultLocale, localePath, locales, type Locale } from './routing';

type HeadTag =
  | { name: string; content: string }
  | { property: string; content: string }
  | { rel: 'canonical' | 'manifest'; href: string }
  | { rel: 'alternate'; href: string; hreflang: Locale | 'x-default' };

const names = { en: 'Tariq Yasser', ar: 'طارق يسير' } satisfies Record<Locale, string>;
const transliterations = ['Tarek Yasser', 'Tareq Yasser', 'Tariq Yaseer', 'Tarek Yaseer', 'Tareq Yaseer'];
const previews = {
  en: { locale: 'en_US', file: 'social-en.jpg' },
  ar: { locale: 'ar_SY', file: 'social-ar.jpg' },
} satisfies Record<Locale, { locale: string; file: string }>;

export function configuredOrigin() {
  const configured = import.meta.env.VITE_SITE_URL;
  if (!configured && !import.meta.env.PROD) return '';
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.href !== `${url.origin}/`) {
    throw new Error('VITE_SITE_URL must be an HTTPS origin without a path.');
  }
  return url.origin;
}

export function siteUrls(origin: string) {
  const home = new URL(import.meta.env.BASE_URL, origin).href;
  const pages = Object.fromEntries(locales.map((locale) => [locale, new URL(localePath(locale), origin).href])) as Record<Locale, string>;
  const alternates = [
    ...locales.map((hreflang) => ({ hreflang, href: pages[hreflang] })),
    { hreflang: 'x-default' as const, href: pages[defaultLocale] },
  ];
  return { home, pages, alternates, sitemap: new URL('sitemap.xml', home).href };
}

export function portfolioMetadata(locale: Locale, messages: Messages, origin: string) {
  const { home, pages, alternates } = siteUrls(origin);
  const { title, description, social, imageAlt } = messages.seo;
  const canonical = pages[locale];
  const other = locale === 'en' ? 'ar' : 'en';
  const preview = new URL(previews[locale].file, home).href;
  const image = new URL(portrait, origin).href;
  const person = { '@id': `${home}#person` };
  const website = { '@id': `${home}#website` };
  const page = { '@id': `${canonical}#profile` };
  const projects = caseStudies.map(({ id, technologies }) => ({
    '@id': `${canonical}#${id}`,
    '@type': 'CreativeWork',
    url: `${canonical}#${id}`,
    name: messages.projects.cases[id].title,
    description: messages.projects.cases[id].context,
    inLanguage: locale,
    contributor: person,
    about: technologies.map((name) => ({ '@type': 'Thing', name })),
  }));
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        ...person,
        '@type': 'Person',
        name: names[locale],
        alternateName: [names[other], ...transliterations],
        url: home,
        image,
        jobTitle: messages.common.role,
        description,
        knowsAbout: [
          'C#', 'ASP.NET Core', 'ABP Framework', 'Blazor WebAssembly', 'Entity Framework Core',
          'SQL Server', 'RabbitMQ', 'Redis', messages.stack.skills.distributed.label,
          messages.architecture.items[0].title, messages.leadership.items[3].title,
          messages.projects.cases['financial-remittance'].title,
        ],
        sameAs: [portfolioLinks.linkedIn, portfolioLinks.github],
        worksFor: { '@type': 'Organization', name: messages.career.jobs.dotnet.company },
      },
      {
        ...website,
        '@type': 'WebSite',
        url: home,
        name: names[locale],
        alternateName: names[other],
        inLanguage: locales,
        publisher: person,
      },
      {
        ...page,
        '@type': ['ProfilePage', 'WebPage'],
        url: canonical,
        name: title,
        description,
        inLanguage: locale,
        isPartOf: website,
        mainEntity: person,
        hasPart: projects.map(({ '@id': id }) => ({ '@id': id })),
      },
      ...projects,
    ],
  };
  const tags: HeadTag[] = [
    { name: 'description', content: description },
    { name: 'robots', content: 'index, follow, max-image-preview:large' },
    { property: 'og:type', content: 'profile' },
    { property: 'og:site_name', content: names[locale] },
    { property: 'og:title', content: title },
    { property: 'og:description', content: social },
    { property: 'og:url', content: canonical },
    { property: 'og:locale', content: previews[locale].locale },
    { property: 'og:locale:alternate', content: previews[other].locale },
    { property: 'og:image', content: preview },
    { property: 'og:image:type', content: 'image/jpeg' },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: imageAlt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: social },
    { name: 'twitter:image', content: preview },
    { name: 'twitter:image:alt', content: imageAlt },
    { rel: 'manifest', href: `${import.meta.env.BASE_URL}${locale === 'ar' ? 'site-ar.webmanifest' : 'site.webmanifest'}` },
    { rel: 'canonical', href: canonical },
    ...alternates.map((alternate) => ({ rel: 'alternate' as const, ...alternate })),
  ];
  return { title, tags, structuredData };
}
