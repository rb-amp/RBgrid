/**
 * i18n core — phrase files compiled per language (operator 2026-10-13), English built in and the
 * interface language taken from the HUB (operator 18.10: one device, one user, one language).
 *
 * - Phrase files: src/i18n/locales/<lang>/<namespace>.json — flat {"key": "text"} per namespace.
 *   `npm run i18n:index` regenerates locales/<lang>/index.ts and the language repository
 *   public/static/lang/ (index.json + one <lang>.json pack per language other than English).
 * - English ships in the main bundle. Any other language is ONE pack loaded on demand:
 *   this browser's cache (only ONE alternative language is kept) → the hub's stored pack when the
 *   app is served by a hub that takes compressed packs → the repository. A pack fetched from the
 *   repository by a hub-served app is stored on the hub (replacing the previous one).
 * - The repository (operator 30.11): REACT_APP_LANG_REPO (may hold "{version}" = this app's
 *   REACT_APP_UI_VERSION; the hub kit points at the cloud's lang/<X.Y.Z>/), default
 *   <app>/static/lang. index.json lists each language's file, hash, sha256 and coverage; a pack
 *   file is plain JSON or gzip (<code>.<hash8>.json.gz from `npm run build:lang`), told apart by
 *   its first bytes and unpacked here (DecompressionStream). The hub stores the gzip bytes as they
 *   are, and the app re-stores them when the hub's sha256 differs from this version's index —
 *   so a web-app update brings the hub's language pack along on the first open with internet.
 *   A pack built for a NEWER web app than this one is not used.
 * - Which language: the hub's system.language (DeviceLanguage). Not set → the browser's language
 *   if a pack exists → English. `?lang=xx` in the URL overrides for this tab (review / screenshots).
 * - Adding a language = a phrase folder + `npm run i18n:index` + publishing public/static/lang/ — no
 *   firmware release (the hub stores a code, never text). Keys missing in an older pack read English.
 * - t(key, vars): "{name}" interpolation; plurals via Intl.PluralRules — keys "<key>_one",
 *   "_few", "_many", "_other", selected by vars.count. Missing key → English → the key itself.
 * - Numbers/dates: intlLocale() = the viewer's FORMAT choice («Настройки → Интерфейс») or the
 *   language's; plural forms always follow the LANGUAGE.
 */
import enCatalog from './locales/en';

/** ISO 639-1 code, lower case ("en", "ru", "de"…). */
export type Lang = string;
export type Catalog = Record<string, string>;
type Vars = Record<string, string | number | null | undefined>;

export const DEFAULT_LANG: Lang = 'en';
export interface LangInfo {
  code: Lang;
  /** The language in its own name («Русский»). */
  label: string;
  intl: string;
  /** Pack version (hash of its phrases). */
  hash?: string;
  /** Pack file in the repository (absent for the built-in language). */
  file?: string;
  bytes?: number;
  /** SHA-256 of the pack file's bytes (the gzip set from build:lang). */
  sha256?: string;
  /** Share of the English phrases this pack translates, %. */
  coverage?: number;
}
const BUILTIN: LangInfo = { code: 'en', label: 'English', intl: 'en-GB' };

/** A stored language pack (repository / hub / this browser). */
export interface LangPack { code: Lang; label: string; intl: string; hash?: string; ui_version?: string; phrases: Catalog }

/** The hub's one stored pack, compressed (firmware whose GET /api/system/lang says "encoding":"gzip"); set by DeviceLanguage. */
export interface HubLangStore {
  /** Which pack the hub holds and the sha256 of its stored bytes; null when it can't be read. */
  info(): Promise<{ code: Lang | null; sha256?: string | null } | null>;
  /** The stored gzip bytes, null when absent. */
  get(code: Lang): Promise<Uint8Array | null>;
  /** Store these gzip bytes (the hub checks sha256 when given) in place of the previous pack. */
  put(code: Lang, gz: Uint8Array, sha256?: string): Promise<void>;
}

const PACK_KEY = 'rbgrid.langpack';     // the ONE alternative language kept in this browser
const HUB_LANG_KEY = 'rbgrid.hubLang';  // the hub's language as last seen (first paint, no flash)
const FORMAT_KEY = 'rbgrid.format';

/** Number/date formats a viewer can pick; 'auto' = the interface language's. */
export const FORMATS: string[] = ['auto', 'ru-RU', 'en-GB', 'en-US', 'de-DE'];
let numFormat = 'auto';
try { const f = localStorage.getItem(FORMAT_KEY); if (f && FORMATS.includes(f)) numFormat = f; } catch { /* storage unavailable */ }

