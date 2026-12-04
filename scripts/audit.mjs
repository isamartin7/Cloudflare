import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = join(root, 'public');
const languages = ['es', 'en', 'x-default'];
const issues = new Set();
const report = (file, message) => issues.add(`${relative(root, file)}: ${message}`);
const read = (file) => readFileSync(file, 'utf8');

function listFiles(directory, ignoredFolders = new Set()) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isFile()) files.push(file);
    if (entry.isDirectory() && !ignoredFolders.has(entry.name)) {
      files.push(...listFiles(file, ignoredFolders));
    }
    if (entry.isSymbolicLink() && file.startsWith(`${publicRoot}${sep}`)) {
      report(file, 'public content must be a regular file');
    }
  }
  return files;
}

const entities = {
  amp: '&', apos: "'", quot: '"', lt: '<', gt: '>',
  colon: ':', sol: '/', period: '.', Tab: '\t', NewLine: '\n',
};

function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[\w]+);/gi, (whole, entity) => {
    if (!entity.startsWith('#')) return Object.hasOwn(entities, entity) ? entities[entity] : whole;
    const hex = entity.at(1).toLowerCase() === 'x';
    const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
  });
}

function attributes(markup) {
  const values = Object.create(null);
  const pattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const [, name, double, single, unquoted] of markup.matchAll(pattern)) {
    values[name.toLowerCase()] ??= decodeEntities(double ?? single ?? unquoted ?? '');
  }
  return values;
}

// Read static markup without confusing quoted attributes or script text with tags.
function elements(markup) {
  const tags = [];
  const opening = /<!--[\s\S]*?-->|<([a-z][\w:-]*)\b((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi;
  for (let match; (match = opening.exec(markup));) {
    if (!match[1]) continue;
    const name = match[1].toLowerCase();
    const tag = { name, attrs: attributes(match[2]) };
    if (['script', 'style', 'title', 'textarea'].includes(name)) {
      const closing = new RegExp(`</${name}\\s*>`, 'gi');
      tag.bodyStart = closing.lastIndex = opening.lastIndex;
      const end = closing.exec(markup);
      tag.bodyEnd = end?.index ?? markup.length;
      tag.body = markup.slice(tag.bodyStart, tag.bodyEnd);
      opening.lastIndex = end ? closing.lastIndex : markup.length;
    }
    tags.push(tag);
  }
  return tags;
}

function readConfig() {
  const configFile = join(publicRoot, 'config/site.json');
  const config = JSON.parse(read(configFile));
  const base = new URL(config.baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.origin !== config.baseUrl) {
    throw new Error('public/config/site.json requires a bare HTTP(S) origin in baseUrl');
  }
  const affiliateUrls = new Set();

  function collect(value) {
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password) {
        report(configFile, 'invalid affiliate link');
      } else {
        affiliateUrls.add(url.href);
      }
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(collect);
    }
  }

  if (config.affiliates?.enabled === true) collect(config.affiliates);
  return { base, affiliateUrls };
}

function allowed(url, { base, affiliateUrls }, allowAffiliate) {
  return !url.username && !url.password &&
    (url.origin === base.origin || (allowAffiliate && affiliateUrls.has(url.href)));
}

