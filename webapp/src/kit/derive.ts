/**
 * What a kit project needs — derived, never stored (kit/project.ts). RBgrid mode: the data goes to one
 * RBgrid Mini Hub; BASIC first, STD where counters are needed (export, or the input of a house that
 * exports) — marketing 25.11.
 *
 * Rules and where each comes from:
 *  - The main input (operator 25.11): 1 phase → STD-UI1 when export is counted or accounting «like the utility meter»
 *    is wanted; 3 phases → STD-U3I3 when accounting on all phases (or export) is wanted; otherwise a BASIC channel
 *    per phase on the input, counted with that phase's circuits. Kit sensor 60 A up to a 60 A main
 *    breaker, else 100 A; above 100 A the kit sensors don't cover it (the shop's «big»; 60 A threshold: to confirm).
 *  - Another source (solar, battery) gets its own STD-UI1 only when its export is counted; else it is a BASIC channel
 *    (cost accounting without generation counters — operator 25.11).
 *  - Everything else is a BASIC channel; a BASIC module measures only the circuits of its own phase
 *    (the shop's per-phase rule), so channels are counted per phase and packed by thresholds into UI7 / UI5 / UI3 / UI1.
 *    A three-pole circuit takes one channel on each phase (the shop: «three single-phase lines»).
 *  - Mini Hub 1.3.0: 2 buses × 4 sockets, per bus 3 BASIC + 1 STD-or-BASIC; 49 history points; up to 6 ESP-NOW nodes,
 *    up to 4 points each (hub firmware 1.3.0).
 *  - A group is virtual (Σ its points) unless it has its own feeder point: a channel on the line that feeds it, with
 *    its clamp. A remote group is measured by its node(s): its channels go into modules «on a node», not on the hub's
 *    sockets (operator 25.11 — nodes exist on ESP-NOW today).
 *  - One hub per order; hub price is the shop's ($4.99, $3.99 with a module — commerce), not in the catalog snapshot.
 *
 * RULE_STUBS — the basis of the count, listed under the kit as «What the kit is based on» (29.11:
 * on the public page they explain the count, they are not doubts):
 *  - clamp rating by breaker current: the smallest SCT-013 rating ≥ the breaker current;
 *  - a node: for each group marked «on a remote node», one node per 4 of its points, its modules packed like the hub's.
 *  - the cables that connect the modules come with the modules (operator 30.11): a note only, never a
 *    kit line or a price (no cable SKU in any shop), and no connector type or pin count (unpublished).
 * No ribbon-cable line: the cables come with the modules (marketing 27.11, mh.box.body), the shop has no such item.
 */
import { KitProject } from './project';

export interface CatalogItem { product_id: number; name: string; url?: string; price: { value: number; text: string } }
export interface Catalog { items: Record<string, CatalogItem> }

export const CLAMP_RATINGS = [5, 10, 20, 30, 50, 60, 100] as const;
/** The Mini Hub's variant in the shop (25.11, from its product card); no catalog key for it yet. */
export const HUB_VARIANT = 221;
/** The hub's key in the shop's catalog (02.12). Its price ($4.99) shows on the hub line and counts in the
 *  total (operator 02.12, kit-total); the −$1 is a per-ORDER cart reward, never subtracted here. The cart link names the hub by this
 *  key when the catalog carries it (product assigned 02.12: /kit?i=hub_minix1 → cart), else by HUB_VARIANT
 *  (the 25.11 snapshot has no hub). */
export const HUB_KEY = 'hub_mini';

/** A kit line's price in whole cents (unit price rounded to cents × qty) — what the line shows, and what the total adds. */
export const lineCents = (unit: number, qty: number): number => Math.round(unit * 100) * qty;
export const MINI_HUB = { buses: 2, socketsPerBus: 4, stdPerBus: 1, points: 49, nodes: 6, pointsPerNode: 4 } as const;
export const RULE_STUBS = ['clampByCurrent', 'nodeWhen', 'cablesIncluded'] as const;

