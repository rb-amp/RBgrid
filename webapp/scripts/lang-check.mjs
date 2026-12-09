#!/usr/bin/env node
/**
 * lang-check — every page of the app in every language: a full-page screenshot, the page's visible
 * text and a layout probe (operator 30.11: check each page in each language pack for broken layout,
 * then check that each page's text says what the English page says).
 *
 * Needs Node ≥ 22 (global WebSocket), a Chrome with --remote-debugging-port (CDP, default
 * http://localhost:9333) and the demo build served (default http://localhost:4280/).
 *   node scripts/lang-check.mjs                    → reports/lang-check/<lang>/<page>-<width>.{png,txt,json} + summary.json
 * Env: APP, CDP, OUT, LANGS (comma list, default en,de,fr,it,es,pt), WIDTHS (default 1440,390), ONLY (page ids).
 *
 * The probe lists, per page: horizontal page scroll; text cut by an ellipsis; text clipped without
 * one; text spilling out of its box; buttons/tabs/chips whose label wrapped onto a second line.
 * The language comes from `?lang=xx` (a tab override, i18n.initialLang), the demo site is heatpump-ev.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = (process.env.APP || 'http://localhost:4280/').replace(/\/?$/, '/');
const CDP = process.env.CDP || 'http://localhost:9333';
const OUT = path.resolve(process.env.OUT || path.join(ROOT, 'reports', 'lang-check'));
const LANGS = (process.env.LANGS || 'en,de,fr,it,es,pt').split(',');
const WIDTHS = (process.env.WIDTHS || '1440,390').split(',').map(Number);
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PAGES = [
  { id: 'dashboard', hash: '/dashboard' },
  { id: 'onboarding', hash: '/onboarding' },
  { id: 'devices', hash: '/devices' },
  { id: 'point', hash: null, click: 'Kitchen', want: '/point/' },
  { id: 'appliance', hash: null, click: 'Heat pump', want: '/appliance/' },
  { id: 'history', hash: '/history' },
  { id: 'events', hash: '/events' },
  { id: 'economics', hash: '/economics' },
  { id: 'tariffs', hash: '/tariffs' },
  { id: 'tariffs-dynamic', hash: '/tariffs/dynamic' },
  { id: 'ai', hash: '/ai' },
  { id: 'config', hash: '/config' },
  ...['site', 'ui', 'network', 'integrations', 'security', 'device'].map((s) => ({ id: `config-${s}`, hash: `/config/${s}` })),
  { id: 'kit', hash: '/kit' }, // the site's kit configurator (demo builds carry the route)
].filter((p) => !ONLY.length || ONLY.includes(p.id));

async function openTab() {
  const tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed');
    return r.result?.result?.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  return { send, evaluate, errors, close: () => fetch(`${CDP}/json/close/${tab.id}`) };
}

/** Ready = the route rendered, fonts loaded, no spinner/skeleton, and the text stopped changing. */
async function waitReady(t, hash) {
  const deadline = Date.now() + 20000;
  let last = '';
  let stable = 0;
  while (Date.now() < deadline) {
    await sleep(500);
    const txt = await t.evaluate(`(() => {
      if (document.readyState !== 'complete' || location.hash !== ${JSON.stringify('#' + hash)}) return '';
      if (document.fonts && document.fonts.status !== 'loaded') return '';
      if (document.querySelector('.MuiCircularProgress-root, .MuiSkeleton-root')) return '';
      return (document.body.innerText || '').replace(/[0-9]/g, '');
    })()`).catch(() => '');
    if (txt.length > 150 && txt === last) { if (++stable >= 2) break; } else stable = 0;
    last = txt;
  }
  await sleep(1200);
}

