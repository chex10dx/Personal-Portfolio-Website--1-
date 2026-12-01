import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'parse5';
import { SaxesParser } from 'saxes';
import { loadEnv } from 'vite';

const dist = path.resolve('dist');
const origin = new URL(loadEnv('production', process.cwd(), 'VITE_').VITE_SITE_URL).origin;
const canonical = { en: `${origin}/en/`, ar: `${origin}/ar/` };
const alternates = { ...canonical, 'x-default': canonical.en };
const documents = new Map();
const references = new Set();
const linkedFiles = new Set();
const errors = [];
const live = process.argv.includes('--live');
const pageCopy = new Map();

function elements(node) {
  return [node, ...(node.childNodes ?? []).flatMap(elements)];
}

function attrs(node) {
  return Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
}

function content(node) {
  return elements(node).filter(({ nodeName }) => nodeName === '#text').map(({ value }) => value).join('').trim();
}

function unique(items, label) {
  assert.equal(items.length, 1, `Expected exactly one ${label}`);
  return items[0];
}

function reference(value, from) {
  if (!value) return;
  const url = new URL(value, from);
  if (url.origin === origin) references.add(url.href);
}

async function check(label, run) {
  try {
    await run();
  } catch (error) {
    errors.push(`${label}: ${error.message}`);
  }
}