export type LineGroup = 'hub' | 'measure' | 'sensors' | 'connect';
export interface KitLine {
  key: string;
  /** Catalog key; null = no product yet (shown, not added to the cart). */
  product: string | null;
  group: LineGroup;
  title: string;
  qty: number;
  /** Project ids the line covers (sources, circuits) — highlighted on the drawing. */
  covers: string[];
  /** Where each piece goes (operator 25.11: «what goes into which module / clamp, so it's clear where to put it»):
   *  per module the points on its channels, per clamp its point; `feeder-<groupId>` = a group's own feeder point. */
  units?: Slot[][];
  /** The line stands on a rule stub (RULE_STUBS). */
  stub?: typeof RULE_STUBS[number];
}
export type KitMessageKey = 'inputTooBig' | 'supplyTooBig' | 'sourceTooBig' | 'circuitTooBig' | 'socketsOver' | 'stdOver' | 'pointsOver' | 'noCircuits' | 'nodesOver';
export interface KitMessage { level: 'block' | 'attention'; key: KitMessageKey; n?: number }

export interface KitResult {
  lines: KitLine[];
  messages: KitMessage[];
  /** Modules on the hub's buses and the STD among them. */
  modules: number;
  /** Remote ESP-NOW nodes the project's remote groups need. */
  nodes: number;
  std: number;
  /** Points the hub keeps history for: the input, each source and circuit. */
  points: number;
  total: number;
  /** `total` in whole cents: the sum of lineCents() of every priced line, the hub included when priced. */
  totalCents: number;
  /** The catalog prices the hub (HUB_KEY): its line shows the price and the total includes it. */
  hubPriced: boolean;
  /** Lines without a price: no product yet, or a product the catalog doesn't carry (see `missing`). */
  unpriced: number;
  /** Of `unpriced`, lines whose product the catalog doesn't carry — with the live catalog: not in the shop now
   *  (archived / unpublished: the shop leaves the key out). Never in the subtotal or the cart. */
  missing: number;
  /** shop.rbamp.com/kit?i=<product_id>x<qty>,… — only priced lines; null while blocked or empty. */
  cartUrl: string | null;
}

/** One channel / one clamp: a point (or a group's feeder) on a phase. */
export interface Slot { id: string; phase: 1 | 2 | 3 }

export const clampFor = (a: number): number | null => CLAMP_RATINGS.find((r) => r >= a) ?? null;

/** BASIC SCT-UIx is one module in 1-, 3-, 5- and 7-channel variants (operator 25.11): per phase, whole 7-channel
 *  modules, then the remainder by thresholds — 1 → UI1, 2–3 → UI3, 4–5 → UI5, 6 → UI7. */
export type BasicPack = { ui7: number; ui5: number; ui3: number; ui1: number };
export function packBasic(n: number): BasicPack {
  const p: BasicPack = { ui7: 0, ui5: 0, ui3: 0, ui1: 0 };
  if (n <= 0) return p;
  p.ui7 = Math.floor(n / 7);
  const r = n % 7;
  if (r === 1) p.ui1 = 1; else if (r <= 3 && r > 0) p.ui3 = 1; else if (r === 4 || r === 5) p.ui5 = 1; else if (r === 6) p.ui7 += 1;
  return p;
}

/** A Basic variant the shop sells: its channel count and price (commerce's ladder). */
export interface BasicVariant { ch: number; price: number }

/** The Basic variants the catalog sells, from its `basic_sct_ui<N>` keys (marketing 29.11: the rule takes every variant
 *  the shop sells, from commerce's ladder, not a list in code; a variant the shop drops falls out by itself). */
