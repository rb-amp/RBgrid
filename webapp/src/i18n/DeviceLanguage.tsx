/**
 * DeviceLanguage — the interface language IS the hub's (system-config `system.language`, an
 * ISO 639-1 code, operator 18.10: one device, one user). Not set → the browser's language when a
 * pack exists → English (i18n.applyHubLang). Changed in «Настройки → Интерфейс», which writes it
 * to the hub. Demo has no hub language: the reader's choice in this browser, else the browser's.
 *
 * When the app is served by the hub itself and the hub stores packs compressed (schema endpoint
 * /api/system/lang whose GET says "encoding":"gzip" — operator 30.11: stored and served
 * compressed, the app unpacks), the language pack lives on the hub: read from there as gzip bytes,
 * fetched from the repository and stored there when missing or older than this app's version
 * (one alternative language at a time). Older firmware: the pack stays in this browser only.
 */
import { useEffect } from 'react';
import { useCapabilities, useConfigShadow } from '../core';
import { isDemo, getBaseUrl, deviceSameOrigin } from '../services/connection';
import { tokenStore } from '../core/auth/authWiring';
import { applyHubLang, langFromDevice, setHubLangStore } from './i18n';

const LANG_STORE = '/api/system/lang';

export const DeviceLanguage: React.FC = () => {
  const system = useConfigShadow('system');
  const caps = useCapabilities();
  const loaded = Object.keys(system.reported).length > 0;
  const device = isDemo() ? null : langFromDevice(system.reported.language);
  const hubStores = !isDemo() && deviceSameOrigin() && caps.endpoints.some((e) => e.path === LANG_STORE);

  useEffect(() => {
    if (!hubStores) { setHubLangStore(null); return; }
    const base = getBaseUrl();
    setHubLangStore({
      async info() {
        try {
          const r = await fetch(`${base}${LANG_STORE}`, { cache: 'no-cache' });
          const j = r.ok ? ((await r.json()) as { code?: string | null; sha256?: string | null; encoding?: string }) : null;
          return j?.encoding === 'gzip' ? { code: j.code ?? null, sha256: j.sha256 ?? null } : null;
        } catch { return null; }
      },
      async get(code) {
        const r = await fetch(`${base}/lang/${code}.json.gz`, { cache: 'no-cache' });
        return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
      },
      async put(code, gz, sha256) {
        const q = new URLSearchParams({ code, ...(sha256 ? { sha256 } : {}) });
        await fetch(`${base}${LANG_STORE}?${q}`, {
          method: 'POST', headers: { 'Content-Type': 'application/gzip', ...tokenStore.authHeader() }, body: gz as BodyInit,
        });
      },
    });
  }, [hubStores]);

  // The language is needed on every page, not only where «Система» is read.
  useEffect(() => {
    if (!loaded && !isDemo()) system.load().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // Not in the demo: it has no hub language, and this component remounts with every language switch
  // (I18nProvider keys the tree by language) — applying «the browser's» here undid the reader's choice at once.
  // The demo's first paint already takes the reader's last choice or the browser's (initialLang).
  useEffect(() => {
    if (loaded && !isDemo()) void applyHubLang(device);
  }, [device, loaded]);
  return null;
};
