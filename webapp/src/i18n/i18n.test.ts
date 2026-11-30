/**
 * Phrase-file integrity: every language covers the default catalog, every literal t('…') key
 * used in src exists, placeholders match across languages, the generated indexes are fresh.
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import ru from './locales/ru';
import en from './locales/en';
import zlib from 'zlib';
import { TextDecoder as NodeTextDecoder } from 'util';
import { DecompressionStream as NodeDecompressionStream } from 'stream/web';
import { t, setLang, intlLocale, langFromDevice, setHubLangStore, getLang, resetLangRepoForTests, HubLangStore } from './i18n';

// jsdom has neither; the browsers the app supports have both.
Object.assign(globalThis, { TextDecoder: (globalThis as { TextDecoder?: unknown }).TextDecoder ?? NodeTextDecoder, DecompressionStream: NodeDecompressionStream });

const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (k: string) => k.replace(PLURAL, '');
const keysOf = (c: Record<string, string>) => new Set(Object.keys(c).map(base));
const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

function srcFiles(dir: string, out: string[] = []): string[] {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { if (f !== 'locales') srcFiles(p, out); }
    else if (/\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}

describe('phrase catalogs', () => {
  it('en covers every ru phrase (plural forms compared by base key)', () => {
    const missing = Array.from(keysOf(ru)).filter((k) => !keysOf(en).has(k));
    expect(missing).toEqual([]);
  });

  it('no stray en phrases', () => {
    const extra = Array.from(keysOf(en)).filter((k) => !keysOf(ru).has(k));
    expect(extra).toEqual([]);
  });

  it('placeholders match between languages', () => {
    const bad = Object.keys(ru).filter((k) => !PLURAL.test(k) && en[k] !== undefined && vars(ru[k]) !== vars(en[k]));
    expect(bad).toEqual([]);
  });

  it('every literal t()/tCode() key used in src exists in ru', () => {
    const used = new Set<string>();
    for (const f of srcFiles(path.join(__dirname, '..'))) {
      const s = fs.readFileSync(f, 'utf8');
      const re = /\bt\(\s*'([a-zA-Z][\w]*\.[\w.]+)'/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) used.add(m[1]);
    }
    const known = keysOf(ru);
    expect(Array.from(used).filter((k) => !known.has(k))).toEqual([]);
  });

  it('every language has _meta.json and a repository pack', () => {
    const repo = JSON.parse(fs.readFileSync(path.join(__dirname, '../../public/static/lang/index.json'), 'utf8'));
    expect(repo.builtin).toBe('en');
    const dirs = fs.readdirSync(path.join(__dirname, 'locales')).filter((d) => fs.statSync(path.join(__dirname, 'locales', d)).isDirectory());
    for (const d of dirs) expect(fs.existsSync(path.join(__dirname, 'locales', d, '_meta.json'))).toBe(true);
    expect(repo.languages.map((l: { code: string }) => l.code).sort()).toEqual(dirs.sort());
  });

  // Translated languages beyond ru may lag English (a missing key reads English), but never
  // carry a key English doesn't have, nor different placeholders.
  const others = fs.readdirSync(path.join(__dirname, 'locales')).filter((d) => !['en', 'ru'].includes(d) && fs.statSync(path.join(__dirname, 'locales', d)).isDirectory());
  const catalogOf = (lang: string): Record<string, string> => {
    const dir = path.join(__dirname, 'locales', lang);
    const out: Record<string, string> = {};
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && !n.startsWith('_'))) {
      for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Record<string, string>)) out[`${f.slice(0, -5)}.${k}`] = v;
    }
    return out;
  };
  it.each(others.length ? others : ['(none yet)'])('%s: no stray keys, placeholders as in English', (lang) => {
    if (lang === '(none yet)') return;
    const c = catalogOf(lang);
    expect(Array.from(keysOf(c)).filter((k) => !keysOf(en).has(k))).toEqual([]);
    const enOf = (k: string) => en[k] ?? en[`${base(k)}_other`];
    expect(Object.keys(c).filter((k) => enOf(k) !== undefined && vars(c[k]) !== vars(enOf(k)))).toEqual([]);
  });

  it('generated indexes are fresh (npm run i18n:index)', () => {
    expect(() => execFileSync('node', [path.join(__dirname, '../../scripts/i18n-index.js'), '--check'])).not.toThrow();
  });
});

describe('t()', () => {
  afterAll(() => setLang('ru'));
  it('interpolates, falls back to the key, switches language and locale', async () => {
    expect(t('shell.themeIs', { theme: 'x' })).toBe('Тема: x');
    expect(t('nope.missing')).toBe('nope.missing');
    await setLang('en');
    expect(t('shell.navOverview')).toBe('Overview');
    expect(intlLocale()).toBe('en-GB');
  });
});

describe('language packs (English built in, one alternative at a time)', () => {
  const pack = (code: string, hash: string, ui_version?: string) =>
    ({ code, label: code.toUpperCase(), intl: `${code}-XX`, hash, ...(ui_version ? { ui_version } : {}), phrases: { 'shell.navOverview': `${code}:${hash}` } });
  const bytes = (o: unknown) => new Uint8Array(Buffer.from(JSON.stringify(o)));
  const gz = (o: unknown) => new Uint8Array(zlib.gzipSync(Buffer.from(JSON.stringify(o))));
  const res = (b: Uint8Array | null) => (b ? { ok: true, arrayBuffer: async () => b.slice().buffer, json: async () => JSON.parse(Buffer.from(b).toString()) } : { ok: false });
  /** A repository: index.json + files by name; anything else 404. */
  const repo = (files: Record<string, Uint8Array>) => jest.fn(async (url: string) => res(files[String(url).split('/').pop()!] ?? null));
  const index = (...langs: object[]) => bytes({ builtin: 'en', languages: [{ code: 'en', label: 'English', intl: 'en-GB' }, ...langs] });
  const hub = (code: string | null, sha: string | null, stored?: Uint8Array) => {
    const put = jest.fn(async (..._a: unknown[]) => undefined);
    const get = jest.fn(async () => stored ?? null);
    const store: HubLangStore = { info: async () => ({ code, sha256: sha }), get, put };
    return { store, put, get };
  };
  const realFetch = global.fetch;
  beforeEach(() => resetLangRepoForTests());
  afterEach(async () => { global.fetch = realFetch; setHubLangStore(null); localStorage.clear(); delete process.env.REACT_APP_UI_VERSION; await setLang('ru'); });

  it('loads a plain-JSON pack from the repository, keeps only the last one in this browser', async () => {
    global.fetch = repo({ 'de.json': bytes(pack('de', 'h1')), 'fr.json': bytes(pack('fr', 'h1')) }) as never;
    await setLang('de');
    expect(t('shell.navOverview')).toBe('de:h1');
    expect(t('shell.navHistory')).toBe('History'); // missing in the pack → English
    await setLang('fr');
    expect(JSON.parse(localStorage.getItem('rbgrid.langpack')!).code).toBe('fr');
  });

  it('reads the versioned index and unpacks a gzip pack (build:lang)', async () => {
    global.fetch = repo({ 'index.json': index({ code: 'de', label: 'Deutsch', intl: 'de-DE', hash: 'h2', file: 'de.h2.json.gz', sha256: 'S2' }), 'de.h2.json.gz': gz(pack('de', 'h2')) }) as never;
    await setLang('de');
    expect(t('shell.navOverview')).toBe('de:h2');
  });

  it('a hub that holds this version\'s pack serves it; nothing is fetched or stored', async () => {
    const h = hub('it', 'S3', gz(pack('it', 'h3')));
    const f = repo({ 'index.json': index({ code: 'it', label: 'Italiano', intl: 'it-IT', hash: 'h3', file: 'it.h3.json.gz', sha256: 'S3' }) });
    global.fetch = f as never;
    setHubLangStore(h.store);
    await setLang('it');
    expect(t('shell.navOverview')).toBe('it:h3');
    expect(f.mock.calls.map((c) => String(c[0]))).not.toContainEqual(expect.stringContaining('it.h3'));
    expect(h.put).not.toHaveBeenCalled();
  });

  it('after a web-app update the hub\'s older pack is replaced by this version\'s, gzip bytes as published', async () => {
    const fresh = gz(pack('es', 'new'));
    const h = hub('es', 'OLD', gz(pack('es', 'old')));
    global.fetch = repo({ 'index.json': index({ code: 'es', label: 'Español', intl: 'es-ES', hash: 'new', file: 'es.new.json.gz', sha256: 'NEW' }), 'es.new.json.gz': fresh }) as never;
    setHubLangStore(h.store);
    await setLang('es');
    expect(t('shell.navOverview')).toBe('es:new');
    await new Promise((r) => setTimeout(r, 0));
    expect(h.put).toHaveBeenCalledWith('es', fresh, 'NEW');
  });

  it('switching language stores the new pack in place of the hub\'s', async () => {
    const nl = gz(pack('nl', 'h5'));
    const h = hub('ru', 'R', undefined);
    global.fetch = repo({ 'index.json': index({ code: 'nl', label: 'Nederlands', intl: 'nl-NL', hash: 'h5', file: 'nl.h5.json.gz', sha256: 'N5' }), 'nl.h5.json.gz': nl }) as never;
    setHubLangStore(h.store);
    await setLang('nl');
    await new Promise((r) => setTimeout(r, 0));
    expect(h.put).toHaveBeenCalledWith('nl', nl, 'N5');
  });

  it('offline: the hub\'s older pack still beats English', async () => {
    const h = hub('pl', 'OLD', gz(pack('pl', 'old')));
    global.fetch = jest.fn(async () => { throw new Error('offline'); }) as never;
    setHubLangStore(h.store);
    await setLang('pl');
    expect(t('shell.navOverview')).toBe('pl:old');
  });

  it('firmware that does not take compressed packs: nothing is stored on the hub', async () => {
    const put = jest.fn(async () => undefined);
    global.fetch = repo({ 'index.json': index({ code: 'cs', label: 'Čeština', intl: 'cs-CZ', hash: 'h6', file: 'cs.h6.json.gz', sha256: 'C6' }), 'cs.h6.json.gz': gz(pack('cs', 'h6')) }) as never;
    setHubLangStore({ info: async () => null, get: async () => null, put });
    await setLang('cs');
    await new Promise((r) => setTimeout(r, 0));
    expect(t('shell.navOverview')).toBe('cs:h6');
    expect(put).not.toHaveBeenCalled();
  });

  it('a pack built for a newer web app is not used', async () => {
    process.env.REACT_APP_UI_VERSION = '1.3.4';
    global.fetch = repo({ 'sv.json': bytes(pack('sv', 'h7', '1.4.0')) }) as never;
    await setLang('sv');
    expect(getLang()).toBe('en');
  });

  it('no pack anywhere → English, never a blank UI', async () => {
    global.fetch = jest.fn(async () => ({ ok: false })) as never;
    await setLang('pt');
    expect(getLang()).toBe('en');
    expect(t('shell.navOverview')).toBe('Overview');
  });
});

describe('device language code', () => {
  it('maps hub codes to supported languages, ignores the rest', () => {
    expect(langFromDevice('EN')).toBe('en');
    expect(langFromDevice('ru')).toBe('ru');
    expect(langFromDevice('DE')).toBe('de'); // any ISO 639-1 code — packs decide what exists
    expect(langFromDevice('deu')).toBeNull();
    expect(langFromDevice('')).toBeNull();
    expect(langFromDevice(undefined)).toBeNull();
  });
});