for (const [route, locale] of [['/', 'en'], ['/en/', 'en'], ['/ar/', 'ar']]) {
  await check(route, async () => {
    const url = origin + route;
    const source = await readFile(path.join(dist, route, 'index.html'), 'utf8');
    const doc = elements(parse(source));
    const html = doc.find(({ tagName }) => tagName === 'html');
    const head = elements(doc.find(({ tagName }) => tagName === 'head'));
    const body = elements(doc.find(({ tagName }) => tagName === 'body'));
    const select = (name, filters = {}) => head.filter((node) =>
      node.tagName === name && Object.entries(filters).every(([key, value]) => attrs(node)[key] === value),
    );
    const meta = (key, name) => attrs(unique(select('meta', { [key]: name }), name)).content;
    const title = content(unique(select('title'), 'title'));
    const description = meta('name', 'description');
    pageCopy.set(route, { title, description });
    const ids = body.filter((node) => node.attrs && attrs(node).id).map((node) => attrs(node).id);
    documents.set(url, new Set(ids));
    for (const node of doc.filter((item) => item.attrs)) {
      const { href, src, alt } = attrs(node);
      if (node.tagName === 'img') assert.ok(alt?.trim(), 'Image requires localized alternative text');
      if (node.tagName === 'a') assert.ok(href, 'Anchor needs a destination');
      if (src) assert.equal(new URL(src, url).origin, origin, 'Rendered resources must use the production origin');
      if (node.tagName === 'link' && ['icon', 'apple-touch-icon', 'preload', 'stylesheet', 'manifest'].includes(attrs(node).rel)) {
        assert.equal(new URL(href, url).origin, origin, 'Head resources must use the production origin');
      }
      if (node.tagName !== 'use') {
        reference(href, url);
        reference(src, url);
      }
    }

    assert.deepEqual(attrs(html), { lang: locale, dir: locale === 'ar' ? 'rtl' : 'ltr' });
    assert.equal(new Set(ids).size, ids.length, 'Duplicate body IDs');
    const main = unique(body.filter(({ tagName }) => tagName === 'main'), 'main landmark');
    assert.ok(content(unique(elements(main).filter(({ tagName }) => tagName === 'h1'), 'main heading')));
    const root = body.find((node) => node.attrs && attrs(node).id === 'root');
    assert.equal(attrs(root)['data-locale'], locale, 'Expected a prerendered React root');
    const text = content(main);
    assert.ok(text.includes(locale === 'en' ? 'Tariq Yasser' : 'طارق يسير'), 'Missing visible profile identity');
    for (const id of ['about', 'skills', 'projects', 'experience', 'contact']) {
      const section = body.find((node) => node.attrs && attrs(node).id === id);
      assert.ok(section && content(section).length > (id === 'contact' ? 20 : 100), `Section ${id} is missing static copy`);
    }
    const headings = elements(main).filter(({ tagName }) => /^h[1-6]$/.test(tagName ?? ''));
    for (const [index, heading] of headings.entries()) {
      assert.ok(!index || Number(heading.tagName[1]) <= Number(headings[index - 1].tagName[1]) + 1, 'Heading levels skip a level');
    }

    assert.ok(title.length >= 20 && title.length <= 70, 'Unexpected title length');
    assert.ok(description.length >= 70 && description.length <= 180, 'Unexpected description length');
    assert.equal(select('meta', { name: 'keywords' }).length, 0, 'Obsolete keywords tag');
    assert.ok(meta('name', 'robots').split(/,\s*/).includes('index'));
    for (const tag of select('meta')) {
      const { name, content: value } = attrs(tag);
      if (/^(robots|googlebot|bingbot)$/i.test(name ?? '')) {
        assert.doesNotMatch(value, /\b(noindex|nofollow|none)\b/i);
      }
    }
    assert.equal(attrs(unique(select('link', { rel: 'canonical' }), 'canonical')).href, canonical[locale]);
    const languageLinks = select('link', { rel: 'alternate' }).map(attrs);
    assert.equal(languageLinks.length, Object.keys(alternates).length);
    assert.deepEqual(Object.fromEntries(languageLinks.map(({ hreflang, href }) => [hreflang, href])), alternates);
    assert.equal(meta('property', 'og:title'), title);
    assert.equal(meta('name', 'twitter:title'), title);
    assert.equal(meta('property', 'og:type'), 'profile');
    assert.equal(meta('property', 'og:url'), canonical[locale]);
    assert.equal(meta('property', 'og:locale'), locale === 'en' ? 'en_US' : 'ar_SY');
    assert.equal(meta('property', 'og:locale:alternate'), locale === 'en' ? 'ar_SY' : 'en_US');
    assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
    assert.ok(meta('property', 'og:description'));
    assert.equal(meta('name', 'twitter:description'), meta('property', 'og:description'));
    assert.ok(meta('property', 'og:image:alt'));
    assert.equal(meta('name', 'twitter:image:alt'), meta('property', 'og:image:alt'));
    assert.equal(meta('property', 'og:image:type'), 'image/jpeg');
    const preview = meta('property', 'og:image');
    assert.equal(preview, `${origin}/social-${locale}.jpg`);
    assert.equal(meta('name', 'twitter:image'), preview);
    reference(preview, url);
    const jpeg = await readFile(path.join(dist, `social-${locale}.jpg`));
    assert.equal(jpeg.readUInt16BE(0), 0xffd8, 'Preview must be JPEG');
    let dimensions;
    for (let offset = 2; offset + 8 < jpeg.length && jpeg[offset] === 0xff;) {
      if ([0xc0, 0xc1, 0xc2].includes(jpeg[offset + 1])) {
        dimensions = [jpeg.readUInt16BE(offset + 7), jpeg.readUInt16BE(offset + 5)];
        break;
      }
      offset += 2 + jpeg.readUInt16BE(offset + 2);
    }
    assert.deepEqual(dimensions, [1200, 630]);
    assert.equal(meta('property', 'og:image:width'), '1200');
    assert.equal(meta('property', 'og:image:height'), '630');

    const graph = JSON.parse(content(unique(select('script', { type: 'application/ld+json' }), 'JSON-LD')));
    assert.equal(graph['@context'], 'https://schema.org');
    const nodes = graph['@graph'];
    const byId = new Map(nodes.map((node) => [node['@id'], node]));
    assert.equal(byId.size, nodes.length, 'Duplicate graph IDs');
    const entity = (type) => unique(nodes.filter((node) => [node['@type']].flat().includes(type)), type);
    const person = entity('Person');
    const site = entity('WebSite');
    const profile = entity('ProfilePage');
    assert.equal(entity('WebPage'), profile);
    assert.equal(person['@id'], `${origin}/#person`);
    assert.equal(person.url, `${origin}/`);
    assert.equal(person.name, locale === 'en' ? 'Tariq Yasser' : 'طارق يسير');
    assert.ok(person.alternateName.includes(locale === 'en' ? 'طارق يسير' : 'Tariq Yasser'));
    assert.ok(person.jobTitle && person.knowsAbout.length && person.description === description);
    assert.equal(person.worksFor['@type'], 'Organization');
    assert.ok(person.worksFor.name);
    assert.ok(person.sameAs.some((value) => new URL(value).hostname === 'www.linkedin.com'));
    assert.ok(person.sameAs.some((value) => new URL(value).hostname === 'github.com'));
    for (const value of person.sameAs) assert.ok(doc.some((node) => node.tagName === 'a' && attrs(node).href === value));
    assert.equal(new URL(person.image).origin, origin);
    assert.ok(doc.some((node) => node.tagName === 'img' && new URL(attrs(node).src, url).href === person.image));
    assert.equal(site['@id'], `${origin}/#website`);
    assert.equal(site.url, person.url);
    assert.equal(site.publisher['@id'], person['@id']);
    assert.equal(profile['@id'], `${canonical[locale]}#profile`);
    assert.equal(profile.url, canonical[locale]);
    assert.equal(profile.mainEntity['@id'], person['@id']);
    assert.equal(profile.isPartOf['@id'], site['@id']);
    assert.equal(profile.inLanguage, locale);
    const articles = body.filter((node) => node.tagName === 'article' && attrs(node).id);
    assert.ok(articles.length > 0);
    assert.equal(profile.hasPart.length, articles.length);
    for (const { '@id': id } of profile.hasPart) {
      const project = byId.get(id);
      assert.equal(project['@type'], 'CreativeWork');
      assert.equal(project.url, id);
      assert.equal(project.contributor['@id'], person['@id']);
      assert.equal(project.inLanguage, locale);
      assert.ok(project.name && project.description);
      reference(project.url, url);
    }
    console.log(`SEO HTML and JSON-LD validated for ${route} (${Buffer.byteLength(source)} bytes)`);
  });
}

