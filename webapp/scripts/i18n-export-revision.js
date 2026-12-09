#!/usr/bin/env node
/**
 * i18n-export-revision — the whole interface for a translator's revision pass, one file per language,
 * each key with its English, the current translation and a length budget.
 *
 *   node scripts/i18n-export-revision.js <outDir> <tag> [layoutFlags.json]
 *     → <outDir>/rbgrid-webapp-ui-<tag>.<lang>.json for ru de fr it es pt
 *       { "<ns>.<key>": { "wave": 1-5, "en": …, "cur": … | null, "kind": "short|line|text", "max": n, "hard": bool, "layout": [..]? } }
 *
 * The budget is in characters, measured against the English, because the layout was drawn for English:
 *   short  one label (≤ 30 chars, not a sentence): a button, tab, chip, table header, field label, menu item.
 *          max = max(en + 8, ⌈en × 1.6⌉), soft; HARD max(en + 4, ⌈en × 1.3⌉) when the layout probe saw this key's
 *          box overflow or wrap in any language (a box of fixed width — the measured tight spots).
 *   line   a title or one-line hint (≤ 80 chars) → max = ⌈en × 1.4⌉ + 4. It may wrap on a phone; soft.
 *   text   a paragraph; it wraps → max = ⌈en × 1.6⌉, soft (a guide against padding, not a layout limit).
 * The real acceptance is scripts/lang-check.mjs on the imported packs: every page, both widths.
 * layoutFlags.json (optional): { "<lang>": { "<key>": ["wrapped@390 dashboard", …] } } from the current packs.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LOCALES = path.join(ROOT, 'src', 'i18n', 'locales');
const LANGS = ['ru', 'de', 'fr', 'it', 'es', 'pt'];
// Revision order: what a user sees first goes first. A namespace not listed falls into wave 4.
const WAVES = {
  1: 'common shell dashboard cards legend units pointTile flow overview displayMode scenario scene demo siteName grid gridPanel statClass names misc zone role roleHint form groups appliance evPanel point kiosk access',
  2: 'economics tariffs quickTariff prices priceLog peaks planType history events rules reconcile csv hunt',
  3: 'onboarding setup devices addmod unitParams board nodes stations bind sct config configEditor time hubTime network connect ap security ui search led i2cBus telemetry qbit',
  4: 'hubFw modfw backup admin hubLog mqttCa mqttBroker ha cors help ai',
  5: 'kit',
};
const waveOf = (k) => { const ns = k.slice(0, k.indexOf('.')); for (const [w, l] of Object.entries(WAVES)) if (l.split(' ').includes(ns)) return +w; return 4; };

const [outDir, tag, flagsFile] = process.argv.slice(2);
if (!outDir || !tag) { console.error('usage: i18n-export-revision.js <outDir> <tag> [layoutFlags.json]'); process.exit(2); }
const flags = flagsFile ? JSON.parse(fs.readFileSync(flagsFile, 'utf8')) : {};

function read(l) {
  const out = {};
  const dir = path.join(LOCALES, l);
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) out[`${f.slice(0, -5)}.${k}`] = v;
  }
  return out;
}

// Characters as the reader sees them: a {placeholder} counts as the 4-5 characters it usually renders to.
const visible = (s) => [...s.replace(/\{[^}]+\}/g, '0000')].length;

function budget(en, tight) {
  const n = visible(en);
  const sentence = /[.!?…:]\s|[.!?]$/.test(en.trim());
  if (n <= 30 && !sentence && !en.includes('\n')) {
    // A label in a box the probe saw overflow in some language: the English length + 30 % is the limit.
    if (tight) return { kind: 'short', max: Math.max(n + 4, Math.ceil(n * 1.3)), hard: true };
    return { kind: 'short', max: Math.max(n + 8, Math.ceil(n * 1.6)), hard: false };
  }
  if (n <= 80) return { kind: 'line', max: Math.ceil(n * 1.4) + 4, hard: !!tight };
  return { kind: 'text', max: Math.ceil(n * 1.6), hard: false };
}

const en = read('en');
fs.mkdirSync(outDir, { recursive: true });
const report = [];
for (const lang of LANGS) {
  const cur = read(lang);
  const out = {};
  let over = 0, overHard = 0, missing = 0;
  for (const [k, e] of Object.entries(en)) {
    const tight = ['en', ...LANGS].some((l) => flags[l] && flags[l][k]);
    const b = budget(e, tight);
    const c = k in cur ? cur[k] : null;
    const row = { wave: waveOf(k), en: e, cur: c, ...b };
    if (c == null) missing++;
    else if (visible(c) > b.max) { over++; if (b.hard) overHard++; row.curOver = visible(c); }
    if (flags[lang] && flags[lang][k]) row.layout = flags[lang][k];
    out[k] = row;
  }
  const file = path.join(outDir, `rbgrid-webapp-ui-${tag}.${lang}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
  report.push(`${lang}: ${Object.keys(out).length} keys · no translation yet ${missing} · current over budget ${over} (on short labels ${overHard}) → ${file}`);
}
console.log(report.join('\n'));