/** This web app's version (X.Y.Z): picks the repository folder and rejects packs built for a newer app. */
const uiVersion = (): string => process.env.REACT_APP_UI_VERSION || '';
const repoBase = (): string =>
  (process.env.REACT_APP_LANG_REPO || `${process.env.PUBLIC_URL || ''}/static/lang`).replace('{version}', uiVersion()).replace(/\/$/, '');
const registry = new Map<Lang, LangPack>([['en', { ...BUILTIN, phrases: enCatalog }]]);
let available: LangInfo[] = [BUILTIN];
let hubStore: HubLangStore | null = null;
let lang: Lang = DEFAULT_LANG;
let catalog: Catalog = enCatalog;
let intlOfLang = BUILTIN.intl;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const isLangCode = (v: unknown): v is Lang => typeof v === 'string' && /^[a-z]{2}$/.test(v);

/** Hub code ("EN", "ru", "" …) → a language code, or null when not set / not a code. */
export function langFromDevice(code: unknown): Lang | null {
  const c = typeof code === 'string' ? code.trim().toLowerCase() : '';
  return isLangCode(c) ? c : null;
}

/** Languages there are packs for (repository index), the built-in one first. */
export const getLanguages = (): LangInfo[] => available;

/** A pack known without the network (tests register Russian; a loaded pack registers itself). */
export function registerCatalog(pack: LangPack): void { registry.set(pack.code, pack); pinned.add(pack.code); }
/** Packs registered in code (tests), never replaced from the repository. */
const pinned = new Set<Lang>();

/** Set by DeviceLanguage when the app is served by a hub that can store a language pack. */
export function setHubLangStore(store: HubLangStore | null): void {
  hubStore = store;
  // A hub that holds no pack, or an older one, gets the language in use now.
  if (store && lang !== BUILTIN.code) void entryOf(lang).then((e) => syncHub(lang, e));
}

function readCachedPack(): LangPack | null {
  try { const p = JSON.parse(localStorage.getItem(PACK_KEY) || 'null'); return p && isLangCode(p.code) && p.phrases ? p : null; } catch { return null; }
}
function cachePack(pack: LangPack): void {
  try { localStorage.setItem(PACK_KEY, JSON.stringify(pack)); } catch { /* quota / storage off */ }
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}

async function fetchBytes(url: string): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch { return null; }
}

const isGzip = (b: Uint8Array): boolean => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

/** gzip → bytes with the browser's own DecompressionStream (no library in the bundle). */
async function gunzip(gz: Uint8Array): Promise<Uint8Array> {
  const DS = (globalThis as { DecompressionStream?: new (f: string) => { writable: WritableStream<Uint8Array>; readable: ReadableStream<Uint8Array> } }).DecompressionStream;
  if (!DS) throw new Error('this browser cannot unpack a language pack');
  const ds = new DS('gzip');
  const w = ds.writable.getWriter();
  const written = w.write(gz).then(() => w.close());
  const reader = ds.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    parts.push(value); size += value.length;
  }
  await written;
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** A pack file's bytes (gzip or plain JSON) → the pack; null when it isn't one. */
async function decodePack(bytes: Uint8Array | null): Promise<LangPack | null> {
  if (!bytes) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(isGzip(bytes) ? await gunzip(bytes) : bytes)) as LangPack;
    return p && isLangCode(p.code) && p.phrases ? p : null;
  } catch { return null; }
}

/** "1.3.10" > "1.3.9"; a missing version never counts as newer. */
function newerThanApp(v?: string): boolean {
  const app = uiVersion();
  if (!v || !app) return false;
  const a = v.split(/[.+-]/).slice(0, 3).map(Number);
  const b = app.split(/[.+-]/).slice(0, 3).map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}
const usable = (p: LangPack | null): p is LangPack => !!p && !newerThanApp(p.ui_version);

let indexReq: Promise<LangInfo[]> | null = null;

/** Read the repository index (which languages exist); a stale cached pack is dropped. */
export function loadLanguageIndex(): Promise<LangInfo[]> {
  if (!indexReq) {
    indexReq = readIndex();
    void indexReq.then((l) => { if (l.length < 2) indexReq = null; }); // offline / no index → ask again next time
  }
  return indexReq;
}

