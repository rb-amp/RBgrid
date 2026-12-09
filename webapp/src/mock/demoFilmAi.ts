/**
 * The filming build's «AI assistants» page (`?film=ai`, VIDEO-OV F19, operator 05.12 «цифры можно
 * поставить»): what a hub on fw 1.3.x answers on GET /api/v1/llm with the API on, read-only, one assistant asking
 * to pair. The code is made up for the frame — never a hub's. The public demo keeps a hub without the API.
 */
import { filmState } from './demoDocs';

export const filmAi = (): boolean => filmState() === 'ai';

export function filmAiDoc(): unknown {
  const now = Math.floor(Date.now() / 1000);
  return {
    enabled: true, read_only: true, proto: 'mcp',
    pairing: [{ pair_id: 'p1', client_name: 'Desktop assistant', scopes: ['read'], code: '418237', expires_in: 540 }],
    tokens: [{ id: 't1', client_name: 'Laptop assistant', scopes: ['read'], created: now - 9 * 86400, last_used: now - 3600 }],
    log: [
      { ts: now - 3600, client: 'Laptop assistant', tool: 'get_energy_summary', result: 'ok', ms: 84, bytes: 1830 },
      { ts: now - 3640, client: 'Laptop assistant', tool: 'list_points', result: 'ok', ms: 41, bytes: 920 },
    ],
    log_total: 2,
    connect: { hub_id: 'rbgrid-hub', name: 'RBgrid Hub', mdns_host: 'rbgrid-hub.local', ip: '192.168.1.40', url: 'http://rbgrid-hub.local/mcp', proto: 'mcp' },
  };
}

/** The page's own tool calls on the staged hub: one version (from before any assistant change), no events. */
export function filmAiCall(tool: string): unknown {
  if (tool === 'list_config_versions') return { versions: [{ version: 1, time: new Date(Date.now() - 9 * 86400e3).toISOString(), source: 'initial', summary: 'Before any assistant change', current: true }] };
  if (tool === 'get_events') return { events: [], next: 0, more: false };
  return {};
}
