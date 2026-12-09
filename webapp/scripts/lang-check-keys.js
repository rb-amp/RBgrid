#!/usr/bin/env node
/**
 * lang-check-keys — turn lang-check's layout findings (rendered text of an element that overflowed or wrapped)
 * back into pack keys, per language, so a translator gets keys, not screenshots.
 *
 *   node scripts/lang-check-keys.js <lang-check OUT dir> > flags.json
 *     → { "<lang>": { "<ns>.<key>": ["wrapped@390 dashboard", …] }, "_unmatched": { "<lang>": [ "<text> (<finding>)" ] } }
 *
 * Match: the element's text equals a pack value, or a value with its {placeholders} as wildcards matches the
 * whole text, or (for elements holding several strings) the text starts with a value of ≥ 4 characters.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const LOCALES = path.join(ROOT, 'src', 'i18n', 'locales');
const dir = process.argv[2];
if (!dir) { console.error('usage: lang-check-keys.js <dir>'); process.exit(2); }

function read(l) {
  const out = {};
  for (const f of fs.readdirSync(path.join(LOCALES, l)).filter((n) => n.endsWith('.json') && !n.startsWith('_')))
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(LOCALES, l, f), 'utf8')))) if (typeof v === 'string') out[`${f.slice(0, -5)}.${k}`] = v;
  return out;
}
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');

const result = { _unmatched: {} };
for (const lang of fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory())) {
  const pack = { ...read('en'), ...(lang === 'en' ? {} : read(lang)) };
  const exact = new Map();
  const tmpl = [];
  for (const [k, v0] of Object.entries(pack)) {
    const v = norm(v0);
    if (!v) continue;
    if (/\{[^}]+\}/.test(v)) tmpl.push([k, new RegExp('^' + v.split(/\{[^}]+\}/).map(esc).join('.{1,40}?') + '$')]);
    else (exact.get(v) || exact.set(v, []).get(v)).push(k);
  }
  const byLen = [...exact.keys()].filter((v) => v.length >= 4).sort((a, b) => b.length - a.length);
  const flags = (result[lang] = {});
  const un = (result._unmatched[lang] = []);
  for (const f of fs.readdirSync(path.join(dir, lang)).filter((n) => n.endsWith('.json'))) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, lang, f), 'utf8'));
    for (const kind of ['ellipsis', 'clipped', 'spill', 'wrapped']) {
      for (const text0 of p[kind] || []) {
        const text = norm(text0);
        const where = `${kind}@${p.width} ${p.page}`;
        let keys = exact.get(text) || tmpl.filter(([, re]) => re.test(text)).map(([k]) => k);
        if (!keys.length) { const pre = byLen.find((v) => text.startsWith(v)); if (pre) keys = exact.get(pre); }
        if (!keys.length) { un.push(`${text} (${where})`); continue; }
        for (const k of keys) (flags[k] ||= []).includes(where) || flags[k].push(where);
      }
    }
  }
  result._unmatched[lang] = [...new Set(un)];
}
process.stdout.write(JSON.stringify(result, null, 1) + '\n');