await check('localized metadata', () => {
  const english = pageCopy.get('/en/');
  const arabic = pageCopy.get('/ar/');
  assert.deepEqual(pageCopy.get('/'), english);
  assert.notEqual(english.title, arabic.title);
  assert.notEqual(english.description, arabic.description);
});

await check('sitemap.xml', async () => {
  const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
  const parser = new SaxesParser({ xmlns: true });
  const entries = [];
  const stack = [];
  for (const event of ['doctype', 'error']) parser.on(event, () => assert.fail('Invalid sitemap XML'));
  parser.on('opentag', (node) => {
    stack.push(node.local);
    if (node.local === 'link') {
      assert.deepEqual(stack, ['urlset', 'url', 'link']);
      assert.equal(node.uri, 'http://www.w3.org/1999/xhtml');
      assert.equal(node.attributes.rel.value, 'alternate');
      const { hreflang, href } = node.attributes;
      const entry = entries.at(-1);
      assert.ok(!Object.hasOwn(entry.alternates, hreflang.value));
      entry.alternates[hreflang.value] = href.value;
    } else {
      assert.equal(node.uri, 'http://www.sitemaps.org/schemas/sitemap/0.9');
      assert.deepEqual(stack, ['urlset', 'url', 'loc'].slice(0, stack.length));
      if (node.local === 'url') entries.push({ loc: '', alternates: {} });
    }
  });
  parser.on('text', (value) => {
    if (stack.at(-1) === 'loc') entries.at(-1).loc += value.trim();
  });
  parser.on('closetag', () => stack.pop());
  parser.write(sitemap).close();
  assert.deepEqual(entries.map(({ loc }) => loc).sort(), Object.values(canonical).sort());
  for (const entry of entries) assert.deepEqual(entry.alternates, alternates);
});

await check('robots.txt', async () => {
  const robots = await readFile(path.join(dist, 'robots.txt'), 'utf8');
  assert.deepEqual(robots.split(/\r?\n/).map((line) => line.split('#')[0].trim()).filter(Boolean), [
    'User-agent: *', 'Allow: /', `Sitemap: ${origin}/sitemap.xml`,
  ]);
});

await check('built asset dependencies', async () => {
  for (const name of await readdir(path.join(dist, 'assets'))) {
    if (!/\.(js|css)$/.test(name)) continue;
    const url = `${origin}/assets/${name}`;
    const code = await readFile(path.join(dist, 'assets', name), 'utf8');
    const pattern = name.endsWith('.css')
      ? /url\(\s*["']?([^\s"')]+)["']?\s*\)/g
      : /["']((?:\.\/|\/assets\/)[^"'\s]+\.(?:js|css|png|jpe?g|woff2?))["']/g;
    for (const [, value] of code.matchAll(pattern)) reference(value, url);
  }
  for (const name of ['site.webmanifest', 'site-ar.webmanifest']) {
    const manifest = JSON.parse(await readFile(path.join(dist, name), 'utf8'));
    reference(manifest.start_url, `${origin}/${name}`);
    for (const icon of manifest.icons) reference(icon.src, `${origin}/${name}`);
  }
});

for (const value of references) {
  await check(value, async () => {
    const url = new URL(value);
    const pathname = decodeURIComponent(url.pathname);
    const filename = path.resolve(dist, `.${pathname}${pathname.endsWith('/') ? 'index.html' : ''}`);
    assert.ok(filename.startsWith(dist + path.sep), 'Asset path escapes dist');
    assert.ok((await stat(filename)).isFile(), 'Destination is not a file');
    if (url.hash) assert.ok(documents.get(url.origin + url.pathname)?.has(decodeURIComponent(url.hash.slice(1))), 'Missing target ID');
    linkedFiles.add(url.origin + url.pathname);
  });
}
console.log(`Validated ${references.size} internal references across ${linkedFiles.size} paths.`);

if (live && !errors.length) {
  for (const value of [...new Set([...documents.keys(), ...linkedFiles, `${origin}/robots.txt`, `${origin}/sitemap.xml`])]) {
    await check(value, async () => {
      const response = await fetch(value, { signal: AbortSignal.timeout(15000), redirect: 'manual' });
      assert.ok(response.ok, `HTTP ${response.status}`);
      assert.doesNotMatch(response.headers.get('x-robots-tag') ?? '', /\b(noindex|nofollow|none)\b/i);
      const { pathname } = new URL(value);
      const filename = path.join(dist, pathname, pathname.endsWith('/') ? 'index.html' : '');
      const local = await readFile(filename);
      assert.ok(local.equals(Buffer.from(await response.arrayBuffer())), 'Hosted bytes differ from the validated build');
    });
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`SEO validation passed${live ? ' for the build and hosted files' : ' for the production build'}.`);
}
