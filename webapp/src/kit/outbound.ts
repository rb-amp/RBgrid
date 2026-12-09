/**
 * Tags on every link out of the configurator — the site's canon (the site's src/config/outbound.json, its UTM canon
 * 29.10; the site 25.11: «all links rbgrid.io → rbamp.com / shop.rbamp.com must be tagged, else that traffic is lost
 * from measurement for good»):
 *  - shop (conversion): utm_medium=referral, utm_campaign=cross-site-rbgrid, utm_source = the visitor's first touch;
 *  - AliExpress: aff_platform=rbgrid.
 * The configurator runs on its own host and can't read the site's first-touch cookie (rbg_ft), so the /kit page passes
 * it as `ft`; without it utm_source stays the honest «no cookie» sentinel. Never «rbgrid.io» (that would loop).
 */
export const NO_CAPTURE = 'rbgrid-nocapture';

const clean = (v: string): string => v.toLowerCase().trim().replace(/[^a-z0-9._-]/g, '').slice(0, 64);

/** The first touch the embedding page passed (`?ft=` in the search or in the hash), else the sentinel. */
export function firstTouch(loc: { search: string; hash: string } = window.location): string {
  const q = new URLSearchParams(loc.search).get('ft') ?? new URLSearchParams(loc.hash.split('?')[1] ?? '').get('ft');
  const v = q ? clean(q) : '';
  return v && !/(^|\.)rbgrid\.io$/.test(v) && v !== 'rbgrid.io' ? v : NO_CAPTURE;
}

export function tagShop(url: string, ft: string): string {
  const u = new URL(url);
  u.searchParams.set('utm_source', ft);
  u.searchParams.set('utm_medium', 'referral');
  u.searchParams.set('utm_campaign', 'cross-site-rbgrid');
  return u.toString();
}

export function tagAli(url: string): string {
  const u = new URL(url);
  u.searchParams.set('aff_platform', 'rbgrid');
  return u.toString();
}