export function basicVariants(cat: Catalog | null): BasicVariant[] {
  return Object.entries(cat?.items ?? {})
    .map(([k, v]) => ({ m: /^basic_sct_ui(\d+)$/.exec(k), v }))
    .filter((x): x is { m: RegExpExecArray; v: CatalogItem } => !!x.m && Number.isFinite(x.v.price?.value))
    .map(({ m, v }) => ({ ch: Number(m[1]), price: v.price.value }))
    .sort((a, b) => b.ch - a.ch);
}

/** The cheapest set of Basic modules that covers n channels and fits in `sockets` modules (marketing 29.11, rule (b)):
 *  ties → fewer modules, then fewer spare channels; if nothing fits, the set with the fewest modules (then the cheapest).
 *  Returns channel count → quantity; empty when nothing is sold or n ≤ 0. */
export function cheapestBasic(n: number, variants: BasicVariant[], sockets = Infinity): Map<number, number> {
  const out = new Map<number, number>();
  if (n <= 0 || !variants.length) return out;
  const top = n + Math.max(...variants.map((v) => v.ch)) - 1; // never more than one module's worth over
  const K = n; // a set never needs more modules than channels
  // cost[c][k]: the cheapest way to cover exactly c channels (spare counted as covered) with k modules; pick for the path
  const cost: number[][] = Array.from({ length: top + 1 }, () => Array(K + 1).fill(Infinity));
  const pick: number[][] = Array.from({ length: top + 1 }, () => Array(K + 1).fill(0));
  cost[0][0] = 0;
  for (let k = 1; k <= K; k++) {
    for (let c = 1; c <= top; c++) {
      for (const v of variants) {
        const from = c - v.ch;
        if (from < 0) continue;
        const pc = cost[from][k - 1];
        if (pc === Infinity) continue;
        const nc = Math.round((pc + v.price) * 100) / 100;
        if (nc < cost[c][k]) { cost[c][k] = nc; pick[c][k] = v.ch; }
      }
    }
  }
  const better = (a: [number, number] | null, b: [number, number], byMods: boolean): boolean => {
    if (!a) return true;
    const [ca, ka] = a; const [cb, kb] = b;
    if (byMods && kb !== ka) return kb < ka;
    const xa = cost[ca][ka]; const xb = cost[cb][kb];
    if (xb !== xa) return xb < xa;
    if (kb !== ka) return kb < ka;
    return cb < ca;
  };
  let at: [number, number] | null = null;
  for (let c = n; c <= top; c++) for (let k = 1; k <= Math.min(K, sockets); k++) if (cost[c][k] < Infinity && better(at, [c, k], false)) at = [c, k];
  if (!at) for (let c = n; c <= top; c++) for (let k = 1; k <= K; k++) if (cost[c][k] < Infinity && better(at, [c, k], true)) at = [c, k];
  if (!at) return out;
  for (let [c, k] = at; k > 0; k--) { const ch = pick[c][k]; out.set(ch, (out.get(ch) ?? 0) + 1); c -= ch; }
  return out;
}

export const inputIsStd = (p: KitProject): boolean => p.billing || p.sources.some((s) => s.role === 'MAIN_SUPPLY' && s.exports);

