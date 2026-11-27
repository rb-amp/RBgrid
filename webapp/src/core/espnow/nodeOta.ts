/**
 * Node firmware update and the node's module bus (hub fw 1.3.1, POST /api/v1/espnow `ota` / `module`,
 * progress in GET /api/v1/espnow `node_ota` / `node_module`). Pure helpers; the UI lives in
 * components/devices/NodeFirmwareDialog and NodeModulesDialog.
 */
import type { EspnowNode, NodeLatestStatus, NodeModuleDevice, NodeOtaStatus } from './types';

/** Only a node that reports `version` (Node 2 and later) updates over the air; a Node 1.5 has only `fw`. */
export function nodeUpdatable(n: EspnowNode): boolean {
  return typeof n.version === 'string' && n.version.length > 0;
}

export const OTA_FINAL = new Set(['confirmed', 'failed']);
export const otaFinal = (o: NodeOtaStatus | undefined): boolean => !o || OTA_FINAL.has(o.state);

/** received/size while downloading, sent/size while sending; null when there's nothing to measure. */
export function otaFraction(o: NodeOtaStatus | undefined): number | null {
  if (!o || !o.size) return null;
  if (o.state === 'downloading') return Math.min(1, (o.received ?? 0) / o.size);
  if (o.state === 'sending') return Math.min(1, (o.sent ?? 0) / o.size);
  if (o.state === 'verifying' || o.state === 'restarting' || o.state === 'confirmed') return 1;
  return null;
}

/** A record for this node that is new since `before` (the record as it was when the user started). */
export function otaIsNewRun(o: NodeOtaStatus | undefined, mac: string, before: string | null): boolean {
  if (!o || o.mac.toUpperCase() !== mac.toUpperCase()) return false;
  return JSON.stringify(o) !== before;
}

/** 0x08–0x77, as a number or a "0x.." string. */
export function parseAddr(v: string | number): number | null {
  const n = typeof v === 'number' ? v : /^0x[0-9a-f]{1,2}$/i.test(v.trim()) ? parseInt(v.trim(), 16) : NaN;
  return Number.isInteger(n) && n >= 0x08 && n <= 0x77 ? n : null;
}
export const hexAddr = (n: number): string => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;

/** The node takes its modules at 0x50–0x57 when it starts: the free ones there, for the address picker. */
export function freeModuleAddresses(devices: NodeModuleDevice[] | undefined): number[] {
  const used = new Set((devices ?? []).map((d) => d.addr));
  const out: number[] = [];
  for (let a = 0x50; a <= 0x57; a++) if (!used.has(a)) out.push(a);
  return out;
}

/** The latest image for this node's chip from the hub's `node_latest`, or null. */
export function latestForNode(l: NodeLatestStatus | undefined, chip: string | undefined): { version: string; summary?: string } | null {
  if (!l || l.state !== 'ok' || !chip) return null;
  const e = (l.images ?? []).find((x) => x.chip === chip);
  return e && typeof e.version === 'string' ? e : null;
}

/** «No release information yet» (the latest release carries no manifest: HTTP 404) — not an error. */
export const latestMissing = (l: NodeLatestStatus | undefined): boolean => !!l && l.state === 'failed' && /\b404\b/.test(l.message ?? '');

/** sha256 the hub accepts: 64 hex, or nothing. */
export const validSha256 = (s: string | undefined): boolean => !s || /^[0-9a-f]{64}$/i.test(s);
