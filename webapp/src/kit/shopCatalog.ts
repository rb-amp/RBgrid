/**
 * Live prices from the shop (operator 02.12, kit-live-prices): on start the configurator asks the shop's
 * public read-only catalog and prices the kit lines from its answer; the snapshot in the build is the fallback.
 *
 *   POST https://shop.rbamp.com/rbamp_configurator/catalog   Content-Type: application/json
 *   {"jsonrpc":"2.0","method":"call","params":{},"id":null}  →  { result: { items: { <key>: { product_id, url, price } } } }
 *
 * Traps (from Odoo's http.py): errors come with HTTP 200 in "error"; no credentials (Odoo sends no
 * Allow-Credentials); a key whose product is archived/unpublished is ABSENT from the answer — «not in the shop», never
 * «price 0». CORS on the route comes with website_rbamp_configurator 19.0.1.10.0 (operator window); until then the
 * request fails and the snapshot shows with its date.
 */
import { useEffect, useState } from 'react';
import type { Catalog, CatalogItem } from './derive';

export const CATALOG_URL = 'https://shop.rbamp.com/rbamp_configurator/catalog';
/** The day the snapshot in the build was taken (catalog-sample-20261125.json, 25.11). */
export const SNAPSHOT_DATE = '2026-11-25';
export const CATALOG_TIMEOUT_MS = 6000;

export type CatalogSource = 'loading' | 'live' | 'snapshot';
export interface CatalogState { catalog: Catalog; source: CatalogSource }

const isItem = (v: unknown): v is CatalogItem => {
  const x = v as CatalogItem | null;
  return !!x && typeof x === 'object' && typeof x.product_id === 'number' && typeof x.name === 'string'
    && !!x.price && typeof x.price.value === 'number' && Number.isFinite(x.price.value) && x.price.value > 0;
};

/** The catalog out of a JSON-RPC answer, or null when it isn't one (an "error" member, no items, a broken item). */
export function parseCatalog(body: unknown): Catalog | null {
  const b = body as { error?: unknown; result?: { items?: unknown } } | null;
  if (!b || typeof b !== 'object' || b.error) return null;
  const items = b.result?.items;
  if (!items || typeof items !== 'object' || Array.isArray(items)) return null;
  const out: Record<string, CatalogItem> = {};
  for (const [k, v] of Object.entries(items as Record<string, unknown>)) {
    if (!isItem(v)) return null;
    out[k] = v;
  }
  return Object.keys(out).length ? { ...(b.result as object), items: out } as Catalog : null;
}

export async function fetchCatalog(url = CATALOG_URL, timeoutMs = CATALOG_TIMEOUT_MS): Promise<Catalog | null> {
  if (typeof fetch !== 'function') return null;
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => ctl?.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: {}, id: null }),
      credentials: 'omit',
      signal: ctl?.signal,
    });
    if (!r.ok) return null;
    return parseCatalog(await r.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Live catalog once per page load; the snapshot (source 'snapshot') when the shop doesn't answer in time. */
export function useShopCatalog(snapshot: Catalog, fetcher: () => Promise<Catalog | null> = fetchCatalog): CatalogState {
  const [state, setState] = useState<CatalogState>(() => ({
    catalog: snapshot, source: typeof fetch === 'function' || fetcher !== fetchCatalog ? 'loading' : 'snapshot',
  }));
  useEffect(() => {
    if (state.source !== 'loading') return undefined;
    let alive = true;
    fetcher().then((live) => {
      if (alive) setState(live ? { catalog: live, source: 'live' } : { catalog: snapshot, source: 'snapshot' });
    });
    return () => { alive = false; };
    // Once per mount: the snapshot and the fetcher are module constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
