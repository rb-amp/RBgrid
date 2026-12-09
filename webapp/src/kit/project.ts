/**
 * RBgrid kit project — ONE format for four places (marketing kit-configurator-project-format 25.11):
 * the configurator (rbgrid.io /hardware, a demo-build screen), the cart link (shop.rbamp.com/kit?i=…),
 * the demo «your home on simulated data», and the hub's setup wizard.
 *
 * The project holds only what the buyer says: phases, sources, circuits (name, role, breaker current,
 * poles, phase), groups. Everything sold — modules, clamps, the hub, the bus layout — is DERIVED
 * (kit/derive.ts) and never stored, so a rule change re-prices old links instead of freezing them.
 * No physical binding (which module channel is which circuit): the wizard asks the person (root 25.11).
 *
 * Wire form: compact JSON → base64url, `?p=<code>` (decodeProject never throws; junk → null).
 */

/** Hub point roles (constants/enums UNIT_ROLE_NAMES) — the same words the hub and the wizard use. */
export const SOURCE_ROLES = ['MAIN_SUPPLY', 'RENEWABLE_SOURCE', 'STORAGE_SYSTEM', 'ALTERNATIVE_SUPPLY'] as const;
export const LOAD_ROLES = ['CIRCUIT_BREAKER', 'DEVICE_LOAD', 'ZONE_LOAD', 'EV_CHARGING', 'HEATING_COOLING', 'SMART_APPLIANCE'] as const;
export type SourceRole = typeof SOURCE_ROLES[number];
export type LoadRole = typeof LOAD_ROLES[number];

export interface ProjectSource {
  id: string;
  role: SourceRole;
  name: string;
  /** Breaker current, A. For the grid input: the main breaker. */
  amps: number;
  /** Feeds energy back and that export is counted. On the main input: «export to the grid is counted» (operator 25.11). */
  exports: boolean;
}
export interface ProjectCircuit {
  id: string;
  role: LoadRole;
  name: string;
  /** Breaker current, A. */
  amps: number;
  /** 1 or 3 (3 only on a three-phase project). */
  poles: 1 | 3;
  /** 1..3 for a single-pole circuit on a three-phase project; 1 otherwise. */
  phase: 1 | 2 | 3;
  /** Optional group id (the flow view's «Kitchen», «Garage»…). */
  group?: string;
}
/** A group's own feeder meter (operator 25.11, «2nd variant»): a point on the line that feeds the group — the group is
 *  counted by it, its points are the breakdown and «rest of the group» shows. Without it the group is virtual (Σ points). */
export interface GroupFeeder { amps: number; poles: 1 | 3; phase: 1 | 2 | 3 }
export interface ProjectGroup {
  id: string;
  name: string;
  feeder?: GroupFeeder;
  /** Measured by a remote ESP-NOW node (a garage, an outbuilding), not on the hub's own buses. */
  remote?: boolean;
}

export interface KitProject {
  v: 1;
  name: string;
  phases: 1 | 3;
  /** Accurate accounting on the main input — 1 phase: «like the utility meter»; 3 phases: «on all phases» (operator 25.11). */
  billing: boolean;
  sources: ProjectSource[];
  circuits: ProjectCircuit[];
  groups: ProjectGroup[];
}

export const LIMITS = { name: 40, project: 60, circuits: 48, sources: 4, groups: 12, amps: [1, 400] as const };

export function emptyProject(phases: 1 | 3 = 1): KitProject {
  return {
    v: 1, name: 'My home', phases, billing: false,
    sources: [{ id: 's1', role: 'MAIN_SUPPLY', name: 'Grid', amps: 63, exports: false }],
    circuits: [], groups: [],
  };
}

// ── wire form ──────────────────────────────────────────────────────────────────────────────────
// {v:1, n:name, f:phases, b:billing01, s:[[role,name,amps,exports01]], c:[[role,name,amps,poles,phase,groupIdx|-1]],
//  g:[name | [name, feederAmps|0, feederPoles, feederPhase, remote01]]}