function checkAddresses(source, file, config) {
  const text = decodeEntities(source).replaceAll('\\/', '/');
  const pattern = /(?:https?:\/\/|(?<=["'`])\/\/)[^\s<>"'`(){}\\]+/gi;
  for (const [address] of text.matchAll(pattern)) {
    const url = URL.parse(address, config.base);
    if (!url || !allowed(url, config, true)) report(file, 'unapproved HTTP(S) address');
  }
}

function inspectHtml(file, config) {
  const markup = read(file);
  const tags = elements(markup);
  const isErrorPage = basename(file) === '404.html';
  const noindex = tags.some(({ name, attrs }) => name === 'meta' &&
    attrs.name?.toLowerCase() === 'robots' &&
    attrs.content?.toLowerCase().split(/[\s,]+/).includes('noindex'));
  const indexable = !isErrorPage && !noindex;
  const title = tags.filter(({ name }) => name === 'title');
  const description = tags.filter(({ name, attrs }) =>
    name === 'meta' && attrs.name?.toLowerCase() === 'description');
  const html = tags.filter(({ name }) => name === 'html');
  const lang = html[0]?.attrs.lang;
  const canonical = tags.filter(({ name, attrs }) => name === 'link' && attrs.rel === 'canonical');
  const alternates = tags.filter(({ name, attrs }) =>
    name === 'link' && attrs.rel === 'alternate' && attrs.hreflang);
  const ids = new Set(tags.map(({ attrs }) => attrs.id).filter(Boolean));
  const hreflang = indexable || alternates.length ? alternateMap(alternates, file) : new Map();
  const titleText = decodeEntities(title[0]?.body ?? '').trim();
  const descriptionText = description[0]?.attrs.content?.trim();

  if (title.length !== 1 || !titleText) report(file, 'expected one nonempty title');
  if (description.length !== 1 || !descriptionText) {
    report(file, 'expected one nonempty meta description');
  }
  if (html.length !== 1 || !['es', 'en'].includes(lang)) report(file, 'expected HTML lang es or en');
  if (tags.filter(({ name }) => name === 'h1').length !== 1) report(file, 'expected one h1');
  if (canonical.length !== 1 || !canonical[0].attrs.href) report(file, 'expected one canonical URL');
  if (isErrorPage && !noindex) report(file, 'expected robots noindex on the 404 page');
  if (tags.some(({ attrs }) => Object.hasOwn(attrs, 'hreflang') &&
      (isErrorPage || is404Url(attrs.href, config)))) {
    report(file, '404 pages cannot use or appear in hreflang links');
  }

  // A JSON-LD vocabulary identifier does not initiate a network request.
  let addressSource = markup;
  for (const { name, attrs, body, bodyStart, bodyEnd } of tags.toReversed()) {
    if (name === 'style') report(file, 'inline style element');
    if (Object.keys(attrs).some((key) => /^(?:style|srcdoc|on[a-z]+)$/i.test(key))) {
      report(file, 'inline style, event handler, or embedded HTML');
    }
    if (name !== 'script') continue;
    if (attrs.type === 'application/ld+json' && !Object.hasOwn(attrs, 'src')) {
      try {
        JSON.parse(body);
      } catch {
        report(file, 'malformed JSON-LD');
      }
      const stripped = body.replace(
        /("@context"\s*:\s*)"https?:\\?\/\\?\/schema\.org\\?\/?"(?=\s*[,}])/gi,
        '$1"schema vocabulary"',
      );
      addressSource = addressSource.slice(0, bodyStart) + stripped + addressSource.slice(bodyEnd);
    } else if (!attrs.src?.trim() || body.trim()) {
      report(file, 'inline script');
    }
  }
  checkAddresses(withoutNamespaces(addressSource), file, config);

  return {
    file, tags, lang, href: canonical[0]?.attrs.href, titleText, descriptionText, ids, hreflang, indexable,
  };
}

function alternateMap(tags, file) {
  const alternate = new Map(tags.map(({ attrs }) => [attrs.hreflang, attrs.href]));
  if (tags.length !== languages.length || alternate.size !== languages.length ||
      languages.some((lang) => !alternate.get(lang))) {
    report(file, 'expected es, en, and x-default alternate URLs');
  }
  return alternate;
}

function withoutNamespaces(markup) {
  return markup.replace(
    /\bxmlns(?::xlink)?\s*=\s*(["'])http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)\1/gi,
    '',
  );
}

function fileRoutes(file) {
  const path = '/' + relative(publicRoot, file).split(sep).map(encodeURIComponent).join('/');
  if (basename(file) === 'index.html') {
    const folder = path.slice(0, -'index.html'.length);
    return folder === '/' ? [folder, path] : [folder, folder.slice(0, -1), path];
  }
  return file.endsWith('.html') ? [path, path.slice(0, -5)] : [path];
}

function originPath(value, config) {
  const url = typeof value === 'string' ? URL.parse(value) : null;
  if (!url || !allowed(url, config, false) || url.search || url.hash) return null;
  return url.pathname;
}

function is404Url(value, config) {
  const url = typeof value === 'string' ? URL.parse(value, config.base) : null;
  return url?.origin === config.base.origin &&
    /(?:^|\/)404(?:\.html)?\/?$/i.test(decodePercent(url.pathname));
}

function checkPages(pages, paths, config) {
  const titles = new Set();
  const descriptions = new Set();
  const byHref = new Map(pages.map((page) => [page.href, page]));
  for (const page of pages) {
    const { file, lang, href, hreflang, titleText, descriptionText, indexable } = page;
    if (paths.get(originPath(href, config)) !== file) report(file, 'canonical must identify this page');
    if (titles.has(titleText)) report(file, 'duplicate title');
    if (descriptions.has(descriptionText)) report(file, 'duplicate meta description');
    titles.add(titleText);
    descriptions.add(descriptionText);
    if (!indexable && !hreflang.size) continue;
    if (hreflang.get(lang) !== href || hreflang.get('x-default') !== hreflang.get('es')) {
      report(file, 'hreflang must include the current canonical URL and Spanish x-default');
    }
    for (const otherLang of ['es', 'en']) {
      const other = byHref.get(hreflang.get(otherLang));
      if (other?.lang !== otherLang || other.indexable !== indexable ||
          languages.some((key) => other.hreflang.get(key) !== hreflang.get(key))) {
        report(file, 'hreflang pair must be reciprocal and match page languages');
      }
    }
  }
  return byHref;
}

// Collect links and the assets a browser can load from static markup.
function markupReferences(tags) {
  const refs = [];
  for (const { name, attrs } of tags) {
    const navigation = ['a', 'area'].includes(name);
    if (attrs.href !== undefined) refs.push({ value: attrs.href, navigation });
    for (const key of ['src', 'poster', 'xlink:href', 'action', 'formaction']) {
      if (attrs[key] !== undefined) refs.push({ value: attrs[key] });
    }
    if (name === 'object' && attrs.data) refs.push({ value: attrs.data });
    for (const key of ['srcset', 'imagesrcset']) {
      const candidates = attrs[key];
      if (!candidates || /^data:/i.test(candidates)) continue;
      for (const candidate of candidates.split(',')) {
        refs.push({ value: candidate.trim().split(/\s+/)[0] });
      }
    }
    if (name === 'meta' && /^(?:og:(?:url|image(?::(?:url|secure_url))?)|twitter:(?:image|url))$/i
      .test(attrs.property ?? attrs.name ?? '') && attrs.content) {
      refs.push({ value: attrs.content, navigation: true });
    }
  }
  return refs;
}

function stylesheetReferences(source) {
  const pattern = /(?:\burl\(\s*(?:"([^"]*)"|'([^']*)'|((?:\\[\da-f]{1,6}\s?|\\.|[^\s"')])+))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)'))/gi;
  return [...source.matchAll(pattern)].map(([, double, single, bare, importDouble, importSingle]) => ({
    value: (double ?? single ?? bare ?? importDouble ?? importSingle)
      .replace(/\\(?:([\da-f]{1,6})\s?|([^\r\n]))/gi, (_, hex, escaped) => {
        const code = Number.parseInt(hex, 16);
        return escaped ?? (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd');
      }),
  }));
}

function scriptReferences(source) {
  const pattern = /\b(?:(?:import|export)\s+(?:[^;'"]*?\bfrom\s+)?|(?:import|fetch)\s*\(\s*)(["'`])([^"'`\r\n]+)\1/g;
  const moduleUrl = /\bnew URL\(\s*(["'`])([^"'`\r\n]+)\1\s*,\s*import\.meta\.url/g;
  return [...source.matchAll(pattern), ...source.matchAll(moduleUrl)]
    .filter(([, quote, value]) => quote !== '`' || !value.includes('${'))
    .map(([, , value]) => ({ value }));
}

function inspectAssets(files, pagesByFile, config) {
  const references = new Map();
  for (const file of files) {
    const page = pagesByFile.get(file);
    if (page) {
      references.set(file, markupReferences(page.tags));
    } else if (/\.(?:css|[cm]?js|svg)$/i.test(file)) {
      const source = read(file);
      checkAddresses(withoutNamespaces(source), file, config);
      const refs = file.endsWith('.css') ? stylesheetReferences(source) :
        file.endsWith('.svg') ? markupReferences(elements(source)) : scriptReferences(source);
      references.set(file, refs);
    }
  }
  return references;
}

function checkReferences(references, paths, pagesByFile, config) {
  const dependencies = new Map();
  for (const [file, refs] of references) {
    const page = pagesByFile.get(file);
    const referringPath = originPath(page?.href, config) ?? fileRoutes(file)[0];
    const requestUrl = new URL(referringPath, config.base);
    const assets = new Set();
    dependencies.set(file, assets);
    for (const [index, { value, navigation }] of refs.entries()) {
      if (/^(?:mailto:|tel:)/i.test(value) && navigation) continue;
      if (/^data:image\//i.test(value)) continue;
      const url = URL.parse(value, requestUrl);
      if (!value.trim() || !url || !['http:', 'https:'].includes(url.protocol) || !allowed(url, config, navigation)) {
        report(file, `unapproved address in reference ${index + 1}`);
        continue;
      }
      if (url.origin !== config.base.origin) continue;
      const target = paths.get(url.pathname);
      if (!target) {
        report(file, `missing local target in reference ${index + 1}`);
        continue;
      }
      const destination = pagesByFile.get(target);
      if (destination && url.hash && !destination.ids.has(decodePercent(url.hash.slice(1)))) {
        report(file, `missing fragment target in reference ${index + 1}`);
      }
      if (!navigation && !destination && target !== file) assets.add(target);
    }
  }
  return dependencies;
}

function decodePercent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function checkSitemap(pagesByHref, config) {
  const file = join(publicRoot, 'sitemap.xml');
  const sitemap = read(file);
  if (!/<urlset\b[^>]*\bxmlns=["']http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9["']/i.test(sitemap) ||
      !/\bxmlns:xhtml=["']http:\/\/www\.w3\.org\/1999\/xhtml["']/i.test(sitemap) || !/<\/urlset>\s*$/.test(sitemap)) {
    report(file, 'expected sitemap and XHTML namespaces on urlset');
  }
  const isAlternate = ({ name, attrs }) => name === 'xhtml:link' && attrs.rel === 'alternate';
  const sitemapAlternates = elements(sitemap).filter(isAlternate);
  if (sitemapAlternates.some(({ attrs }) => is404Url(attrs.href, config))) {
    report(file, '404 URL in sitemap hreflang links');
  }
  const found = new Set();
  let locationsInEntries = 0;
  let alternatesInEntries = 0;
  for (const [, entry] of sitemap.matchAll(/<url\s*>([\s\S]*?)<\/url>/g)) {
    const locations = [...entry.matchAll(/<loc>\s*([^<>]+?)\s*<\/loc>/g)];
    locationsInEntries += locations.length;
    const href = decodeEntities(locations[0]?.[1] ?? '');
    const page = pagesByHref.get(href);
    if (is404Url(href, config)) report(file, '404 URL in sitemap locations');
    if (locations.length !== 1 || !page?.indexable || !originPath(href, config) || found.has(href)) {
      report(file, 'duplicate, nonexistent or non-indexable canonical page in sitemap');
    }
    found.add(href);
    const links = elements(entry).filter(isAlternate);
    alternatesInEntries += links.length;
    const alternate = alternateMap(links, file);
    if (page && languages.some((lang) => page.hreflang.get(lang) !== alternate.get(lang))) {
      report(file, `sitemap alternates disagree with ${page.file.slice(publicRoot.length)}`);
    }
  }
  if ([...sitemap.matchAll(/<loc\b/g)].length !== locationsInEntries) {
    report(file, 'invalid or misplaced loc element');
  }
  if (sitemapAlternates.length !== alternatesInEntries) report(file, 'misplaced sitemap alternate');
  for (const [href, page] of pagesByHref) {
    if (page.indexable && !found.has(href)) report(page.file, 'missing canonical URL in sitemap');
  }

  const robotsFile = join(publicRoot, 'robots.txt');
  const directives = [...read(robotsFile).matchAll(/^sitemap:\s*([^\s]+)[ \t]*$/gim)];
  if (directives.length !== 1 || directives[0][1] !== `${config.base.origin}/sitemap.xml`) {
    report(robotsFile, 'expected an absolute sitemap URL for this site');
  }
}

const secretTypes = [
  ['private key', /-----BEGIN (?:[A-Z\d]+ )*PRIVATE KEY-----/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z\d]{36,}|github_pat_[A-Za-z\d_]{40,})\b/],
  ['AWS access key', /\b(?:AKIA|ASIA)[A-Z\d]{16}\b/],
  ['API token', /\b(?:npm_[A-Za-z\d]{36}|AIza[A-Za-z\d_-]{35}|sk-(?:proj-|svcacct-)?[A-Za-z\d_-]{24,}|(?:sk|rk)_(?:live|test)_[A-Za-z\d]{16,}|xox[baprs]-[A-Za-z\d-]{16,})\b/],
  ['JSON Web Token', /\beyJ[A-Za-z\d_-]{8,}\.[A-Za-z\d_-]{10,}\.[A-Za-z\d_-]{10,}\b/],
  ['Authorization header', /\bauthorization["']?\s*[:=]\s*["'](?:Bearer|Basic) [\w._/+\-=]{12,}["']/i],
  ['credentials in a URL', /\b(?:[a-z][a-z\d+.-]*):\/\/[^\s:@/"']+:[^\s@/"']+@/i],
  ['hard-coded credential', /(?:^|[^\w])(?:[\w-]*[_-])?(?:password|passwd|secret|(?:api|access|auth|api_auth|refresh)[_-]?(?:token|key)|authtoken|token|_auth)["']?\s*[:=]\s*(?:"[^"\s]{8,}"|'[^'\s]{8,}'|[\w/+=-]{12,}[ \t]*$)/im],
];

function checkSecrets() {
  const ignored = new Set(['.git', 'node_modules', '.wrangler']);
  for (const file of listFiles(root, ignored)) {
    const data = readFileSync(file);
    if (data.includes(0)) continue;
    const text = data.toString('utf8');
    for (const [type, pattern] of secretTypes) {
      if (pattern.test(text)) report(file, `possible ${type}`);
    }
  }
}

function checkBudget(pages, dependencies) {
  const sizes = new Map();
  let largest = 0;
  for (const { file } of pages) {
    const pending = new Set([file]);
    let size = 0;
    for (const asset of pending) {
      if (!sizes.has(asset)) sizes.set(asset, gzipSync(readFileSync(asset)).length);
      size += sizes.get(asset);
      for (const dependency of dependencies.get(asset) ?? []) pending.add(dependency);
    }
    largest = Math.max(largest, size);
    if (size >= 100_000) report(file, `page resources total ${size} gzip bytes (limit below 100000)`);
  }
  return largest;
}

function audit() {
  checkSecrets();
  const config = readConfig();
  const files = listFiles(publicRoot);
  const paths = new Map(files.flatMap((file) => fileRoutes(file).map((path) => [path, file])));
  const pages = files
    .filter((file) => file.endsWith('.html') && !/^(?:google.*|yandex_[a-z\d]+)\.html$/i.test(basename(file)))
    .map((file) => inspectHtml(file, config));
  const pagesByFile = new Map(pages.map((page) => [page.file, page]));
  const pagesByHref = checkPages(pages, paths, config);
  const references = inspectAssets(files, pagesByFile, config);
  const dependencies = checkReferences(references, paths, pagesByFile, config);
  checkSitemap(pagesByHref, config);
  const largest = checkBudget(pages, dependencies);
  if (!issues.size) console.log(`Audit passed: ${pages.length} HTML pages, largest page ${largest} gzip bytes.`);
}

try {
  audit();
} catch (error) {
  console.error(`Audit could not read or parse project inputs (${error.code ?? error.name}).`);
  process.exitCode = 1;
}
for (const issue of issues) console.error(issue);
if (issues.size) process.exitCode = 1;
