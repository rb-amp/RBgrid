/**
 * The configurator inside the site's /kit page (marketing kit-screen-build-handoff 27.11): an iframe the
 * page creates by script. What crosses the frame, all by postMessage, nothing secret in it:
 *  - to the page: `{ source: 'rbgrid-kit', type: 'height', height }` — the content's height, so the page sizes the frame
 *    and there is no scroll inside a scroll; `{ source: 'rbgrid-kit', type: 'event', name, p? }` — key steps (preset,
 *    project changed, cart, catalog, AliExpress, copy link) for the page's own counter; the event names may change
 *    when marketing gives its form.
 *  - from the page: `{ source: 'rbgrid-site', type: 'viewport', top, height }` — which part of the frame the visitor
 *    sees (frame-relative px), so a dialog opens there and not in the middle of a 2 400 px tall frame.
 * `share=<the page's own address>` in the frame's address: «Copy link» then gives `<share>?p=<code>` (the site's /kit),
 * not the configurator's host. Only rbgrid.io (and localhost for a local preview) is taken.
 */
import { useEffect, useState } from 'react';

export const inFrame = (): boolean => {
  try { return window.parent !== window; } catch { return true; }
};

const param = (name: string): string | null => {
  const l = window.location;
  return new URLSearchParams(l.search).get(name) ?? new URLSearchParams(l.hash.split('?')[1] ?? '').get(name);
};

/** The site page's own address the frame was given, or null when it isn't one we take. */
export function shareBase(raw: string | null = param('share')): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const ok = (u.protocol === 'https:' && /^(www\.)?rbgrid\.io$/.test(u.hostname))
      || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
    return ok ? `${u.origin}${u.pathname}` : null;
  } catch { return null; }
}

/** The address «Copy link» gives: the site page when embedded with `share`, else this screen's own. */
export function shareUrl(code: string): string {
  const base = shareBase();
  if (base) return `${base}?p=${code}`;
  return `${window.location.origin}${window.location.pathname}#/kit?p=${code}`;
}

const target = (): string => {
  const b = shareBase();
  return b ? new URL(b).origin : '*';
};

export function postToPage(msg: Record<string, unknown>): void {
  if (!inFrame()) return;
  try { window.parent.postMessage({ source: 'rbgrid-kit', ...msg }, target()); } catch { /* no page to tell */ }
}

export const kitEvent = (name: string, extra: Record<string, unknown> = {}) => postToPage({ type: 'event', name, ...extra });

/** Tell the page the content's height whenever it changes. */
export function useReportHeight(): void {
  useEffect(() => {
    if (!inFrame() || typeof ResizeObserver === 'undefined') return undefined;
    let last = 0;
    const send = () => {
      // The body's own height: the document's scrollHeight never drops below the frame's height, so the frame
      // could grow but never shrink back.
      const h = Math.ceil(document.body.getBoundingClientRect().height);
      if (h !== last) { last = h; postToPage({ type: 'height', height: h }); }
    };
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    send();
    return () => ro.disconnect();
  }, []);
}

/** The top of the part of the frame the visitor sees (from the page), or null outside a frame / before the page says. */
export function useVisibleTop(): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    if (!inFrame()) return undefined;
    const on = (e: MessageEvent) => {
      const d = e.data as { source?: string; type?: string; top?: unknown } | null;
      if (!d || d.source !== 'rbgrid-site' || d.type !== 'viewport' || typeof d.top !== 'number') return;
      const b = shareBase();
      if (b && e.origin !== new URL(b).origin) return;
      setTop(Math.max(0, Math.round(d.top)));
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  return top;
}

/** Dialog props that open it where the visitor looks when the page told us (a tall frame); untouched otherwise. */
export const dialogAt = (top: number | null) => (top == null ? {} : {
  sx: { '& .MuiDialog-container': { alignItems: 'flex-start' }, '& .MuiDialog-paper': { mt: `${top + 16}px` } },
});
