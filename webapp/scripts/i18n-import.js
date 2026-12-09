#!/usr/bin/env node
/**
 * i18n-import — bring a translated key set (a translator's <name>.<lang>.json, flat
 * "<ns>.<key>": "text") into src/i18n/locales/<lang>/<ns>.json, and check it by machine.
 *
 *   node scripts/i18n-import.js <file.json> <lang>      import + check (writes locales/<lang>/)
 *   node scripts/i18n-import.js --check <lang>          check locales/<lang>/ only
 *
 * Checks against English (src/i18n/locales/en):
 *   ERROR  key not in English · placeholder set differs ({n}…) · number set differs ·
 *          backtick tokens differ · a plural key without its _other · empty value
 *   WARN   a quoted UI label that doesn't read as that label · unit set differs · identical to English (not a name) · much longer than English on a short label ·
 *          English key not translated (falls back to English in the app)
 * Exit 1 on any ERROR. A report goes to i18n-check/<lang>.md (keys, EN, translation).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LOCALES = path.join(ROOT, 'src', 'i18n', 'locales');
const META = {
  de: { label: 'Deutsch', intl: 'de-DE' }, fr: { label: 'Français', intl: 'fr-FR' }, it: { label: 'Italiano', intl: 'it-IT' },
  es: { label: 'Español', intl: 'es-ES' }, pt: { label: 'Português', intl: 'pt-PT' }, ru: { label: 'Русский', intl: 'ru-RU' },
};

const args = process.argv.slice(2);
const checkOnly = args[0] === '--check';
const lang = checkOnly ? args[1] : args[1];
if (!/^[a-z]{2}$/.test(lang || '') || lang === 'en') { console.error('usage: i18n-import.js <file.json> <lang> | --check <lang>'); process.exit(2); }

function read(l) {
  const dir = path.join(LOCALES, l);
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) out[`${f.slice(0, -5)}.${k}`] = v;
  }
  return out;
}
const en = read('en');

if (!checkOnly) {
  const flat = JSON.parse(fs.readFileSync(path.resolve(args[0]), 'utf8'));
  const byNs = {};
  for (const [full, v] of Object.entries(flat)) {
    const i = full.indexOf('.');
    if (i < 1) { console.error(`✖ not "<ns>.<key>": ${full}`); process.exit(1); }
    (byNs[full.slice(0, i)] ||= {})[full.slice(i + 1)] = v;
  }
  const dir = path.join(LOCALES, lang);
  fs.mkdirSync(dir, { recursive: true });
  // Keep each namespace's keys in the English file's order, so diffs read side by side.
  const enOrder = (ns) => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(LOCALES, 'en', `${ns}.json`), 'utf8'))); } catch { return []; } };
  for (const [ns, o] of Object.entries(byNs)) {
    const order = enOrder(ns);
    // Plural forms English doesn't have (ru _few/_many, …) are never in a translator's file keyed by English:
    // keep the ones already in the pack, so an import can't turn a ru _few form into the _many one.
    const nsFile = path.join(dir, `${ns}.json`);
    const prev = fs.existsSync(nsFile) ? JSON.parse(fs.readFileSync(nsFile, 'utf8')) : {};
    for (const [k, v] of Object.entries(prev)) if (/_(zero|two|few|many)$/.test(k) && !(k in o) && order.includes(k.replace(/_[a-z]+$/, '_other'))) o[k] = v;
    const pl = (k) => { const m = /^(.*)_(zero|one|two|few|many|other)$/.exec(k); return m && order.includes(`${m[1]}_other`) ? `${m[1]}_other` : null; };
    const enIdx = (k) => { const i = order.indexOf(k); if (i >= 0) return i; const b = pl(k); return b ? order.indexOf(b) + 0.5 : Infinity; };
    const sorted = Object.fromEntries(Object.keys(o).sort((a, b) => enIdx(a) - enIdx(b)).map((k) => [k, o[k]]));
    fs.writeFileSync(path.join(dir, `${ns}.json`), JSON.stringify(sorted, null, 2) + '\n');
  }
  const metaFile = path.join(dir, '_meta.json');
  if (!fs.existsSync(metaFile)) {
    if (!META[lang]) { console.error(`✖ no label/intl known for ${lang}: write ${metaFile}`); process.exit(1); }
    fs.writeFileSync(metaFile, JSON.stringify(META[lang], null, 2) + '\n');
  }
  console.log(`imported ${Object.keys(flat).length} keys into ${path.relative(ROOT, dir)}/ (${Object.keys(byNs).length} namespaces)`);
}

// ---- check
const tr = read(lang);
const PLURAL = /_(zero|one|two|few|many|other)$/;
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
const ticks = (s) => (s.match(/`[^`]*`/g) || []).sort().join(' ');
// Numbers as written (the decimal separator may follow the language: 1.5 → 1,5); units apart, with word edges.
const nums = (s) => (s.replace(/\{\w+\}/g, '').replace(/(\d)[\s,.\u00a0\u202f'](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(',', '.')).sort().join(' ');
const units = (s) => (s.replace(/\{\w+\}/g, '').match(/(?<=\d\s?)(?:kWh|Wh|kW|kVA|VA|mA|A|V|W|Hz|°C)(?![A-Za-z])/g) || []).sort().join(' ');
// Strings that legitimately read the same in every language.
const sameOk = (v) => v.length <= 3 || /^\{\w+\}/.test(v) || /^[A-Z0-9][A-Za-z0-9\-+/ .]*$/.test(v) && !/\s[a-z]{3,}/.test(v);
const SHORT = /\.(title|label|btn\w*|tab\w*|col\w*|chip\w*|nav\w*|action\w*|save|cancel|close|add|delete|edit)$/i;

const errors = [];
const warns = [];
for (const [k, v] of Object.entries(tr)) {
  const e = en[k];
  if (e === undefined) {
    const base = k.replace(PLURAL, '');
    if (!(PLURAL.test(k) && Object.keys(en).some((x) => x.replace(PLURAL, '') === base))) { errors.push([k, 'not in English', '', v]); continue; }
  }
  if (typeof v !== 'string' || !v.trim()) { errors.push([k, 'empty', e, v]); continue; }
  const ref = e ?? en[`${k.replace(PLURAL, '')}_other`] ?? '';
  if (vars(v) !== vars(ref)) errors.push([k, `placeholders ${vars(ref) || '∅'} → ${vars(v) || '∅'}`, ref, v]);
  // A value glued to the text before/after it (« in a row») keeps its edge space, unless it opens with punctuation.
  const edge = (x) => `${/^\s/.test(x) ? 's' : ''}|${/\s$/.test(x) ? 's' : ''}`;
  if (edge(v) !== edge(ref) && !/^[,.;:!?)]/.test(v)) errors.push([k, `edge spaces ${JSON.stringify(edge(ref))} → ${JSON.stringify(edge(v))}`, ref, v]);
  if (ticks(v) !== ticks(ref)) errors.push([k, 'backtick tokens differ', ref, v]);
  if (!PLURAL.test(k) && nums(v) !== nums(ref)) errors.push([k, `numbers ${nums(ref) || '∅'} → ${nums(v) || '∅'}`, ref, v]);
  if (units(v) !== units(ref)) warns.push([k, `units ${units(ref) || '∅'} → ${units(v) || '∅'}`, ref, v]);
  if (e !== undefined && v === e && !sameOk(v) && v.split(' ').length > 1) warns.push([k, 'same as English', e, v]);
  if (e !== undefined && SHORT.test(k) && e.length <= 24 && v.length > Math.max(e.length * 1.7, e.length + 10)) warns.push([k, `long label ${e.length} → ${v.length}`, e, v]);
}
// A quoted UI label («Point settings») should read as that label does in this language.
const QUOTE = /[«“„"]([^«»“”„"]{2,60})[»”“"]/g;
const byLabel = new Map();
for (const [k, v] of Object.entries(en)) { const a = byLabel.get(v.trim()) || []; a.push(k); byLabel.set(v.trim(), a); }
for (const [k, v] of Object.entries(tr)) {
  const eq = [...(en[k] || '').matchAll(QUOTE)].map((m) => m[1].trim());
  const tq = [...v.matchAll(QUOTE)].map((m) => m[1].trim());
  if (!eq.length || eq.length !== tq.length) continue;
  eq.forEach((a, i) => {
    const keys = byLabel.get(a);
    if (keys && !keys.some((x) => (tr[x] || '').trim() === tq[i])) warns.push([k, `quoted label «${tq[i]}» ≠ the label «${keys.map((x) => tr[x]).filter(Boolean)[0] ?? '?'}»`, en[k], v]);
  });
}
for (const k of Object.keys(tr).filter((x) => /_one$/.test(x))) if (!(k.replace(/_one$/, '_other') in tr)) errors.push([k, 'plural without _other', en[k], tr[k]]);
const missing = Object.keys(en).filter((k) => !(k in tr) && !(PLURAL.test(k) && Object.keys(tr).some((x) => x.replace(PLURAL, '') === k.replace(PLURAL, ''))));

const coverage = Math.floor(((Object.keys(en).length - missing.length) / Object.keys(en).length) * 100);
const outDir = path.join(ROOT, 'i18n-check');
fs.mkdirSync(outDir, { recursive: true });
const row = ([k, why, e, v]) => `| \`${k}\` | ${why} | ${String(e ?? '').replace(/\|/g, '\\|')} | ${String(v ?? '').replace(/\|/g, '\\|')} |`;
fs.writeFileSync(path.join(outDir, `${lang}.md`), [
  `# ${lang}: ${Object.keys(tr).length} keys, coverage ${coverage}%, ${errors.length} errors, ${warns.length} warnings, ${missing.length} untranslated`,
  '', '## Errors', '', '| key | why | English | translation |', '|---|---|---|---|', ...errors.map(row),
  '', '## Warnings', '', '| key | why | English | translation |', '|---|---|---|---|', ...warns.map(row),
  '', '## Untranslated (English shows)', '', ...missing.map((k) => `- \`${k}\``), '',
].join('\n'));
console.log(`${lang}: ${Object.keys(tr).length} keys · coverage ${coverage}% · ${errors.length} errors · ${warns.length} warnings · ${missing.length} untranslated → i18n-check/${lang}.md`);
process.exit(errors.length ? 1 : 0);
