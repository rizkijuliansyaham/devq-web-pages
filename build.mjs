#!/usr/bin/env node
/**
 * Static generator untuk devq-web-pages.
 *
 * Sumber data : apps.json + content/<slug>.{id,en}.html + src/*
 * Output      : <slug>.html, <slug>/index.html (alias route lama), index.html,
 *               sitemap.xml, robots.txt, .nojekyll
 *
 * Jalankan:
 *   node build.mjs          -> validasi + generate
 *   node build.mjs --check  -> validasi saja (tidak menulis file)
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CHECK_ONLY = process.argv.includes('--check');
const MANIFEST_FILE = '.build-manifest.json';

const errors = [];
const warnings = [];
const fail = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SLUG_RE = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const PACKAGE_RE = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const RESERVED_SLUGS = new Set(['index', 'sitemap', 'robots', 'content', 'src', 'pages', 'apps', 'readme']);
const PAGE_TYPES = new Set(['privacy', 'terms', 'page']);

function readText(path) {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseDate(iso) {
  const m = DATE_RE.exec(iso || '');
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDate(iso, lang) {
  const d = parseDate(iso);
  if (!d) return iso;
  return lang === 'en'
    ? `${MONTHS_EN[d.month - 1]} ${d.day}, ${d.year}`
    : `${d.day} ${MONTHS_ID[d.month - 1]} ${d.year}`;
}

function render(template, vars, context) {
  const output = template.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (_, key) => {
    if (!(key in vars)) {
      fail(`${context}: placeholder {{${key}}} tidak punya nilai`);
      return '';
    }
    return vars[key] ?? '';
  });
  const leftover = output.match(/\{\{[A-Za-z0-9_]+\}\}/);
  if (leftover) fail(`${context}: placeholder tidak terganti ${leftover[0]}`);
  return output;
}

function fillRouteTokens(text, context) {
  return text.replace(/\{\{url:([A-Za-z0-9-]+)\}\}/g, (_, slug) => {
    if (!pagesValid.some((p) => p.slug === slug)) {
      fail(`${context}: route {{url:${slug}}} tidak ada di apps.json`);
      return '';
    }
    return `${site.baseUrl}/${slug}.html`;
  });
}

function buildThemeCss(theme, name) {
  const light = theme.light;
  const dark = theme.dark;
  const keys = ['bg', 'fg', 'muted', 'accent', 'accentFg', 'border', 'card'];
  const decl = (palette, withPalette) => {
    const lines = keys.map((k) => `      --${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}: ${palette[k]};`);
    if (withPalette && Array.isArray(theme.palette)) {
      theme.palette.forEach((color, i) => lines.push(`      --palette-${i + 1}: ${color};`));
    }
    return lines.join('\n');
  };
  return [
    `    :root {`,
    decl(light, true),
    `    }`,
    `    @media (prefers-color-scheme: dark) {`,
    `      :root {`,
    decl(dark, false),
    `      }`,
    `    }`,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Load & validate config
// ---------------------------------------------------------------------------
let config;
try {
  config = JSON.parse(readText(join(ROOT, 'apps.json')));
} catch (err) {
  console.error(`Gagal membaca apps.json: ${err.message}`);
  process.exit(1);
}

const site = config.site || {};
const themes = config.themes || {};
const pages = Array.isArray(config.pages) ? config.pages : [];

for (const key of ['name', 'tagline', 'baseUrl', 'developer', 'contactEmail']) {
  if (!site[key] || typeof site[key] !== 'string') fail(`apps.json site.${key} wajib diisi`);
}
if (!site.year) fail('apps.json site.year wajib diisi');
if (site.contactEmail && !EMAIL_RE.test(site.contactEmail)) fail(`site.contactEmail tidak valid: ${site.contactEmail}`);
if (site.baseUrl) {
  if (!/^https:\/\/[^\s]+$/.test(site.baseUrl)) fail(`site.baseUrl harus URL https: ${site.baseUrl}`);
  site.baseUrl = site.baseUrl.replace(/\/+$/, '');
}
if (!Object.keys(themes).length) fail('apps.json themes kosong');
for (const [name, theme] of Object.entries(themes)) {
  for (const mode of ['light', 'dark']) {
    for (const key of ['bg', 'fg', 'muted', 'accent', 'accentFg', 'border', 'card']) {
      if (!theme[mode] || !theme[mode][key]) fail(`theme "${name}".${mode}.${key} wajib diisi`);
    }
  }
  if (theme.palette && (!Array.isArray(theme.palette) || theme.palette.length !== 4)) {
    fail(`theme "${name}".palette harus 4 warna`);
  }
}
if (!pages.length) fail('apps.json pages kosong');

const slugSeen = new Set();
const slugSeenLower = new Map();
const pagesValid = [];

for (const [index, raw] of pages.entries()) {
  const p = { ...raw };
  const label = p.slug ? `pages[${index}] (${p.slug})` : `pages[${index}]`;
  for (const key of ['slug', 'type', 'app', 'packageId', 'updated', 'theme']) {
    if (!p[key] || typeof p[key] !== 'string') fail(`${label}: field "${key}" wajib diisi`);
  }
  if (p.slug) {
    if (!SLUG_RE.test(p.slug)) fail(`${label}: slug hanya boleh huruf, angka, dan tanda hubung (-)`);
    if (RESERVED_SLUGS.has(p.slug.toLowerCase())) fail(`${label}: slug "${p.slug}" tidak boleh nama reserved`);
    const lower = p.slug.toLowerCase();
    if (slugSeen.has(p.slug)) fail(`${label}: slug duplikat`);
    if (slugSeenLower.has(lower)) fail(`${label}: slug bentrok dengan "${slugSeenLower.get(lower)}" (case-insensitive)`);
    slugSeen.add(p.slug);
    slugSeenLower.set(lower, p.slug);
    if (p.type === 'privacy' && !p.slug.endsWith('-privacy-policy')) warn(`${label}: slug privacy biasanya berakhiran -privacy-policy`);
    if (p.type === 'terms' && !p.slug.endsWith('-terms-of-service')) warn(`${label}: slug terms biasanya berakhiran -terms-of-service`);
  }
  if (p.type && !PAGE_TYPES.has(p.type)) fail(`${label}: type harus "privacy", "terms", atau "page"`);
  if (p.packageId && !PACKAGE_RE.test(p.packageId)) fail(`${label}: packageId tidak valid: ${p.packageId}`);
  if (p.updated && !parseDate(p.updated)) fail(`${label}: updated harus format YYYY-MM-DD yang valid: ${p.updated}`);
  for (const key of ['dateLabelId', 'dateLabelEn']) {
    if (p[key] !== undefined && (typeof p[key] !== 'string' || !p[key].trim())) {
      fail(`${label}: ${key} harus string yang tidak kosong`);
    }
  }
  if (p.theme && !themes[p.theme]) fail(`${label}: theme "${p.theme}" tidak ditemukan`);
  if (p.sitemap !== undefined && typeof p.sitemap !== 'boolean') fail(`${label}: sitemap harus boolean`);
  if (p.type === 'page') {
    if (!p.source || typeof p.source !== 'string') {
      fail(`${label}: field "source" wajib diisi untuk type "page"`);
    } else if (!existsSync(join(ROOT, p.source))) {
      fail(`${label}: file sumber tidak ditemukan: ${p.source}`);
    }
  } else {
    for (const lang of ['id', 'en']) {
      const contentPath = join(ROOT, 'content', `${p.slug}.${lang}.html`);
      if (!existsSync(contentPath)) {
        fail(`${label}: file konten tidak ditemukan: content/${p.slug}.${lang}.html`);
      }
    }
  }
  pagesValid.push(p);
}

if (errors.length) {
  console.error('VALIDASI GAGAL:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Build pages
// ---------------------------------------------------------------------------
const pageTemplate = readText(join(ROOT, 'src', 'page.html'));
const hubTemplate = readText(join(ROOT, 'src', 'hub.html'));
const baseStyles = readText(join(ROOT, 'src', 'styles.css'));
const baseScript = readText(join(ROOT, 'src', 'script.js'));

const outputs = new Map(); // relative path -> content
const manifestFiles = [];

for (const p of pagesValid) {
  const canonical = `${site.baseUrl}/${p.slug}.html`;

  // Halaman web mentah (landing page / endpoint fungsional) — copy apa adanya,
  // hanya token URL/email dan canonical yang di-inject.
  if (p.type === 'page') {
    let html = readText(join(ROOT, p.source));
    html = fillRouteTokens(html, p.source);
    html = render(
      html,
      {
        baseUrl: site.baseUrl,
        contactEmail: site.contactEmail,
        canonical: escapeHtml(canonical),
      },
      p.source
    );
    if (!/rel="canonical"/i.test(html)) {
      if (!/<\/head>/i.test(html)) fail(`${p.source}: tidak ada tag </head>`);
      else html = html.replace(/<\/head>/i, `  <link rel="canonical" href="${escapeHtml(canonical)}" />\n</head>`);
    }
    if (/\{\{url:/.test(html)) fail(`${p.source}: placeholder route tidak terganti`);

    outputs.set(`${p.slug}.html`, html);
    manifestFiles.push(`${p.slug}.html`);
    outputs.set(join(p.slug, 'index.html'), html);
    manifestFiles.push(`${p.slug}/index.html`);
    continue;
  }

  const isTerms = p.type === 'terms';
  const theme = themes[p.theme];
  const titleId = isTerms
    ? `Syarat & Ketentuan Layanan — ${p.app}`
    : `Kebijakan Privasi — ${p.app}`;
  const titleEn = isTerms
    ? `Terms of Service — ${p.app}`
    : `Privacy Policy — ${p.app}`;
  const description = isTerms
    ? `Syarat & Ketentuan Layanan ${p.app} (${p.packageId}) oleh ${site.developer}.`
    : `Kebijakan Privasi ${p.app} (${p.packageId}) oleh ${site.developer}. Menjelaskan data yang diproses, izin, layanan pihak ketiga, dan kontak.`;

  const contentVars = { contactEmail: site.contactEmail, canonical };
  const contentHtml = {};
  for (const lang of ['id', 'en']) {
    const raw = readText(join(ROOT, 'content', `${p.slug}.${lang}.html`));
    const replaced = render(raw, contentVars, `content/${p.slug}.${lang}.html`);
    if (/<script\b/i.test(replaced)) warn(`content/${p.slug}.${lang}.html: ada tag <script> di konten`);
    if (/support@example\.com|Replace the email|TODO|FIXME|lorem ipsum/i.test(replaced)) {
      fail(`content/${p.slug}.${lang}.html: masih ada placeholder/draft text`);
    }
    contentHtml[lang] = replaced.trim();
  }

  const vars = {
    titleId: escapeHtml(titleId),
    titleEn: escapeHtml(titleEn),
    description: escapeHtml(description),
    canonical: escapeHtml(canonical),
    themeColor: theme.light.accent,
    paletteBar: Array.isArray(theme.palette)
      ? '<div class="palette-bar" aria-hidden="true"><span></span><span></span><span></span><span></span></div>'
      : '',
    developer: escapeHtml(site.developer),
    app: escapeHtml(p.app),
    packageId: escapeHtml(p.packageId),
    dateLabelId: escapeHtml(p.dateLabelId || 'Terakhir diperbarui'),
    dateLabelEn: escapeHtml(p.dateLabelEn || 'Last updated'),
    updatedId: escapeHtml(formatDate(p.updated, 'id')),
    updatedEn: escapeHtml(formatDate(p.updated, 'en')),
    contentId: contentHtml.id,
    contentEn: contentHtml.en,
    year: escapeHtml(String(site.year)),
    styles: baseStyles.replace('{{themeCss}}', buildThemeCss(theme, p.theme)),
    script: baseScript,
  };

  const html = render(pageTemplate, vars, `${p.slug}.html`);
  outputs.set(`${p.slug}.html`, html);
  manifestFiles.push(`${p.slug}.html`);

  // Alias route lama: /<slug>/ -> konten yang sama (URL lama tetap hidup)
  outputs.set(join(p.slug, 'index.html'), html);
  manifestFiles.push(`${p.slug}/index.html`);
}

// ---------------------------------------------------------------------------
// Hub index.html
// ---------------------------------------------------------------------------
const sortedPages = [...pagesValid].sort((a, b) => {
  const typeOrder = { privacy: 0, terms: 1, page: 2 };
  const byApp = a.app.localeCompare(b.app, 'en', { sensitivity: 'base' });
  if (byApp !== 0) return byApp;
  return (typeOrder[a.type] - typeOrder[b.type]) || a.slug.localeCompare(b.slug);
});

const cardsHtml = sortedPages
  .map((p) => {
    const isTerms = p.type === 'terms';
    const isPage = p.type === 'page';
    const url = `${site.baseUrl}/${p.slug}.html`;
    const badge = isPage
      ? escapeHtml(p.label || 'Halaman Web')
      : isTerms
        ? 'Syarat &amp; Ketentuan'
        : 'Kebijakan Privasi';
    const search = [
      p.app, p.slug, p.packageId, p.type, p.label || '',
      isPage ? 'halaman web page' : isTerms ? 'syarat ketentuan terms of service' : 'kebijakan privasi privacy policy',
      formatDate(p.updated, 'id'), formatDate(p.updated, 'en'),
    ].join(' ').toLowerCase();
    return `      <article class="page-card" data-url="${escapeHtml(url)}" data-search="${escapeHtml(search)}">
        <div class="card-head">
          <div>
            <h2 class="app-name">${escapeHtml(p.app)}</h2>
            <span class="badge">${badge}</span>
          </div>
          <span class="updated">${escapeHtml(formatDate(p.updated, 'id'))}</span>
        </div>
        <code class="page-pkg">${escapeHtml(p.packageId)}</code>
        <div class="page-url">${escapeHtml(url)}</div>
        <div class="page-actions">
          <a class="btn" href="${escapeHtml(p.slug)}.html">Buka Halaman</a>
          <button class="btn btn-primary" type="button" data-url="${escapeHtml(url)}" onclick="copyUrl(this)">Copy URL</button>
        </div>
      </article>`;
  })
  .join('\n');

const hubTheme = themes.default || themes[Object.keys(themes)[0]];
const latestDate = pagesValid
  .map((p) => p.updated)
  .sort()
  .pop();

const hubHtml = render(
  hubTemplate,
  {
    siteName: escapeHtml(site.name),
    tagline: escapeHtml(site.tagline),
    baseUrl: escapeHtml(site.baseUrl),
    developer: escapeHtml(site.developer),
    contactEmail: escapeHtml(site.contactEmail),
    year: escapeHtml(String(site.year)),
    count: escapeHtml(String(pagesValid.length)),
    themeColor: hubTheme.light.accent,
    pageCards: cardsHtml,
    styles: baseStyles.replace('{{themeCss}}', buildThemeCss(hubTheme, 'default')),
  },
  'index.html'
);
outputs.set('index.html', hubHtml);
manifestFiles.push('index.html');

// ---------------------------------------------------------------------------
// sitemap.xml, robots.txt, .nojekyll
// ---------------------------------------------------------------------------
const sitemapPages = pagesValid.filter((p) => p.sitemap !== false);
const sitemapEntries = [
  `  <url>\n    <loc>${escapeHtml(site.baseUrl)}/</loc>\n    <lastmod>${latestDate}</lastmod>\n  </url>`,
  ...sitemapPages.map(
    (p) =>
      `  <url>\n    <loc>${escapeHtml(`${site.baseUrl}/${p.slug}.html`)}</loc>\n    <lastmod>${p.updated}</lastmod>\n  </url>`
  ),
];
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapEntries,
  '</urlset>',
  '',
].join('\n');
outputs.set('sitemap.xml', sitemap);
manifestFiles.push('sitemap.xml');

const robots = ['User-agent: *', 'Allow: /', '', `Sitemap: ${site.baseUrl}/sitemap.xml`, ''].join('\n');
outputs.set('robots.txt', robots);
manifestFiles.push('robots.txt');

outputs.set('.nojekyll', '');
manifestFiles.push('.nojekyll');

// Final safety check: tidak boleh ada placeholder tersisa di output
for (const [file, content] of outputs) {
  const leftover = content.match(/\{\{[A-Za-z0-9_]+\}\}/);
  if (leftover) fail(`${file}: placeholder tidak terganti ${leftover[0]}`);
}

if (errors.length) {
  console.error('BUILD GAGAL:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

if (CHECK_ONLY) {
  console.log(`OK (check): ${pagesValid.length} halaman valid, ${warnings.length} warning`);
  for (const w of warnings) console.warn(`  ! ${w}`);
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Tulis output & bersihkan output lama yang sudah tidak ada di manifest
// ---------------------------------------------------------------------------
const rootResolved = resolve(ROOT);
function safeResolve(relativePath) {
  const abs = resolve(ROOT, relativePath);
  if (abs !== rootResolved && !abs.startsWith(rootResolved + sep)) {
    throw new Error(`Path keluar dari repo: ${relativePath}`);
  }
  return abs;
}

const oldManifestPath = join(ROOT, MANIFEST_FILE);
if (existsSync(oldManifestPath)) {
  try {
    const oldFiles = JSON.parse(readText(oldManifestPath));
    if (Array.isArray(oldFiles)) {
      const newSet = new Set(manifestFiles);
      for (const rel of oldFiles) {
        if (typeof rel !== 'string' || newSet.has(rel)) continue;
        const abs = safeResolve(rel);
        if (existsSync(abs) && statSync(abs).isFile()) {
          rmSync(abs);
          const dir = dirname(abs);
          if (dir !== rootResolved && readdirSync(dir).length === 0) rmdirSync(dir);
        }
      }
    }
  } catch (err) {
    warn(`Gagal membaca manifest lama: ${err.message}`);
  }
}

for (const [rel, content] of outputs) {
  const abs = safeResolve(rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}
writeFileSync(oldManifestPath, JSON.stringify(manifestFiles, null, 2) + '\n');

console.log(`Build selesai: ${pagesValid.length} halaman + index.html`);
console.log(`  - ${pagesValid.length} file <slug>.html`);
console.log(`  - ${pagesValid.length} alias <slug>/index.html (route lama tetap hidup)`);
console.log('  - index.html, sitemap.xml, robots.txt, .nojekyll');
if (warnings.length) {
  console.warn(`  ${warnings.length} warning:`);
  for (const w of warnings) console.warn(`    ! ${w}`);
}