async function readIndex(): Promise<LangInfo[]> {
  const idx = await fetchJson<{ languages?: LangInfo[] }>(`${repoBase()}/index.json`);
  const list = (idx?.languages ?? []).filter((l) => isLangCode(l.code) && l.label);
  if (list.length) {
    available = [BUILTIN, ...list.filter((l) => l.code !== BUILTIN.code)];
    const cached = readCachedPack();
    const fresh = cached && list.find((l) => l.code === cached.code)?.hash;
    if (cached && fresh && cached.hash !== fresh) {
      try { localStorage.removeItem(PACK_KEY); } catch { /* ignore */ }
      if (registry.get(cached.code)?.hash === cached.hash) registry.delete(cached.code);
    }
    // The language in use came from an older pack (cache / hub before an update): take this version's.
    const cur = list.find((l) => l.code === lang);
    const inUse = registry.get(lang);
    if (cur && lang !== BUILTIN.code && !pinned.has(lang) && inUse?.hash && inUse.hash !== cur.hash) {
      registry.delete(lang);
      void setLang(lang);
    }
    emit();
  }
  return available;
}

/** This version's index entry for a language; undefined when the index can't be had in time. */
async function entryOf(code: Lang): Promise<LangInfo | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<LangInfo[]>((res) => { timer = setTimeout(() => res(available), 4000); });
  const list = await Promise.race([loadLanguageIndex(), timeout]);
  clearTimeout(timer);
  return list.find((l) => l.code === code && l.code !== BUILTIN.code);
}

/** The pack file from the repository: its bytes (kept for the hub when gzip) and the pack. */
async function fetchPack(code: Lang, entry?: LangInfo): Promise<{ pack: LangPack; gz: Uint8Array | null } | null> {
  const bytes = await fetchBytes(`${repoBase()}/${entry?.file || `${code}.json`}`);
  const pack = await decodePack(bytes);
  return pack && bytes ? { pack, gz: isGzip(bytes) ? bytes : null } : null;
}

/** Make the hub hold this version's pack for `code` (after an update, or when it holds another). */
async function syncHub(code: Lang, entry?: LangInfo, gz?: Uint8Array | null): Promise<void> {
  const store = hubStore;
  if (!store || code === BUILTIN.code || !entry?.sha256) return;
  const info = await store.info().catch(() => null);
  if (!info || (info.code === code && info.sha256 === entry.sha256)) return;
  const bytes = gz ?? (await fetchPack(code, entry))?.gz;
  if (bytes) await store.put(code, bytes, entry.sha256).catch(() => undefined);
}

/** In the background: the hub gets this version's pack for `code` when it holds another/older one. */
function syncHubLater(code: Lang): void {
  if (hubStore && code !== BUILTIN.code) void entryOf(code).then((e) => syncHub(code, e));
}

async function loadPack(code: Lang): Promise<LangPack> {
  // In memory or in this browser: at once (first paint); readIndex() replaces it if it is stale.
  const known = registry.get(code);
  if (usable(known ?? null)) { syncHubLater(code); return known!; }
  const cached = readCachedPack();
  if (cached?.code === code && usable(cached)) { registry.set(code, cached); syncHubLater(code); return cached; }

  const entry = await entryOf(code);
  const store = hubStore;
  const info = store ? await store.info().catch(() => null) : null;
  const onHub = async () => (store && info?.code === code ? decodePack(await store.get(code).catch(() => null)) : null);
  let pack: LangPack | null = null;
  // The hub's pack when it is this version's (or the index can't be had); else the repository's.
  if (info?.code === code && (!entry || (entry.sha256 && info.sha256 === entry.sha256))) pack = await onHub();
  if (!usable(pack)) {
    const got = await fetchPack(code, entry);
    pack = got?.pack ?? null;
    if (usable(pack)) void syncHub(code, entry, got?.gz);
  }
  if (!usable(pack)) pack = await onHub(); // offline: the hub's older pack still beats English
  if (!usable(pack)) throw new Error(`no language pack «${code}»`);
  cachePack(pack); // replaces the previous alternative language
  registry.set(code, pack);
  return pack;
}

export const getLang = (): Lang => lang;
/** The interface language's own Intl locale (plural rules, the «auto» format). */
export const langIntl = (): string => intlOfLang;
/** Locale for numbers and dates: the viewer's format choice, else the language's. */
export const intlLocale = (): string => (numFormat !== 'auto' ? numFormat : langIntl());
/** Dates: month and weekday names in the INTERFACE language, the rest (12/24 h, region) by the
 *  chosen format — EN with «de-DE» read «16. Okt.» (3φ audit L3P-20); now «16 Oct, 17:05». */
export const dateLocale = (): string => {
  if (numFormat === 'auto') return langIntl();
  try {
    const region = new Intl.Locale(numFormat).region;
    const hc = (new Intl.DateTimeFormat(numFormat, { hour: 'numeric' }).resolvedOptions() as { hourCycle?: string }).hourCycle;
    const base = langIntl().split('-')[0];
    return `${base}${region ? `-${region}` : ''}${hc ? `-u-hc-${hc}` : ''}`;
  } catch { return numFormat; }
};
export const getFormat = (): string => numFormat;