const PROBE = `(() => {
  const out = { hscroll: document.documentElement.scrollWidth > window.innerWidth + 1, ellipsis: [], clipped: [], spill: [], wrapped: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0; };
  const label = (el) => (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT','STYLE','svg','defs','title','path','g'].includes(el.tagName) || el instanceof SVGElement) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !vis(el)) continue;
    const s = getComputedStyle(el);
    const over = el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0;
    if (over && s.textOverflow === 'ellipsis') out.ellipsis.push(label(el));
    else if (over && (s.overflowX === 'hidden' || s.overflow === 'hidden' || s.overflowX === 'clip')) out.clipped.push(label(el));
    else if (over && s.overflowX === 'visible' && s.whiteSpace === 'nowrap') out.spill.push(label(el));
    const ctl = el.closest('button, [role=tab], .MuiChip-root, .MuiToggleButton-root, th');
    if (ctl) {
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const tops = new Set([...rg.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top)));
        if (tops.size > 1) { out.wrapped.push(label(el)); break; }
      }
    }
  }
  for (const k of ['ellipsis','clipped','spill','wrapped']) out[k] = [...new Set(out[k])].slice(0, 40);
  return out;
})()`;

async function shoot(t, file, width) {
  const h = await t.evaluate('Math.min(Math.max(document.documentElement.scrollHeight, 900), 7000)');
  await t.send('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: 1, mobile: width < 820 });
  await sleep(600);
  const r = await t.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  await t.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 820 });
}

const t = await openTab();
const summary = [];
// Pages without a fixed address: open one from an Overview tile in English once.
for (const p of PAGES.filter((x) => !x.hash)) {
  await t.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await t.send('Page.navigate', { url: `${APP}?lang=en&uc=${Date.now()}#/dashboard` });
  await waitReady(t, '/dashboard');
  const els = await t.evaluate(`(() => { const all = [...document.querySelectorAll('main *')].filter(e => !(e instanceof SVGElement) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim() === ${JSON.stringify(p.click)})); return all.length; })()`);
  for (let i = 0; i < els && !p.hash; i++) {
    await t.evaluate(`(() => { const all = [...document.querySelectorAll('main *')].filter(e => !(e instanceof SVGElement) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim() === ${JSON.stringify(p.click)})); all[${i}].dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(1500);
    const h = await t.evaluate('location.hash');
    if (h.includes(p.want)) p.hash = h.slice(1).split('?')[0];
    else { await t.send('Page.navigate', { url: `${APP}?lang=en&uc=${Date.now()}#/dashboard` }); await waitReady(t, '/dashboard'); }
  }
  if (!p.hash) console.log(`! no page for ${p.id}`);
}
for (const lang of LANGS) {
  fs.mkdirSync(path.join(OUT, lang), { recursive: true });
  for (const p of PAGES.filter((x) => x.hash)) {
    for (const width of WIDTHS) {
      await t.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 820 });
      await t.send('Page.navigate', { url: `${APP}?lang=${lang}&uc=${Date.now()}#${p.hash}` });
      await waitReady(t, p.hash);
      const base = path.join(OUT, lang, `${p.id}-${width}`);
      const probe = await t.evaluate(PROBE);
      const docLang = await t.evaluate('document.documentElement.lang');
      const text = await t.evaluate(`(document.querySelector('main') || document.body).innerText`);
      fs.writeFileSync(`${base}.txt`, text);
      fs.writeFileSync(`${base}.json`, JSON.stringify({ lang, page: p.id, hash: p.hash, width, docLang, ...probe }, null, 1));
      await shoot(t, `${base}.png`, width);
      summary.push({ lang, page: p.id, width, docLang, hscroll: probe.hscroll, ellipsis: probe.ellipsis.length, clipped: probe.clipped.length, spill: probe.spill.length, wrapped: probe.wrapped.length });
      console.log(`${lang} ${p.id} ${width}: lang=${docLang} hscroll=${probe.hscroll} ellipsis=${probe.ellipsis.length} clipped=${probe.clipped.length} spill=${probe.spill.length} wrapped=${probe.wrapped.length}`);
    }
  }
}
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ pages: PAGES, errors: t.errors.slice(0, 50), rows: summary }, null, 1));
await t.close();
