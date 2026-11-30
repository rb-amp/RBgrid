#!/usr/bin/env node
/**
 * build-lang — the versioned language-pack set for the cloud and the GitHub release (operator 30.11:
 * the hub's kit carries English only; one optional pack lives on the hub, stored and served
 * COMPRESSED, and the web app unpacks it; packs are matched to the web-app version).
 *
 *   npm run build:lang   → build-lang/lang/<X.Y.Z>/index.json
 *                          build-lang/lang/<X.Y.Z>/<code>.<hash8>.json.gz   (one per language but English)
 *                          build-lang/rbgrid-lang_v<X.Y.Z>.zip              (lang/<X.Y.Z>/… for the release)
 *
 * - <X.Y.Z> = package.json version: one web-app version, one pack set.
 * - A pack file name carries the first 8 hex of its sha256 (of the .gz bytes), so a published file never changes; a
 *   translation fix without a new web-app version = a new file + a new index.json.
 * - The .gz bytes are what the cloud serves, what the browser checks/unpacks and what it stores on
 *   the hub unchanged (POST /api/system/lang?code=&sha256=). gzip from zlib is deterministic
 *   (mtime 0), so the same phrases always give the same bytes and sha256.
 * - Size guard: a compressed pack above LIMIT fails the build (the hub's LANG_MAX is 200 KB).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { writeZip } = require('./zip');

const ROOT = path.resolve(__dirname, '..');
const LOCALES = path.join(ROOT, 'src', 'i18n', 'locales');
const OUT = path.join(ROOT, 'build-lang');
const BUILTIN = 'en';
const LIMIT = 150 * 1024; // compressed bytes; the hub takes up to 200 KB
const version = require(path.join(ROOT, 'package.json')).version;

function phrasesOf(lang) {
  const dir = path.join(LOCALES, lang);
  const out = {};
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && !n.startsWith('_')).sort()) {
    const ns = f.slice(0, -5);
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) out[`${ns}.${k}`] = v;
  }
  return out;
}
const hashOf = (phrases) => crypto.createHash('sha1').update(JSON.stringify(phrases)).digest('hex').slice(0, 10);

const dirOut = path.join(OUT, 'lang', version);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(dirOut, { recursive: true });

const en = phrasesOf(BUILTIN);
const enKeys = Object.keys(en);
const enMeta = JSON.parse(fs.readFileSync(path.join(LOCALES, BUILTIN, '_meta.json'), 'utf8'));
const index = { builtin: BUILTIN, ui_version: version, languages: [{ code: BUILTIN, label: enMeta.label, intl: enMeta.intl, hash: hashOf(en) }] };
let failed = false;

for (const lang of fs.readdirSync(LOCALES).filter((d) => d !== BUILTIN && fs.statSync(path.join(LOCALES, d)).isDirectory()).sort()) {
  const meta = JSON.parse(fs.readFileSync(path.join(LOCALES, lang, '_meta.json'), 'utf8'));
  const phrases = phrasesOf(lang);
  const hash = hashOf(phrases);
  const raw = Buffer.from(JSON.stringify({ code: lang, label: meta.label, intl: meta.intl, hash, ui_version: version, phrases }));
  const gz = zlib.gzipSync(raw, { level: 9 });
  const sha256 = crypto.createHash('sha256').update(gz).digest('hex');
  const file = `${lang}.${sha256.slice(0, 8)}.json.gz`; // the name is checkable against the bytes
  fs.writeFileSync(path.join(dirOut, file), gz);
  const coverage = Math.floor((enKeys.filter((k) => k in phrases).length / enKeys.length) * 100);
  index.languages.push({
    code: lang, label: meta.label, intl: meta.intl, hash, file,
    bytes: gz.length, sha256, coverage,
  });
  const over = gz.length > LIMIT;
  failed = failed || over;
  console.log(`  ${lang}  ${String(raw.length).padStart(7)} B raw  ${String(gz.length).padStart(6)} B gz  ${coverage}%  ${file}${over ? '  ✖ over the limit' : ''}`);
}
if (failed) { console.error(`✖ a compressed pack is above ${LIMIT} B`); process.exit(1); }

fs.writeFileSync(path.join(dirOut, 'index.json'), JSON.stringify(index, null, 2) + '\n');
const zipName = `rbgrid-lang_v${version}.zip`;
writeZip(path.join(OUT, zipName), fs.readdirSync(dirOut).sort().map((f) => ({ name: `lang/${version}/${f}`, data: fs.readFileSync(path.join(dirOut, f)) })));
console.log(`✔ build-lang/lang/${version}/ (${index.languages.length - 1} pack(s)) + build-lang/${zipName}`);