/** Pick the number/date format ('auto' = follow the language); persisted in this browser. */
export function setFormat(next: string): void {
  if (!FORMATS.includes(next)) return;
  numFormat = next;
  try { if (next === 'auto') localStorage.removeItem(FORMAT_KEY); else localStorage.setItem(FORMAT_KEY, next); } catch { /* ignore */ }
  emit();
}

function activate(pack: LangPack): void {
  lang = pack.code;
  catalog = pack.phrases;
  intlOfLang = pack.intl || pack.code;
  if (typeof document !== 'undefined') document.documentElement.lang = pack.code;
  emit();
}

/** Load (on demand) and activate a language; English when the pack can't be had. */
export async function setLang(next: Lang): Promise<void> {
  if (!isLangCode(next)) next = DEFAULT_LANG;
  try { activate(await loadPack(next)); } catch { activate(registry.get(DEFAULT_LANG)!); }
}

/** The hub's language (DeviceLanguage): remembered for the next first paint, then applied. */
export async function applyHubLang(code: Lang | null): Promise<void> {
  try { if (code) localStorage.setItem(HUB_LANG_KEY, code); else localStorage.removeItem(HUB_LANG_KEY); } catch { /* ignore */ }
  if (urlLang()) return; // a tab override stays
  const want = code ?? browserLang();
  if (want !== lang) await setLang(want);
}

/** Demo: the reader's own choice in «Settings → Interface» plays the hub's language — remembered in this browser
 *  for the next visit and applied at once, a ?lang= tab override included (the reader chose over it). */
export async function chooseDemoLang(code: Lang): Promise<void> {
  try { localStorage.setItem(HUB_LANG_KEY, code); } catch { /* ignore */ }
  await setLang(code);
}

const urlLang = (): Lang | null => {
  try { const v = new URLSearchParams(window.location.search).get('lang'); return isLangCode(v) ? v : null; } catch { return null; }
};
export const browserLang = (): Lang => {
  const nav = typeof navigator !== 'undefined' ? navigator.language?.slice(0, 2).toLowerCase() : '';
  return isLangCode(nav) ? nav : DEFAULT_LANG;
};

/** First paint: URL override → the hub's language as last seen → the browser's → English. */
export function initialLang(): Lang {
  const u = urlLang();
  if (u) return u;
  try { const h = localStorage.getItem(HUB_LANG_KEY); if (isLangCode(h)) return h; } catch { /* ignore */ }
  return browserLang();
}

/** Activate the language before the first render (no flash); a missing pack never blocks. */
export async function initI18n(): Promise<void> {
  void loadLanguageIndex();
  await setLang(initialLang());
}

/** Tests: forget the repository index and the packs loaded so far (English stays). */
export function resetLangRepoForTests(): void {
  indexReq = null;
  available = [BUILTIN];
  for (const k of Array.from(registry.keys())) if (k !== BUILTIN.code && !pinned.has(k)) registry.delete(k);
}

/** Tests: a language active synchronously, without the network. */
export function useCatalogForTests(pack: LangPack): void { registerCatalog(pack); activate(pack); }

export function onLangChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

function lookup(key: string): string | undefined {
  return catalog[key] ?? enCatalog[key];
}

function format(s: string, vars?: Vars): string {
  if (!vars) return s;
  // A var passed but empty (null/undefined) reads «—»; a var not passed at all stays visible as
  // "{name}" so a missing argument shows up in review.
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (!(k in vars) ? m : vars[k] == null ? '—' : String(vars[k])));
}

/** Translate a phrase key. */
export function t(key: string, vars?: Vars): string {
  if (vars && typeof vars.count === 'number') {
    const form = new Intl.PluralRules(langIntl()).select(vars.count);
    const plural = catalog[`${key}_${form}`] ?? catalog[`${key}_other`]
      ?? enCatalog[`${key}_${new Intl.PluralRules('en-GB').select(vars.count)}`] ?? enCatalog[`${key}_other`];
    if (plural) return format(plural, vars);
  }
  return format(lookup(key) ?? key, vars);
}

/** Phrase for a firmware CODE (role, zone, status…): "<ns>.<CODE>", falls back to the code. */
export function tCode(ns: string, code: string | null | undefined): string {
  if (!code) return '';
  const s = lookup(`${ns}.${code}`);
  return s ?? code;
}
