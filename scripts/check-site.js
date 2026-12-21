#!/usr/bin/env node
/* Static checks for the site. No dependencies.
   Every page: title, description, icon, canonical, viewport and social tags;
   local links, scripts, styles, images and #anchors resolve; no markdown
   fences in the markup; no scripts from other sites; and it is in the search index and the sitemap. */

'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const errors = [];

const pages = fs.readdirSync(path.join(root, 'pages')).filter((f) => f.endsWith('.html')).map((f) => 'pages/' + f);
const all = ['index.html', '404.html', 'GBD.html', ...pages];
const siteJs = read('assets/site.js');
const sitemap = read('sitemap.xml');

const REQUIRED = {
  title: /<title>[^<]+<\/title>/,
  description: /<meta name="description" content="[^"]+/,
  icon: /rel="icon"/,
  canonical: /rel="canonical"/,
  viewport: /name="viewport"/,
  'og:title': /property="og:title" content="[^"]+/,
  'og:image': /property="og:image" content="[^"]+/
};

// Links and anchors that only exist in script are not checked
const strip = (html) => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g, '$1')
  .replace(/<style\b[\s\S]*?<\/style>/g, '')
  .replace(/<(pre|textarea)\b[\s\S]*?<\/\1>/g, '');

const idCache = new Map();
function hasId(file, id) {
  if (!idCache.has(file)) {
    idCache.set(file, new Set([...read(file).matchAll(/\bid=["']([^"'${}]+)["']/g)].map((m) => m[1])));
  }
  return idCache.get(file).has(id);
}

for (const file of all) {
  const html = read(file);
  const fail = (message) => errors.push(`${file}: ${message}`);

  if (file !== '404.html') {
    for (const [name, pattern] of Object.entries(REQUIRED)) if (!pattern.test(html)) fail(`missing ${name}`);
  }
  // Saved API keys are readable by any script on the site, so scripts are self-hosted
  for (const [, url] of html.matchAll(/(?:<script\b[^>]*\ssrc=|\bimport\(|importScripts\()\s*["'`]((?:https?:)?\/\/[^"'`]+)/g)) {
    fail(`loads a script from another site: ${url}`);
  }
  if (/^```/m.test(html)) fail('contains a markdown code fence');

  for (const [, raw] of strip(html).matchAll(/\s(?:href|src)=["']([^"']*)["']/g)) {
    const url = raw.replace(/&amp;/g, '&');
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) continue;
    const [target, hash] = url.split('#');
    const clean = decodeURIComponent(target.split('?')[0]);
    let rel = !clean ? file : clean.startsWith('/') ? clean.slice(1) : path.posix.join(path.posix.dirname(file), clean);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    if (!fs.existsSync(path.join(root, rel))) fail(`broken link ${raw}`);
    else if (hash && rel.endsWith('.html') && !hasId(rel, hash)) fail(`no element with id "${hash}" for link ${raw}`);
  }

  if (file.startsWith('pages/')) {
    if (!siteJs.includes(`'${file}|`)) fail('not in PAGES in assets/site.js');
    if (!sitemap.includes(`/${file}</loc>`)) fail('not in sitemap.xml');
  }
}

// Text that can arrive in a link must never become markup
function source(file, name) {
  const found = read(file).match(new RegExp(`^( *)function ${name}\\([\\s\\S]*?^\\1\\}`, 'm'));
  if (!found) errors.push(`${file}: function ${name} not found, so its escaping was not checked`);
  return found ? found[0] : '';
}
const markdown = source('pages/Snowsight.html', 'renderInlineMarkdown');
if (markdown) {
  const html = new Function(`${markdown}; return renderInlineMarkdown;`)()('[x](https://a.test" onfocus="alert`1`)<img src=x>');
  if (/" onfocus|<img/.test(html)) errors.push('pages/Snowsight.html: a shared notebook can inject HTML');
}
for (const name of ['renderChips', 'renderBookmarksMenu']) {
  const raw = source('pages/power-bi-dashboards.html', name).match(/\$\{(v|filters\.search|b\.name|b\.params)\}/);
  if (raw) errors.push(`pages/power-bi-dashboards.html: ${name} writes ${raw[0]} as HTML without esc()`);
}

for (const [, file] of siteJs.matchAll(/^\s+'([^'|]+)\|/gm)) {
  if (!fs.existsSync(path.join(root, file.split('#')[0]))) errors.push(`assets/site.js: ${file} does not exist`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem${errors.length === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log(`${all.length} pages checked, no problems`);
