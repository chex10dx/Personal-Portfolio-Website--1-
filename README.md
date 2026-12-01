
  # Personal Portfolio Website

  This is a code bundle for Personal Portfolio Website. The original project is available at https://www.figma.com/design/0LI8rsSbqergOg29pNRaUb/Personal-Portfolio-Website.

  ## Running the code

  Run `npm ci` to install the dependencies.

  Run `npm run dev` to start the development server.

## Languages and deployment

The production build targets the custom domain `https://tariq.is-a.dev/` at
the host root. Run `npm run build` and `npm run preview` to inspect the static
output at `http://localhost:4173/`. The `/en/` and `/ar/` routes have their
own static HTML, canonicals, and reciprocal language links. The root serves
English by default and points its canonical URL to `/en/`, which also serves
as the `x-default` alternate. The `.env.production` origin supplies the
public URLs used in metadata, structured data, and the sitemap.

In GitHub, set **Settings → Pages → Build and deployment → Source** to
**GitHub Actions** and **Custom domain** to **tariq.is-a.dev**. The Pages workflow
installs the locked dependencies, type-checks, builds, validates the SEO output,
and publishes the complete `dist` directory on pushes to `main`. It can also
run manually against `main` from the **Actions** tab.
[GitHub Pages custom domain documentation](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)

Run `npm run typecheck` and `npm run validate:seo` locally after building.
To compare the deployed responses against the matching build files, run
`npm run validate:seo -- --live` from the checkout containing that deployment's
`dist` artifact.

## Search Console

1. Add `tariq.is-a.dev` as a Domain property and verify it using the DNS record
   Google supplies. A URL-prefix property for `https://tariq.is-a.dev/` with
   Google's verification file is available when DNS verification is unavailable.
   [Ownership verification](https://support.google.com/webmasters/answer/9008080)
2. After deployment, submit `https://tariq.is-a.dev/sitemap.xml` through **Sitemaps**.
   Use **URL Inspection** to live-test the English and Arabic canonical URLs,
   then request indexing. [Sitemaps](https://support.google.com/webmasters/answer/7451001)
   [URL Inspection](https://support.google.com/webmasters/answer/12482179)
3. Add the custom domain to Bing Webmaster Tools and submit the same sitemap.
   [Bing Webmaster support](https://www.bing.com/webmasters/help/webmaster-support-24ab5ebf)

Localized copy is in `src/i18n/messages/en.json` and `src/i18n/messages/ar.json`. Both
catalogs use the same keys. Section IDs, contact links, dates, project
identifiers, and graph connections are shared across locales. Each resume is
served from its corresponding PDF in `public/`.