export function deriveKit(p: KitProject, cat: Catalog | null, shop = 'https://shop.rbamp.com'): KitResult {
  const lines: KitLine[] = [];
  const messages: KitMessage[] = [];
  const add = (l: KitLine) => {
    const e = lines.find((x) => x.key === l.key);
    if (e) { e.qty += l.qty; e.covers.push(...l.covers); if (l.units) e.units = [...(e.units ?? []), ...l.units]; } else lines.push(l);
  };
  const main = p.sources.find((s) => s.role === 'MAIN_SUPPLY')!;
  const others = p.sources.filter((s) => s !== main);
  const stdInput = main.exports || p.billing;
  const three = p.phases === 3;
  // Channels per phase, in bins: the hub's own buses, and one bin per remote group (its node).
  type Bin = Record<1 | 2 | 3, string[]>;
  const newBin = (): Bin => ({ 1: [], 2: [], 3: [] });
  const perPhase = newBin();
  const remote = new Map(p.groups.filter((g) => g.remote).map((g) => [g.id, newBin()]));
  const binOf = (group?: string): Bin => (group && remote.get(group)) || perPhase;
  const clamps = new Map<number, Slot[]>();
  const clamp = (amps: number, id: string, phases: (1 | 2 | 3)[]) => {
    const r = clampFor(amps);
    if (r == null) { messages.push({ level: 'block', key: 'circuitTooBig', n: amps }); return; }
    clamps.set(r, [...(clamps.get(r) ?? []), ...phases.map((phase) => ({ id, phase }))]);
  };
  const channel = (bin: Bin, id: string, amps: number, poles: 1 | 3, phase: 1 | 2 | 3) => {
    if (poles === 3) { ([1, 2, 3] as const).forEach((ph) => bin[ph].push(id)); clamp(amps, id, [1, 2, 3]); }
    else { const ph = three ? phase : 1; bin[ph].push(id); clamp(amps, id, [ph]); }
  };

  add({ key: 'hub', product: null, group: 'hub', title: 'hub', qty: 1, covers: [] });

  // the input
  // ratings (marketing 29.11): the smallest that covers the current — clamp by the breaker, meter by the supply; above
  // the biggest, the kit offers none and says so
  if (main.amps > 100) messages.push({ level: 'block', key: stdInput && three ? 'supplyTooBig' : 'inputTooBig', n: main.amps });
  if (stdInput && main.amps > 100) {
    // no STD meter covers it: no line
  } else if (stdInput) {
    const sens = main.amps <= 60 ? 60 : 100;
    add({ key: 'in-std', product: `${three ? 'std_u3i3' : 'std_ui1'}_${sens}`, group: 'measure', title: three ? 'std_u3i3' : 'std_ui1_in', qty: 1, covers: [main.id] });
  } else {
    // a BASIC channel per phase on the input, counted with that phase's circuits (operator 25.11)
    const phs = ([1, 2, 3] as const).slice(0, three ? 3 : 1);
    phs.forEach((ph) => perPhase[ph].push(main.id));
    clamp(main.amps, main.id, [...phs]);
  }
  // other sources
  for (const s of others) {
    if (s.exports && s.amps > 100) messages.push({ level: 'block', key: 'sourceTooBig', n: s.amps });
    else if (s.exports) add({ key: 'src-std', product: `std_ui1_${s.amps <= 60 ? 60 : 100}`, group: 'measure', title: 'std_ui1_src', qty: 1, covers: [s.id] });
    else { perPhase[1].push(s.id); clamp(s.amps, s.id, [1]); }
  }
  // circuits, and a group's own feeder point (operator 25.11, «2nd variant»)
  for (const c of p.circuits) channel(binOf(c.group), c.id, c.amps, c.poles, c.phase);
  for (const g of p.groups) if (g.feeder) channel(binOf(g.id), `feeder-${g.id}`, g.feeder.amps, g.feeder.poles, g.feeder.phase);
  if (!p.circuits.length && !others.length) messages.push({ level: 'attention', key: 'noCircuits' });

  // BASIC modules per phase: the hub's own, then each node's (marked «on a node», not on the hub's sockets)
  const pack = (bin: Bin, where: '' | '-node') => {
    for (const ph of [1, 2, 3] as const) {
      const ids = bin[ph];
      if (!ids.length) continue;
      const k = packBasic(ids.length);
      // fill the modules in order: whole 7s first, the smaller one takes the remainder
      let at = 0;
      ([['ui7', k.ui7, 7], ['ui5', k.ui5, 5], ['ui3', k.ui3, 3], ['ui1', k.ui1, 1]] as const).forEach(([v, q, size]) => {
        if (!q) return;
        const units: Slot[][] = [];
        for (let i = 0; i < q; i++) { units.push(ids.slice(at, at + size).map((id) => ({ id, phase: ph }))); at += size; }
        add({ key: `basic-${v}${where}`, product: `basic_sct_${v}`, group: 'measure', title: `basic_${v}${where.replace('-', '_')}`, qty: q, covers: units.flat().map((u) => u.id), units });
      });
    }
  };
  pack(perPhase, '');
  let nodes = 0;
  for (const [gid, bin] of Array.from(remote.entries())) {
    const pts = p.circuits.filter((c) => c.group === gid).length + (p.groups.find((g) => g.id === gid)?.feeder ? 1 : 0);
    if (!pts) continue;
    const n = Math.ceil(pts / MINI_HUB.pointsPerNode);
    nodes += n;
    add({ key: 'node', product: null, group: 'hub', title: 'node', qty: n, covers: p.circuits.filter((c) => c.group === gid).map((c) => c.id), stub: 'nodeWhen' });
    pack(bin, '-node');
  }
  // clamps
  for (const r of CLAMP_RATINGS) {
    const slots = clamps.get(r);
    if (slots?.length) add({ key: `sct-${r}`, product: `sct013_${r}`, group: 'sensors', title: `sct013_${r}`, qty: slots.length, covers: Array.from(new Set(slots.map((x) => x.id))), units: slots.map((x) => [x]), stub: 'clampByCurrent' });
  }

  const measure = lines.filter((l) => l.group === 'measure' && !l.key.endsWith('-node'));
  const modules = measure.reduce((a, l) => a + l.qty, 0);
  const std = measure.filter((l) => l.product?.startsWith('std_')).reduce((a, l) => a + l.qty, 0);

  const sockets = MINI_HUB.buses * MINI_HUB.socketsPerBus;
  if (modules > sockets) messages.push({ level: 'attention', key: 'socketsOver', n: modules });
  if (std > MINI_HUB.buses * MINI_HUB.stdPerBus) messages.push({ level: 'attention', key: 'stdOver', n: std });
  if (nodes > MINI_HUB.nodes) messages.push({ level: 'attention', key: 'nodesOver', n: nodes });
  const points = 1 + others.length + p.circuits.length + p.groups.filter((g) => g.feeder).length;
  if (points > MINI_HUB.points) messages.push({ level: 'attention', key: 'pointsOver', n: points });

  const items = cat?.items ?? {};
  const priced = lines.filter((l) => l.product && items[l.product]);
  const unpriced = lines.filter((l) => !l.product || !items[l.product]).length;
  const missing = lines.filter((l) => l.product && !items[l.product]).length;
  // The total is the sum of the prices shown on the lines, the hub included when the catalog prices it (operator 02.12
  // kit-total — replaces commerce's form B «hub out of the subtotal»). In whole cents, so the shown
  // total always equals the sum of the shown line prices. No discount: the cart applies the hub's −$1 per order.
  const hubPrice = items[HUB_KEY] ? lineCents(items[HUB_KEY].price.value, 1) : null;
  const totalCents = priced.reduce((a, l) => a + lineCents(items[l.product!].price.value, l.qty), 0) + (hubPrice ?? 0);
  const total = totalCents / 100;
  const blocked = messages.some((m) => m.level === 'block');
  // The shop's /kit route (the shop's kit link, format agreed 25.11): catalog KEYS, not database ids — a
  // key survives a product being re-created and reads in the link; the hub has no catalog key yet, so its variant id
  // (221, measured on the shop). Only lines the catalog prices; `src` lands in the order's kit_source.
  const parts = priced.map((l) => `${l.product}x${l.qty}`);
  const cartUrl = blocked || !priced.length ? null
    : `${shop}/kit?i=${[`${items[HUB_KEY] ? HUB_KEY : HUB_VARIANT}x1`, ...parts].join(',')}&src=rbgrid.io`;
  return { lines, messages, modules, nodes, std, points, total, totalCents, hubPriced: hubPrice != null, unpriced, missing, cartUrl };
}
