import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
const configPath = join(publicDirectory, 'config/site.json');

function parseOrigin(value) {
  const url = typeof value === 'string' ? URL.parse(value) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password
      || url.pathname !== '/' || url.search || url.hash
      || !/^https:\/\/[^/\s?#]+\/?$/.test(value)) {
    throw new Error('Provide an HTTPS origin without a path, credentials, query or fragment.');
  }
  return url.origin;
}

async function htmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    const verification = /^(?:google.*|yandex_[a-z\d]+)\.html$/i.test(entry.name);
    return entry.isFile() && entry.name.endsWith('.html') && !verification ? [path] : [];
  }));
  return files.flat().sort();
}

async function setBaseUrl(value) {
  const nextOrigin = parseOrigin(value);
  const configText = await readFile(configPath, 'utf8');
  const config = JSON.parse(configText);
  const previousOrigin = parseOrigin(config.baseUrl);

  function rewriteUrl(url) {
    if (url === previousOrigin || url.startsWith(`${previousOrigin}/`)) {
      return nextOrigin + url.slice(previousOrigin.length);
    }
    return url;
  }

  function rewriteJson(value) {
    if (typeof value === 'string') return rewriteUrl(value);
    if (Array.isArray(value)) return value.map(rewriteJson);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, rewriteJson(child)]));
    }
    return value;
  }

  function rewriteMetadata(html) {
    return html
      .replace(/<(?:link|meta)\b[^>]*>/gi, (tag) => {
        if (!/\b(?:rel=["']canonical["']|hreflang=|property=["']og:(?:url|image)["']|name=["']twitter:image["'])/i.test(tag)) {
          return tag;
        }
        return tag.replace(/\b(href|content)=(["'])(.*?)\2/i, (_, name, quote, url) =>
          `${name}=${quote}${rewriteUrl(url)}${quote}`);
      })
      .replace(/(<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
        (block, start, body, end) => {
          const content = JSON.parse(body);
          const rewritten = rewriteJson(content);
          if (JSON.stringify(content) === JSON.stringify(rewritten)) return block;
          return `${start}\n${JSON.stringify(rewritten, null, 2).replaceAll('<', '\\u003c')}\n  ${end}`;
        });
  }

  const metadataFiles = new Map((await htmlFiles(publicDirectory)).map((file) => [file, rewriteMetadata]));
  metadataFiles.set(join(publicDirectory, 'sitemap.xml'), (xml) => xml
    .replace(/(<loc>)([^<]+)(<\/loc>)/g, (_, start, url, end) => start + rewriteUrl(url) + end)
    .replace(/(\bhref=")([^"]+)(")/g, (_, start, url, end) => start + rewriteUrl(url) + end));
  metadataFiles.set(join(publicDirectory, 'robots.txt'), (robots) => robots
    .replace(/^(Sitemap:\s*)(\S+)/gim, (_, start, url) => start + rewriteUrl(url)));

  const updates = await Promise.all([...metadataFiles].map(async ([path, rewrite]) => {
    const text = await readFile(path, 'utf8');
    return [path, text, rewrite(text)];
  }));
  updates.push([configPath, configText, nextOrigin === previousOrigin ? configText
    : `${JSON.stringify({ ...config, baseUrl: nextOrigin }, null, 2)}\n`]);
  const changes = updates.filter(([, before, after]) => before !== after);
  for (const [path, , after] of changes) await writeFile(path, after);
  console.log(`Base URL: ${nextOrigin} (${changes.length} updated files)`);
}

try {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/set-base-url.mjs <https://example.com>');
  await setBaseUrl(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
