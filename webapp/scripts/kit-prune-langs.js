#!/usr/bin/env node
/**
 * The kit configurator build (build:kit-proto) ships only the languages whose packs carry the kit.* phrases.
 * public/static/lang now has de/es/fr/it/pt for the hub web app, but none of them translates kit.* yet: on /de/kit the
 * frame would mix German app phrases with English kit text. A pack without kit.* is dropped from the build and its
 * index, so the frame shows English, as every kit build before 02.12 did.
 *   node scripts/kit-prune-langs.js <build dir>
 */
const fs = require('fs');
const path = require('path');

const dir = path.join(process.argv[2] || 'build-kit-proto', 'static', 'lang');
const indexFile = path.join(dir, 'index.json');
if (!fs.existsSync(indexFile)) process.exit(0);
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
const kept = [];
for (const l of index.languages) {
  if (!l.file) { kept.push(l); continue; }
  const file = path.join(dir, l.file);
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
  const phrases = pack.phrases || pack;
  if (Object.keys(phrases).some((k) => k.startsWith('kit.'))) kept.push(l);
  else { fs.unlinkSync(file); console.log(`kit build: dropped ${l.code} (no kit.* phrases)`); }
}
fs.writeFileSync(indexFile, `${JSON.stringify({ ...index, languages: kept }, null, 2)}\n`);
