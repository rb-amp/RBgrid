import { decodeProject, emptyProject, encodeProject, KitProject } from './project';
import { basicVariants, cheapestBasic, clampFor, deriveKit, packBasic, Catalog } from './derive';
import sample from './catalog-sample-20261125.json';

const cat = sample as unknown as Catalog;
const house3: KitProject = {
  v: 1, name: 'Three-phase house', phases: 3, billing: false,
  sources: [{ id: 's1', role: 'MAIN_SUPPLY', name: 'Grid', amps: 63, exports: false }],
  circuits: [
    { id: 'c1', role: 'HEATING_COOLING', name: 'Heat pump', amps: 20, poles: 3, phase: 1 },
    { id: 'c2', role: 'EV_CHARGING', name: 'EV charger', amps: 32, poles: 1, phase: 2 },
    { id: 'c3', role: 'CIRCUIT_BREAKER', name: 'Kitchen', amps: 16, poles: 1, phase: 3, group: 'g1' },
  ],
  groups: [{ id: 'g1', name: 'Ground floor' }],
};

describe('kit project format', () => {
  it('round-trips through its code', () => {
    const back = decodeProject(encodeProject(house3))!;
    expect(back.phases).toBe(3);
    expect(decodeProject(encodeProject({ ...house3, billing: true }))!.billing).toBe(true);
    expect(back.circuits.map((c) => [c.name, c.amps, c.poles, c.phase])).toEqual([['Heat pump', 20, 3, 1], ['EV charger', 32, 1, 2], ['Kitchen', 16, 1, 3]]);
    expect(back.circuits[2].group).toBe(back.groups[0].id);
    expect(back.groups[0].name).toBe('Ground floor');
  });
  it('never throws on junk and normalises what it reads', () => {
    expect(decodeProject('%%%')).toBeNull();
    expect(decodeProject(btoa('{"v":2}'))).toBeNull();
    const p = decodeProject(btoa(JSON.stringify({ v: 1, f: 1, c: [['NOPE', '', 9999, 3, 7, 5]] })))!;
    expect(p.sources[0].role).toBe('MAIN_SUPPLY'); // a grid input is always there
    expect(p.circuits[0]).toMatchObject({ role: 'CIRCUIT_BREAKER', amps: 400, poles: 1, phase: 1 });
    expect(p.circuits[0].group).toBeUndefined();
  });
});

