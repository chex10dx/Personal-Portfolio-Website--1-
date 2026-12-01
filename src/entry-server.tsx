import { renderToString } from 'react-dom/server';
import arabicBodyFont from '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2?url';
import arabicHeadingFont from '@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-600-normal.woff2?url';
import App from './app/App';
import { LocaleProvider } from './i18n/LocaleProvider';
import { loadMessages } from './i18n/catalogs';
import { configuredOrigin, portfolioMetadata, siteUrls } from './i18n/metadata';
import { defaultLocale, directionOf, locales, type Locale } from './i18n/routing';

export const staticSite = { ...siteUrls(configuredOrigin()), locales, defaultLocale };

export async function renderPortfolio(locale: Locale) {
  const messages = await loadMessages(locale);
  return {
    direction: directionOf(locale),
    fontPreloads: locale === 'ar' ? [arabicBodyFont, arabicHeadingFont] : [],
    metadata: portfolioMetadata(locale, messages, configuredOrigin()),
    markup: renderToString(
      <LocaleProvider initial={{ locale, messages }}>
        <App />
      </LocaleProvider>,
    ),
  };
}