// UTF-8 through percent-encoding (TextEncoder is missing in the test DOM; the result is the same bytes).
const b64url = (text: string): string =>
  btoa(encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string): string => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return decodeURIComponent(Array.from(bin, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
};

export function encodeProject(p: KitProject): string {
  const gi = new Map(p.groups.map((g, i) => [g.id, i]));
  return b64url(JSON.stringify({
    v: 1, n: p.name, f: p.phases, b: p.billing ? 1 : 0,
    s: p.sources.map((s) => [s.role, s.name, s.amps, s.exports ? 1 : 0]),
    c: p.circuits.map((c) => [c.role, c.name, c.amps, c.poles, c.phase, c.group != null ? gi.get(c.group) ?? -1 : -1]),
    g: p.groups.map((g) => (g.feeder || g.remote ? [g.name, g.feeder?.amps ?? 0, g.feeder?.poles ?? 1, g.feeder?.phase ?? 1, g.remote ? 1 : 0] : g.name)),
  }));
}

const str = (v: unknown, max: number, d: string): string => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);
const amps = (v: unknown, d: number): number =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(LIMITS.amps[1], Math.max(LIMITS.amps[0], Math.round(v))) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

/** A project from its code, normalised to the limits; null for anything unusable. */
export function decodeProject(code: string): KitProject | null {
  let o: Record<string, unknown>;
  try { o = JSON.parse(unb64url(code)); } catch { return null; }
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  const phases: 1 | 3 = o.f === 3 ? 3 : 1;
  const groups: ProjectGroup[] = (Array.isArray(o.g) ? o.g : []).slice(0, LIMITS.groups).map((x, i) => {
    const a = Array.isArray(x) ? x : [x];
    const g: ProjectGroup = { id: `g${i + 1}`, name: str(a[0], LIMITS.name, `Group ${i + 1}`) };
    if (typeof a[1] === 'number' && a[1] > 0) {
      const poles: 1 | 3 = a[2] === 3 && phases === 3 ? 3 : 1;
      g.feeder = { amps: amps(a[1], 32), poles, phase: (poles === 1 && phases === 3 && [1, 2, 3].includes(a[3]) ? a[3] : 1) as 1 | 2 | 3 };
    }
    if (a[4] === 1) g.remote = true;
    return g;
  });
  const sources: ProjectSource[] = (Array.isArray(o.s) ? o.s : []).slice(0, LIMITS.sources)
    .filter(Array.isArray).map((x, i) => ({
      id: `s${i + 1}`, role: oneOf(x[0], SOURCE_ROLES, 'MAIN_SUPPLY'), name: str(x[1], LIMITS.name, 'Source'),
      amps: amps(x[2], 63), exports: x[3] === 1,
    }));
  if (!sources.some((s) => s.role === 'MAIN_SUPPLY')) sources.unshift({ id: 's0', role: 'MAIN_SUPPLY', name: 'Grid', amps: 63, exports: false });
  const circuits: ProjectCircuit[] = (Array.isArray(o.c) ? o.c : []).slice(0, LIMITS.circuits)
    .filter(Array.isArray).map((x, i) => {
      const poles: 1 | 3 = x[3] === 3 && phases === 3 ? 3 : 1;
      const gIdx = typeof x[5] === 'number' ? x[5] : -1;
      return {
        id: `c${i + 1}`, role: oneOf(x[0], LOAD_ROLES, 'CIRCUIT_BREAKER'), name: str(x[1], LIMITS.name, `Circuit ${i + 1}`),
        amps: amps(x[2], 16), poles,
        phase: (poles === 1 && phases === 3 && [1, 2, 3].includes(x[4]) ? x[4] : 1) as 1 | 2 | 3,
        ...(gIdx >= 0 && gIdx < groups.length ? { group: groups[gIdx].id } : {}),
      };
    });
  return { v: 1, name: str(o.n, LIMITS.project, 'My home'), phases, billing: o.b === 1, sources, circuits, groups };
}

let seq = 0;
export const newId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;