describe('derived kit (RBgrid mode)', () => {
  it('packs BASIC channels per phase by thresholds (1 → UI1, 2–3 → UI3, 4–5 → UI5, 6–7 → UI7)', () => {
    expect(packBasic(1)).toEqual({ ui7: 0, ui5: 0, ui3: 0, ui1: 1 });
    expect(packBasic(3)).toEqual({ ui7: 0, ui5: 0, ui3: 1, ui1: 0 });
    expect(packBasic(4)).toEqual({ ui7: 0, ui5: 1, ui3: 0, ui1: 0 });
    expect(packBasic(6)).toEqual({ ui7: 1, ui5: 0, ui3: 0, ui1: 0 });
    expect(packBasic(7)).toEqual({ ui7: 1, ui5: 0, ui3: 0, ui1: 0 });
    expect(packBasic(8)).toEqual({ ui7: 1, ui5: 0, ui3: 0, ui1: 1 });
    expect(packBasic(12)).toEqual({ ui7: 1, ui5: 1, ui3: 0, ui1: 0 });
    expect(packBasic(13)).toEqual({ ui7: 2, ui5: 0, ui3: 0, ui1: 0 });
  });
  it('clamp by breaker current (stub rule)', () => {
    expect(clampFor(16)).toBe(20); expect(clampFor(32)).toBe(50); expect(clampFor(63)).toBe(100); expect(clampFor(125)).toBeNull();
  });
  it('a three-phase house without export or all-phase accounting: the input channel goes into each phase\'s BASIC module', () => {
    const k = deriveKit(house3, cat);
    expect(k.lines.some((l) => l.product?.startsWith('std_'))).toBe(false);
    // L1 input + heat pump = 2; L2 input + heat pump + EV = 3; L3 input + heat pump + kitchen = 3 → one UI3 per phase
    expect(k.lines.find((l) => l.key === 'basic-ui3')?.qty).toBe(3);
    expect(k.lines.some((l) => l.key === 'basic-ui1' || l.key === 'in-basic')).toBe(false);
    expect(k.lines.find((l) => l.key === 'sct-100')?.qty).toBe(3); // input 63 A ×3
    expect(k.modules).toBe(3);
    expect(k.cartUrl).toBe('https://shop.rbamp.com/kit?i=221x1,basic_sct_ui3x3,sct013_20x4,sct013_50x1,sct013_100x3&src=rbgrid.io');
    expect(k.lines.find((l) => l.key === 'hub')?.product).toBeNull();
  });
  it('the cart link names the hub by its catalog key once the catalog carries it (02.12), else by variant 221', () => {
    const withHub = { ...cat, items: { ...cat.items, hub_mini: { product_id: 221, name: 'RBgrid Mini Hub', url: '/shop/rbgrid-mini-hub-90', price: { value: 4.99, text: '$4.99' } } } };
    const k = deriveKit(house3, withHub);
    expect(k.cartUrl).toBe('https://shop.rbamp.com/kit?i=hub_minix1,basic_sct_ui3x3,sct013_20x4,sct013_50x1,sct013_100x3&src=rbgrid.io');
    expect(k.totalCents).toBe(deriveKit(house3, cat).totalCents + 499); // the hub counts in the total (operator 02.12, kit-total)
    expect(k.hubPriced).toBe(true);
    expect(deriveKit(house3, cat).hubPriced).toBe(false);
  });
  it('three phases with accounting on all phases: STD-U3I3 on the input', () => {
    const k = deriveKit({ ...house3, billing: true }, cat);
    expect(k.lines.find((l) => l.key === 'in-std')?.product).toBe('std_u3i3_100');
    expect(k.lines.some((l) => l.key === 'in-basic')).toBe(false);
    // circuits only: L1 heat pump = 1 → UI1; L2 heat pump + EV = 2 → UI3; L3 heat pump + kitchen = 2 → UI3
    expect(k.lines.find((l) => l.key === 'basic-ui1')?.qty).toBe(1);
    expect(k.lines.find((l) => l.key === 'basic-ui3')?.qty).toBe(2);
  });
  it('one phase: STD-UI1 on the input only for export or accounting like the meter; solar is BASIC unless its export is counted', () => {
    const p = emptyProject(1);
    p.sources.push({ id: 's2', role: 'RENEWABLE_SOURCE', name: 'Solar', amps: 25, exports: false });
    p.circuits.push({ id: 'c1', role: 'CIRCUIT_BREAKER', name: 'Sockets', amps: 16, poles: 1, phase: 1 });
    const plain = deriveKit(p, cat);
    expect(plain.lines.find((l) => l.key === 'basic-ui3')?.qty).toBe(1); // input + solar + sockets = 3 channels
    expect(plain.std).toBe(0);
    expect(deriveKit({ ...p, billing: true }, cat).lines.find((l) => l.key === 'in-std')?.product).toBe('std_ui1_100');
    p.sources[0].exports = true; p.sources[1].exports = true;
    const k = deriveKit(p, cat);
    expect(k.lines.find((l) => l.key === 'in-std')?.product).toBe('std_ui1_100');
    expect(k.lines.find((l) => l.key === 'src-std')?.product).toBe('std_ui1_60');
    expect(k.std).toBe(2);
  });
  it('above 100 A at the input blocks the cart', () => {
    const p = emptyProject(1); p.sources[0].amps = 160;
    const k = deriveKit(p, cat);
    expect(k.messages.some((m) => m.key === 'inputTooBig')).toBe(true);
    expect(k.cartUrl).toBeNull();
  });
  it('more modules than the Mini Hub has sockets is flagged', () => {
    const p = emptyProject(1);
    for (let i = 0; i < 60; i++) p.circuits.push({ id: `c${i}`, role: 'CIRCUIT_BREAKER', name: `C${i}`, amps: 16, poles: 1, phase: 1 });
    const k = deriveKit(p, cat);
    expect(k.messages.some((m) => m.key === 'socketsOver')).toBe(true);
  });

  it('a virtual group adds nothing; a feeder point adds a channel and a clamp; a remote group goes onto a node', () => {
    const p = emptyProject(1);
    p.circuits.push(
      { id: 'c1', role: 'CIRCUIT_BREAKER', name: 'Garage lights', amps: 10, poles: 1, phase: 1, group: 'g1' },
      { id: 'c2', role: 'DEVICE_LOAD', name: 'Garage heater', amps: 16, poles: 1, phase: 1, group: 'g1' },
    );
    const virt = deriveKit({ ...p, groups: [{ id: 'g1', name: 'Garage' }] }, cat);
    expect(virt.points).toBe(3);                                   // input + two circuits
    expect(virt.lines.find((l) => l.key === 'basic-ui3')?.qty).toBe(1);
    const fed = deriveKit({ ...p, groups: [{ id: 'g1', name: 'Garage', feeder: { amps: 32, poles: 1, phase: 1 } }] }, cat);
    expect(fed.points).toBe(4);                                    // + the feeder point
    expect(fed.lines.find((l) => l.key === 'sct-50')?.covers).toContain('feeder-g1');
    expect(fed.lines.find((l) => l.key === 'basic-ui5')?.qty).toBe(1); // 4 channels on L1
    const rem = deriveKit({ ...p, groups: [{ id: 'g1', name: 'Garage', feeder: { amps: 32, poles: 1, phase: 1 }, remote: true }] }, cat);
    expect(rem.nodes).toBe(1);
    expect(rem.lines.find((l) => l.key === 'node')).toMatchObject({ qty: 1, stub: 'nodeWhen' });
    expect(rem.lines.find((l) => l.key === 'basic-ui3-node')?.qty).toBe(1); // feeder + 2 circuits on the node
    expect(rem.lines.find((l) => l.key === 'basic-ui1')?.qty).toBe(1);      // only the input on the hub
    expect(rem.modules).toBe(1);                                            // node modules don't take hub sockets
  });
  it('the group options survive the link', () => {
    const p = { ...emptyProject(3), groups: [{ id: 'g1', name: 'Barn', feeder: { amps: 25, poles: 3 as const, phase: 1 as const }, remote: true }] };
    expect(decodeProject(encodeProject(p))!.groups[0]).toEqual({ id: 'g1', name: 'Barn', feeder: { amps: 25, poles: 3, phase: 1 }, remote: true });
    expect(decodeProject(encodeProject({ ...p, groups: [{ id: 'g1', name: 'Plain' }] }))!.groups[0]).toEqual({ id: 'g1', name: 'Plain' });
  });

  it('each module lists the points on its channels and each clamp its point (where to put it)', () => {
    const k = deriveKit(house3, cat);
    const ui3 = k.lines.find((l) => l.key === 'basic-ui3')!;
    expect(ui3.units).toEqual([
      [{ id: 's1', phase: 1 }, { id: 'c1', phase: 1 }],
      [{ id: 's1', phase: 2 }, { id: 'c1', phase: 2 }, { id: 'c2', phase: 2 }],
      [{ id: 's1', phase: 3 }, { id: 'c1', phase: 3 }, { id: 'c3', phase: 3 }],
    ]);
    expect(k.lines.find((l) => l.key === 'sct-100')!.units).toEqual([[{ id: 's1', phase: 1 }], [{ id: 's1', phase: 2 }], [{ id: 's1', phase: 3 }]]);
    const big = emptyProject(1);
    for (let i = 0; i < 8; i++) big.circuits.push({ id: `c${i}`, role: 'CIRCUIT_BREAKER', name: `C${i}`, amps: 16, poles: 1, phase: 1 });
    const k2 = deriveKit(big, cat); // 9 channels → UI7 (input + C0..C5) + UI3 (C6, C7)
    expect(k2.lines.find((l) => l.key === 'basic-ui7')!.units![0].map((u) => u.id)).toEqual(['s1', 'c0', 'c1', 'c2', 'c3', 'c4', 'c5']);
    expect(k2.lines.find((l) => l.key === 'basic-ui3')!.units![0].map((u) => u.id)).toEqual(['c6', 'c7']);
  });
  it('no ribbon-cable line: the cables come with the modules (29.11)', () => {
    const one = emptyProject(1);
    one.circuits.push({ id: 'c0', role: 'CIRCUIT_BREAKER', name: 'C0', amps: 16, poles: 1, phase: 1 });
    const k = deriveKit(one, { items: {} });
    expect(k.lines.some((l) => l.key === 'ribbon')).toBe(false);
    expect(k.lines.some((l) => l.group === 'measure')).toBe(true);
  });
  it('cheapest Basic set from the shop ladder (marketing 29.11; not wired until commerce sends the full ladder)', () => {
    const ladder = [{ ch: 7, price: 18.99 }, { ch: 5, price: 13.99 }, { ch: 3, price: 8.99 }, { ch: 2, price: 6.49 }, { ch: 1, price: 3.99 }];
    const pick = (n: number) => Object.fromEntries(Array.from(cheapestBasic(n, ladder).entries()).sort((a, b) => b[0] - a[0]));
    expect(pick(0)).toEqual({});
    expect(pick(1)).toEqual({ 1: 1 });
    expect(pick(2)).toEqual({ 2: 1 });            // UI2 $6.49, not UI3 $8.99
    expect(pick(3)).toEqual({ 3: 1 });            // $8.99 < UI2+UI1 $10.48
    expect(pick(4)).toEqual({ 3: 1, 1: 1 });      // $12.98 < UI5 $13.99
    expect(pick(6)).toEqual({ 5: 1, 1: 1 });      // $17.98 < UI7 $18.99, but two sockets
    expect(pick(7)).toEqual({ 7: 1 });
    expect(pick(9)).toEqual({ 7: 1, 2: 1 });
    // a variant the shop drops falls out by itself
    expect(Object.fromEntries(cheapestBasic(2, ladder.filter((v) => v.ch !== 2)))).toEqual({ 1: 2 }); // 2 × UI1 $7.98 < UI3 $8.99
    // today's sample sells only UI3 and UI5
    expect(basicVariants(cat).map((v) => v.ch)).toEqual([5, 3]);
    expect(cheapestBasic(5, []).size).toBe(0);
  });
  it('rule (b): the cheapest set that fits the sockets, else fewer modules (marketing 29.11)', () => {
    const ladder = [{ ch: 7, price: 18.99 }, { ch: 5, price: 13.99 }, { ch: 3, price: 8.99 }, { ch: 2, price: 6.49 }, { ch: 1, price: 3.99 }];
    const pick = (n: number, s?: number) => Object.fromEntries(Array.from(cheapestBasic(n, ladder, s).entries()).sort((a, b) => b[0] - a[0]));
    expect(pick(6, 8)).toEqual({ 5: 1, 1: 1 });   // two sockets fit: still the cheaper pair
    expect(pick(6, 1)).toEqual({ 7: 1 });         // one socket left: the one module that covers it
    expect(pick(20, 2)).toEqual({ 7: 3 });        // nothing fits in 2 → the fewest modules (the kit flags the sockets)
  });
  it('three-phase meter rating by the supply current: ≤ 60 A → 60, above → 100, above 100 A → none and said so', () => {
    const at = (amps: number) => { const p = emptyProject(3); p.billing = true; p.sources[0].amps = amps; return deriveKit(p, cat); };
    expect(at(60).lines.find((l) => l.key === 'in-std')?.product).toBe('std_u3i3_60');
    expect(at(63).lines.find((l) => l.key === 'in-std')?.product).toBe('std_u3i3_100');
    const big = at(125);
    expect(big.lines.find((l) => l.key === 'in-std')).toBeUndefined();
    expect(big.messages.find((m) => m.key === 'supplyTooBig')?.n).toBe(125);
  });
});
