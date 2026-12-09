/**
 * Kit configurator — PROTOTYPE, demo build only (marketing kit-configurator-project-format 25.11; operator: «на
 * подобии energy flow», «в odoo схема щита … варианты для пользователя»). Not deployed: the operator looks first.
 *
 * Two or three tile questions place the first nodes; then «Add» a source or a circuit; a tap edits a node (name,
 * role, breaker current, poles, phase, group). Two views of ONE project: energy flow and the panel (rails of
 * breakers). Numbers on the drawing are an example, said so. On the side: what the kit holds and its price
 * (catalog snapshot 25.11), the cart link, «copy link» (?p=<code>, kit/project.ts) and the kit sheet (print).
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem,
  FormControlLabel, Link, Skeleton, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BoltIcon from '@mui/icons-material/Bolt';
import SolarPowerIcon from '@mui/icons-material/SolarPower';
import BatteryChargingFullIcon from '@mui/icons-material/BatteryChargingFull';
import EvStationIcon from '@mui/icons-material/EvStation';
import HeatPumpIcon from '@mui/icons-material/HeatPump';
import ElectricalServicesIcon from '@mui/icons-material/ElectricalServices';
import LinkIcon from '@mui/icons-material/Link';
import PrintIcon from '@mui/icons-material/Print';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import { dateLocale, t } from '../i18n';
import {
  decodeProject, emptyProject, encodeProject, KitProject, LOAD_ROLES, LoadRole, newId, ProjectCircuit, ProjectSource, SOURCE_ROLES, SourceRole,
} from './project';
import { Catalog, deriveKit, HUB_KEY, inputIsStd, lineCents, KitLine, MINI_HUB, RULE_STUBS } from './derive';
import sample from './catalog-sample-20261125.json';
import { SNAPSHOT_DATE, useShopCatalog } from './shopCatalog';
import { firstTouch, tagAli, tagShop } from './outbound';
import { dialogAt, inFrame, kitEvent, shareUrl, useReportHeight, useVisibleTop } from './embed';
import { HomeFlowCard } from '../components/flow/HomeFlowCard';
import { FlowFrame, FlowGroup, FlowIcon, FlowLoad } from '../components/flow/flowFrame';

/** The shop's catalog as of SNAPSHOT_DATE, in the build: the fallback when the live one doesn't come (shopCatalog.ts). */
const CATALOG = sample as unknown as Catalog;
const snapshotDay = () => {
  try { return new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${SNAPSHOT_DATE}T12:00:00Z`)); } catch { return SNAPSHOT_DATE; }
};
const RAIL = 12; // DIN modules per rail (the shop's rail capacity)
/** The rbAmp store on AliExpress and its product pages by catalog key (operator gives them, 25.11); until then the
 *  button and the list say the links come later. AliExpress has no variants: one page per product the buyer adds by hand. */
const ALIEXPRESS_URL: string | null = 'https://www.aliexpress.com/store/1950989/pages/all-items.html?productGroupId=40000008666903&shop_sortType=bestmatch_sort';
const ALIEXPRESS_PRODUCTS: Record<string, string> = {};
/** The store is the site's canon target `ali-store` (the site's outbound.json, operator 05.11: 1950989 is ours). Every
 *  AliExpress link out of here carries aff_platform=rbgrid (tagAli) and data-ali-dest like the site's own links, and the
 *  click goes to the page as an event with that ali_dest, so the page can send its `ali_outbound`. Dest names: ours until
 *  the site renames them. */
export const ALI_DEST_STORE = 'store-kit-builder';
export const ALI_DEST_ITEM = 'item-kit-builder';
/** The shop's kit cart (`shop.rbamp.com/kit?i=…`) lives on the shop's kit module, out until the operator's window; until
 *  then the button opens the catalog (marketing 27.11: «until the shop's window, the button opens the catalog»). Set at build time
 *  (`REACT_APP_KIT_CART_LIVE=true`), so the build after the window is the same commit with the flag on (02.12). */
// Read at render: the build inlines the value; tests can set it.
const cartLive = (): boolean => process.env.REACT_APP_KIT_CART_LIVE === 'true';
const SHOP_BASE = 'https://shop.rbamp.com';
const SHOP_CATALOG = `${SHOP_BASE}/shop`;

/** Example power per role, kW — the drawing's numbers are an illustration, said so on screen. */
const EXAMPLE_KW: Record<string, number> = {
  HEATING_COOLING: 2.1, EV_CHARGING: 3.7, SMART_APPLIANCE: 0.6, DEVICE_LOAD: 0.4, ZONE_LOAD: 0.5, CIRCUIT_BREAKER: 0.3,
  RENEWABLE_SOURCE: 2.6, STORAGE_SYSTEM: 0.8, ALTERNATIVE_SUPPLY: 0,
};
const ICON: Record<string, React.ReactNode> = {
  MAIN_SUPPLY: <BoltIcon fontSize="small" />, RENEWABLE_SOURCE: <SolarPowerIcon fontSize="small" />,
  STORAGE_SYSTEM: <BatteryChargingFullIcon fontSize="small" />, EV_CHARGING: <EvStationIcon fontSize="small" />,
  HEATING_COOLING: <HeatPumpIcon fontSize="small" />,
};
const icon = (role: string) => ICON[role] ?? <ElectricalServicesIcon fontSize="small" />;
const money = (v: number) => `$${v.toFixed(2)}`;

type Have = 'solar' | 'battery' | 'ev' | 'heatpump' | 'boiler';
const HAVE: Have[] = ['solar', 'battery', 'ev', 'heatpump', 'boiler'];

/** The options on the settings panel: each one switched on puts its element on the flow (fixed id `opt-<key>`). */
const OPT_ID = (h: Have) => `opt-${h}`;
export function optionNode(h: Have, phases: 1 | 3, exportCounted = false): { source?: ProjectSource; circuit?: ProjectCircuit } {
  const id = OPT_ID(h);
  switch (h) {
    case 'solar': return { source: { id, role: 'RENEWABLE_SOURCE', name: t('kit.n_solar'), amps: 25, exports: exportCounted } };
    case 'battery': return { source: { id, role: 'STORAGE_SYSTEM', name: t('kit.n_battery'), amps: 25, exports: exportCounted } };
    case 'ev': return { circuit: { id, role: 'EV_CHARGING', name: t('kit.n_ev'), amps: 32, poles: 1, phase: phases === 3 ? 2 : 1 } };
    case 'heatpump': return { circuit: { id, role: 'HEATING_COOLING', name: t('kit.n_heatpump'), amps: 16, poles: phases === 3 ? 3 : 1, phase: 1 } };
    default: return { circuit: { id, role: 'DEVICE_LOAD', name: t('kit.n_boiler'), amps: 16, poles: 1, phase: phases === 3 ? 3 : 1 } };
  }
}
export const hasOption = (p: KitProject, h: Have): boolean => p.sources.some((x) => x.id === OPT_ID(h)) || p.circuits.some((x) => x.id === OPT_ID(h));

const mainOf = (p: KitProject) => p.sources.find((s) => s.role === 'MAIN_SUPPLY')!;

/** Switch an option: on → its element appears. Solar / battery follow «export counted» of the main input. */
export function setOption(p: KitProject, h: Have, on: boolean): KitProject {
  const id = OPT_ID(h);
  let next: KitProject = { ...p, sources: p.sources.filter((x) => x.id !== id), circuits: p.circuits.filter((x) => x.id !== id) };
  if (on) {
    const n = optionNode(h, p.phases, mainOf(p).exports);
    if (n.source) next = { ...next, sources: [...next.sources, n.source] };
    if (n.circuit) next = { ...next, circuits: [n.circuit, ...next.circuits] };
  }
  return next;
}

/** «Export to the grid is counted»: STD on the input, and the solar / battery lines count their export too (operator 25.11:
 *  without export a BASIC input does, and solar is a BASIC line — cost accounting without generation counters). */
export function setExport(p: KitProject, on: boolean): KitProject {
  return { ...p, sources: p.sources.map((s) => (s.role === 'MAIN_SUPPLY' || s.id === OPT_ID('solar') || s.id === OPT_ID('battery') ? { ...s, exports: on } : s)) };
}

/** Presets «What is in your home»: a quick start, then the switches and «Add a point» refine it. */
export const PRESETS: { key: string; phases: 1 | 3; have: Have[]; build?: () => KitProject }[] = [
  { key: 'flat', phases: 1, have: ['boiler'] },
  { key: 'house', phases: 1, have: ['heatpump', 'boiler'] },
  { key: 'solar', phases: 1, have: ['solar', 'ev'] },
  { key: 'house3', phases: 3, have: ['heatpump', 'ev'] },
  { key: 'full', phases: 3, have: ['solar', 'battery', 'ev', 'heatpump'] },
  { key: 'workshop', phases: 3, have: [], build: () => workshopProject() },
  { key: 'carpark', phases: 1, have: [], build: () => carparkProject() },
];
/** The site's household names (/hardware scenarios, demo ?scenario=) → a preset, for `/kit?preset=<name>` links. */
const PRESET_ALIASES: Record<string, string> = { 'heatpump-ev': 'house3', 'car-park': 'carpark', exports: 'solar', 'house-3p': 'house3' };
export const presetProject = (key: string): KitProject | null => {
  const x = PRESETS.find((y) => y.key === (PRESET_ALIASES[key] ?? key));
  return x ? (x.build ? x.build() : projectFromAnswers(x.phases, x.have)) : null;
};

/** The first nodes from a preset (phases; what is in the home) plus two ordinary circuits. */
export function projectFromAnswers(phases: 1 | 3, have: Have[]): KitProject {
  let p = emptyProject(phases);
  p.sources[0].amps = phases === 3 ? 32 : 63;
  p.circuits = [
    { id: newId('c'), role: 'CIRCUIT_BREAKER', name: t('kit.n_kitchen'), amps: 20, poles: 1, phase: 1 },
    { id: newId('c'), role: 'CIRCUIT_BREAKER', name: t('kit.n_sockets'), amps: 16, poles: 1, phase: phases === 3 ? 2 : 1 },
  ];
  if (have.includes('solar') || have.includes('battery')) p = setExport(p, true);
  for (const h of HAVE) if (have.includes(h)) p = setOption(p, h, true);
  return p;
}

/** A three-phase workshop: accounting on all phases, two three-phase machines, lights and sockets. */
function workshopProject(): KitProject {
  const p = { ...emptyProject(3), billing: true, name: t('kit.preset_workshop') };
  p.sources[0].amps = 63;
  const c = (name: string, amps: number, poles: 1 | 3, phase: 1 | 2 | 3, role: LoadRole = 'DEVICE_LOAD'): ProjectCircuit => ({ id: newId('c'), role, name, amps, poles, phase });
  p.circuits = [c(t('kit.n_compressor'), 25, 3, 1), c(t('kit.n_machines'), 32, 3, 1), c(t('kit.n_lights'), 10, 1, 1, 'CIRCUIT_BREAKER'), c(t('kit.n_sockets'), 16, 1, 2, 'CIRCUIT_BREAKER')];
  return p;
}
/** A car park: three chargers, the input counted like the meter (fees and margin need it). */
function carparkProject(): KitProject {
  const p = { ...emptyProject(1), billing: true, name: t('kit.preset_carpark') };
  p.sources[0].amps = 100;
  p.circuits = [1, 2, 3].map((n) => ({ id: newId('c'), role: 'EV_CHARGING' as LoadRole, name: t('kit.n_charger', { n }), amps: 32, poles: 1 as const, phase: 1 as const }));
  return p;
}

/** Phases switched: three-pole circuits become single-pole on L1 (as the shop does). */
export function setPhases(p: KitProject, phases: 1 | 3): KitProject {
  return { ...p, phases, circuits: p.circuits.map((c) => (phases === 1 ? { ...c, poles: 1 as const, phase: 1 as const } : c)) };
}

const FLOW_ICON: Record<string, FlowIcon> = { EV_CHARGING: 'car', HEATING_COOLING: 'flame', DEVICE_LOAD: 'drop', STORAGE_SYSTEM: 'layers', ZONE_LOAD: 'home', SMART_APPLIANCE: 'plug', CIRCUIT_BREAKER: 'plug' };
const REST_KW = 0.35;
const loadKw = (c: ProjectCircuit) => (EXAMPLE_KW[c.role] ?? 0.3) * (c.poles === 3 ? 1.6 : 1);

/** The project as the dashboard's flow frame, on example numbers. The input shows direction only when it counts
 *  both ways (STD, a source that feeds back) — as the real hub draws it. */
export function exampleFrame(p: KitProject): FlowFrame {
  const gen = p.sources.filter((s) => s.role === 'RENEWABLE_SOURCE' || s.role === 'ALTERNATIVE_SUPPLY');
  const solar = gen.length ? gen.reduce((a, s) => a + (EXAMPLE_KW[s.role] ?? 0), 0) : null;
  const loads: FlowLoad[] = [
    ...p.sources.filter((s) => s.role === 'STORAGE_SYSTEM').map((s) => ({ id: s.id, name: s.name, short: s.name, icon: 'layers' as FlowIcon, v: EXAMPLE_KW.STORAGE_SYSTEM })),
    ...p.circuits.map((c) => ({ id: c.id, name: c.name, short: c.name, icon: FLOW_ICON[c.role] ?? 'plug', v: Math.round(loadKw(c) * 100) / 100 })),
  ];
  // A group with its own feeder point: the feeder reads its members plus the rest of the group (example), and the
  // members are its breakdown — they don't add on top of it (flowGroups canon).
  const GROUP_REST_KW = 0.25;
  const trunked = new Set<string>();
  for (const g of p.groups) {
    if (!g.feeder) continue;
    const members = loads.filter((l) => p.circuits.some((c) => c.id === l.id && c.group === g.id));
    members.forEach((m) => trunked.add(m.id));
    loads.push({ id: `feeder-${g.id}`, name: g.name, short: g.name, icon: 'layers', v: Math.round((members.reduce((a, m) => a + (m.v ?? 0), 0) + GROUP_REST_KW) * 100) / 100 });
  }
  const house = loads.reduce((a, l) => a + (trunked.has(l.id) ? 0 : l.v ?? 0), 0) + REST_KW;
  loads.push({ id: '__other__', name: t('flow.other'), icon: 'plug', v: REST_KW, synthetic: true });
  const direction = inputIsStd(p);
  const grid = house - (solar ?? 0);
  const groups: FlowGroup[] = p.groups.map((g) => ({
    id: g.id, name: g.remote ? `${g.name} · ${t('kit.onNodeShort')}` : g.name,
    ids: p.circuits.filter((c) => c.group === g.id).map((c) => c.id), ...(g.feeder ? { trunk: `feeder-${g.id}` } : {}),
  })).filter((g) => g.ids.length > 0);
  return { grid: direction ? grid : Math.abs(grid), solar, house, loads, groups, gridHasDirection: direction, gridPresent: true, houseKnown: true };
}

/** A project from the address: `?p=<code>` (a shared project), `?p=<name>` or `?preset=<name>` (the site's five households). */
const readLink = (): KitProject | null => {
  const where = window.location.hash + window.location.search;
  const m = /[?&]p=([A-Za-z0-9_-]+)/.exec(where);
  // `?p=` takes a project code or one of the five household names (the site's /kit?p=flat).
  if (m) return decodeProject(m[1]) ?? presetProject(m[1]);
  const pr = /[?&]preset=([a-z0-9-]+)/.exec(where);
  return pr ? presetProject(pr[1]) : null;
};

// ── node editor ────────────────────────────────────────────────────────────────────────────────

type Edit = { kind: 'source'; node: ProjectSource } | { kind: 'circuit'; node: ProjectCircuit };

const NodeDialog: React.FC<{ edit: Edit | null; project: KitProject; onSave: (e: Edit) => void; onDelete: (e: Edit) => void; onClose: () => void }> =
  ({ edit, project, onSave, onDelete, onClose }) => {
    const [e, setE] = useState<Edit | null>(edit);
    const top = useVisibleTop();
    useEffect(() => setE(edit), [edit]);
    if (!e) return null;
    type Patch = Partial<Omit<ProjectCircuit, 'role'> & Omit<ProjectSource, 'role'>> & { role?: string };
    const set = (patch: Patch) => setE({ ...e, node: { ...(e.node as object), ...patch } } as Edit);
    const isMain = e.kind === 'source' && e.node.role === 'MAIN_SUPPLY';
    return (
      <Dialog open onClose={onClose} fullWidth maxWidth="xs" {...dialogAt(top)}>
        <DialogTitle>{e.kind === 'source' ? t('kit.editSource') : t('kit.editCircuit')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label={t('kit.name')} value={e.node.name} inputProps={{ maxLength: 40 }} onChange={(x) => set({ name: x.target.value })} />
            {!isMain && (
              <TextField select label={t('kit.role')} value={e.node.role} onChange={(x) => set({ role: x.target.value })}>
                {(e.kind === 'source' ? SOURCE_ROLES.filter((r) => r !== 'MAIN_SUPPLY') : LOAD_ROLES).map((r) => <MenuItem key={r} value={r}>{t(`kit.role_${r}`)}</MenuItem>)}
              </TextField>
            )}
            <TextField label={t('kit.amps')} type="number" value={e.node.amps} helperText={t('kit.ampsHint')}
              onChange={(x) => set({ amps: Math.max(1, Math.min(400, Number(x.target.value) || 1)) })} />
            {e.kind === 'source' && (
              <ToggleButtonGroup exclusive size="small" value={e.node.exports ? 'y' : 'n'} onChange={(_, v) => v && set({ exports: v === 'y' })}>
                <ToggleButton value="n">{t('kit.exportsNo')}</ToggleButton>
                <ToggleButton value="y">{t('kit.exportsYes')}</ToggleButton>
              </ToggleButtonGroup>
            )}
            {e.kind === 'circuit' && project.phases === 3 && (
              <Stack direction="row" spacing={2}>
                <TextField select label={t('kit.poles')} value={e.node.poles} sx={{ flex: 1 }} onChange={(x) => set({ poles: Number(x.target.value) as 1 | 3 })}>
                  <MenuItem value={1}>{t('kit.poles1')}</MenuItem><MenuItem value={3}>{t('kit.poles3')}</MenuItem>
                </TextField>
                {e.node.poles === 1 && (
                  <TextField select label={t('kit.phase')} value={e.node.phase} sx={{ flex: 1 }} onChange={(x) => set({ phase: Number(x.target.value) as 1 | 2 | 3 })}>
                    {[1, 2, 3].map((n) => <MenuItem key={n} value={n}>L{n}</MenuItem>)}
                  </TextField>
                )}
              </Stack>
            )}
            {e.kind === 'circuit' && (
              <TextField select label={t('kit.group')} value={e.node.group ?? ''} onChange={(x) => set({ group: x.target.value || undefined })}>
                <MenuItem value="">{t('kit.noGroup')}</MenuItem>
                {project.groups.map((g) => <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>)}
              </TextField>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          {!isMain && <Button color="error" onClick={() => onDelete(e)} sx={{ mr: 'auto' }}>{t('kit.delete')}</Button>}
          <Button onClick={onClose}>{t('kit.cancel')}</Button>
          <Button variant="contained" onClick={() => onSave(e)}>{t('kit.done')}</Button>
        </DialogActions>
      </Dialog>
    );
  };

// ── views ──────────────────────────────────────────────────────────────────────────────────────

const AddTile: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <Button variant="outlined" startIcon={<AddIcon />} onClick={onClick} sx={{ borderStyle: 'dashed', minWidth: 130, minHeight: 56 }}>{label}</Button>
);

const PanelView: React.FC<{ p: KitProject; hot: Set<string>; onEdit: (e: Edit) => void; onAdd: (k: 'source' | 'circuit') => void }> = ({ p, hot, onEdit, onAdd }) => {
  const main = p.sources.find((s) => s.role === 'MAIN_SUPPLY')!;
  const items: { id: string; w: number; label: string; amps: number; role: string; edit: Edit }[] = [
    { id: main.id, w: p.phases === 3 ? 3 : 2, label: main.name, amps: main.amps, role: main.role, edit: { kind: 'source', node: main } },
    ...p.sources.filter((s) => s !== main).map((s) => ({ id: s.id, w: 1, label: s.name, amps: s.amps, role: s.role, edit: { kind: 'source', node: s } as Edit })),
    ...p.circuits.map((c) => ({ id: c.id, w: c.poles, label: c.name, amps: c.amps, role: c.role, edit: { kind: 'circuit', node: c } as Edit })),
  ];
  const rails: typeof items[] = [[]];
  for (const it of items) {
    const r = rails[rails.length - 1];
    if (r.reduce((a, x) => a + x.w, 0) + it.w > RAIL) rails.push([it]); else r.push(it);
  }
  return (
    <Stack spacing={1.5}>
      {rails.map((r, i) => (
        <Box key={i} sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover', border: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${RAIL}, 1fr)`, gap: 0.5, minHeight: 104 }}>
            {r.map((x) => (
              <Tooltip key={x.id} title={`${x.label} · ${x.amps} A`}>
                <Card variant="outlined" onClick={() => onEdit(x.edit)} role="button"
                  sx={{ gridColumn: `span ${x.w}`, p: 0.75, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
                    borderColor: hot.has(x.id) ? 'primary.main' : undefined, borderWidth: hot.has(x.id) ? 2 : 1 }}>
                  <Typography variant="caption" fontWeight={700}>{x.amps} A</Typography>
                  <Box sx={{ width: 10, height: 22, borderRadius: 0.5, bgcolor: x.role === 'MAIN_SUPPLY' ? 'error.main' : 'text.secondary' }} />
                  <Box sx={{ color: 'primary.main', display: 'flex' }}>{icon(x.role)}</Box>
                  <Typography variant="caption" noWrap sx={{ maxWidth: '100%', fontSize: 10 }}>{x.label}</Typography>
                </Card>
              </Tooltip>
            ))}
          </Box>
        </Box>
      ))}
      <Stack direction="row" spacing={1}>
        <AddTile label={t('kit.addCircuit')} onClick={() => onAdd('circuit')} />
        {p.sources.length < 4 && <AddTile label={t('kit.addSource')} onClick={() => onAdd('source')} />}
      </Stack>
      <Typography variant="caption" color="text.secondary">{t('kit.panelHint', { n: RAIL })}</Typography>
    </Stack>
  );
};

// ── the side: what the kit holds ───────────────────────────────────────────────────────────────

const lineTitle = (l: KitLine) => t(`kit.line_${l.title.replace(/^sct013_\d+$/, 'sct013')}`, { a: l.title.split('_')[1] ?? '' });

/** Where each module / clamp goes (operator 25.11): a module lists the points on its channels (with its phase on a
 *  three-phase supply), the clamps list their points. */
export function slotName(p: KitProject, id: string): string {
  const src = p.sources.find((x) => x.id === id);
  if (src) return src.role === 'MAIN_SUPPLY' ? t('kit.inputPoint') : src.name;
  const c = p.circuits.find((x) => x.id === id);
  if (c) return c.name;
  const g = id.startsWith('feeder-') ? p.groups.find((x) => `feeder-${x.id}` === id) : undefined;
  return g ? t('kit.feederOf', { name: g.name }) : id;
}

const UnitsList: React.FC<{ line: KitLine; p: KitProject }> = ({ line, p }) => {
  const three = p.phases === 3;
  const units = line.units ?? [];
  const ph = (n: number) => (three ? `L${n}` : '');
  if (line.group === 'sensors') {
    const names = units.map(([u]) => `${slotName(p, u.id)}${three ? ` ${ph(u.phase)}` : ''}`);
    return <Typography variant="caption" color="text.secondary" component="div">{names.join(', ')}</Typography>;
  }
  return (
    <>
      {units.map((u, i) => (
        <Typography key={i} variant="caption" color="text.secondary" component="div">
          {units.length > 1 ? `${i + 1}. ` : ''}{three ? `${ph(u[0]?.phase ?? 1)}: ` : ''}{u.map((x) => slotName(p, x.id)).join(', ')}
        </Typography>
      ))}
    </>
  );
};

type AliRow = { head: string; where: string; url?: string };

/** The kit as a plain list to fill a cart by hand (AliExpress): quantity, name, and where it goes. */
export function kitAsText(p: KitProject, lines: KitLine[]): string {
  return kitRows(p, lines).map((r) => r.head + r.where + (r.url ? ` (${r.url})` : '')).join('\n');
}
export function kitRows(p: KitProject, lines: KitLine[]): AliRow[] {
  return lines.map((l) => {
    const where = l.units?.length
      ? ` — ${l.group === 'sensors'
        ? l.units.map(([u]) => slotName(p, u.id) + (p.phases === 3 ? ` L${u.phase}` : '')).join(', ')
        : l.units.map((u) => (p.phases === 3 ? `L${u[0]?.phase ?? 1}: ` : '') + u.map((x) => slotName(p, x.id)).join(', ')).join('; ')}`
      : '';
    return { head: `${l.qty} × ${lineTitle(l)}`, where, url: l.product && ALIEXPRESS_PRODUCTS[l.product] ? tagAli(ALIEXPRESS_PRODUCTS[l.product]) : undefined };
  });
}

const AliDialog: React.FC<{ open: boolean; onClose: () => void; text: string; rows: AliRow[] }> = ({ open, onClose, text, rows }) => {
  const [copied, setCopied] = useState(false);
  const top = useVisibleTop();
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* select by hand */ } };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" {...dialogAt(top)}>
      <DialogTitle>{t('kit.aliTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 1.5 }}>{t('kit.aliHow')}</Typography>
        <Stack spacing={0.75} sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
          {rows.map((r, i) => (
            <Typography key={i} variant="body2" sx={{ fontSize: 13 }}>
              {r.url ? <Link href={r.url} target="_blank" rel="noopener" data-ali-dest={ALI_DEST_ITEM} onClick={() => kitEvent('aliexpress', { ali_dest: ALI_DEST_ITEM })}>{r.head}</Link> : r.head}{r.where}
            </Typography>
          ))}
        </Stack>
        {!ALIEXPRESS_URL && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>{t('kit.aliNoLink')}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={copy}>{copied ? t('kit.copied') : t('kit.aliCopy')}</Button>
        <Button variant="contained" disabled={!ALIEXPRESS_URL} href={ALIEXPRESS_URL ? tagAli(ALIEXPRESS_URL) : undefined} target="_blank" rel="noopener" data-ali-dest={ALI_DEST_STORE} onClick={() => kitEvent('aliexpress', { ali_dest: ALI_DEST_STORE })}>{t('kit.aliOpen')}</Button>
      </DialogActions>
    </Dialog>
  );
};

const KitSide: React.FC<{ p: KitProject; onHover: (ids: string[]) => void; onCopy: () => void; copied: boolean }> = ({ p, onHover, onCopy, copied }) => {
  const [ali, setAli] = useState(false);
  const shop = useShopCatalog(CATALOG);
  const loading = shop.source === 'loading';
  const live = shop.source === 'live';
  const k = useMemo(() => deriveKit(p, shop.catalog), [p, shop.catalog]);
  const items = shop.catalog.items;
  // The hub's price comes from the catalog (02.12) and counts in the total (operator 02.12, kit-total).
  const hubItem = k.hubPriced ? items[HUB_KEY] : undefined;
  const isHub = (l: KitLine) => l.key === 'hub';
  // Lines without a price, not counting the hub (it has its own note when unpriced) nor what the shop doesn't sell now.
  const unpricedShown = k.unpriced - (live ? k.missing : 0) - 1;
  const cents = (c: number) => money(c / 100);
  const stubs = new Set(k.lines.map((l) => l.stub).filter(Boolean));
  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>{t('kit.yourKit')}</Typography>
      <Stack divider={<Divider flexItem />} spacing={0.75}>
        {k.lines.map((l) => (
          <Stack key={l.key} direction="row" spacing={1} alignItems="baseline" onMouseEnter={() => onHover(l.covers)} onMouseLeave={() => onHover([])}>
            <Typography variant="body2" sx={{ minWidth: 28, fontWeight: 700 }}>{l.qty}×</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2">{lineTitle(l)}{l.stub ? ' *' : ''}</Typography>
              {l.units && <UnitsList line={l} p={p} />}
              {isHub(l) && hubItem && <Typography variant="caption" color="text.secondary" component="div" data-testid="kit-hub-note">{t('kit.hubDiscountNote')}</Typography>}
            </Box>
            {/* An indicative price per line, linked to its live product card (commerce 29.11); no number → the shop prices it. */}
            {(l.product || isHub(l)) && loading ? (
              <Skeleton variant="text" width={52} data-testid="kit-price-loading" />
            ) : isHub(l) && hubItem ? (
              <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }} data-testid="kit-line-price">
                {hubItem.url
                  ? <Link href={tagShop(new URL(hubItem.url, SHOP_BASE).toString(), firstTouch())} target="_blank" rel="noopener" color="inherit" underline="hover" onClick={() => kitEvent('product', { product: HUB_KEY })}>{cents(lineCents(hubItem.price.value, l.qty))}</Link>
                  : cents(lineCents(hubItem.price.value, l.qty))}
              </Typography>
            ) : l.product && items[l.product] ? (
              <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }} data-testid="kit-line-price">
                {items[l.product].url
                  ? <Link href={tagShop(new URL(items[l.product].url!, SHOP_BASE).toString(), firstTouch())} target="_blank" rel="noopener" color="inherit" underline="hover" onClick={() => kitEvent('product', { product: l.product })}>{cents(lineCents(items[l.product].price.value, l.qty))}</Link>
                  : cents(lineCents(items[l.product].price.value, l.qty))}
              </Typography>
            ) : l.product && live ? (
              // The live catalog leaves out what the shop doesn't sell now (archived / unpublished): say so, never price 0.
              <Typography variant="body2" color="warning.main" sx={{ whiteSpace: 'nowrap' }}>{t('kit.notInShop')}</Typography>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{t('kit.priceInShop')}</Typography>
            )}
          </Stack>
        ))}
      </Stack>
      <Stack direction="row" sx={{ mt: 1.5 }}>
        {/* The sum of the prices shown above, the hub included (operator 02.12, kit-total), indicative: the cart applies the
            hub's −$1 per order and is the final word. Without the hub's price the total says so, never passes as whole. */}
        <Typography fontWeight={700}>{t('kit.subtotal')}</Typography>
        <Typography fontWeight={700} sx={{ ml: 'auto', pl: 1, whiteSpace: 'nowrap' }} data-testid="kit-total">{loading ? <Skeleton variant="text" width={64} /> : cents(k.totalCents)}</Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div">{t('kit.addedInShop')}</Typography>
      {!loading && !k.hubPriced && <Typography variant="caption" color="warning.main" component="div" data-testid="kit-total-no-hub">{t('kit.totalNoHub')}</Typography>}
      <Typography variant="caption" color="text.secondary" component="div">
        {live && k.missing > 0 ? `${t('kit.notInShopNote', { n: k.missing })} ` : ''}
        {unpricedShown > 0 ? `${t('kit.totalNote', { n: unpricedShown })} ` : ''}{t('kit.hubFacts', { m: k.modules, max: MINI_HUB.buses * MINI_HUB.socketsPerBus, s: k.std, nodes: k.nodes, pts: k.points })}
      </Typography>
      {/* Where the numbers come from (operator 02.12): the snapshot form names its day — an old price
          without a date would be a claim we can no longer back. */}
      <Typography variant="caption" color="text.secondary" component="div" data-testid="kit-price-source">
        {loading ? t('kit.pricesLoading') : live ? t('kit.pricesLive') : t('kit.pricesSnapshot', { date: snapshotDay() })}
      </Typography>
      {k.messages.map((m, i) => (
        <Alert key={i} severity={m.level === 'block' ? 'error' : 'warning'} sx={{ mt: 1 }}>{t(`kit.msg_${m.key}`, { n: m.n ?? '' })}</Alert>
      ))}
      <Stack spacing={1} sx={{ mt: 2 }}>
        {/* Two ways to buy (operator 25.11): the shop takes the kit into its cart by link; AliExpress has no variants —
            the buyer fills the cart by hand from the list. */}
        {cartLive() ? (
          <Button variant="contained" startIcon={<ShoppingCartIcon />} disabled={loading || !k.cartUrl} href={!loading && k.cartUrl ? tagShop(k.cartUrl, firstTouch()) : undefined} target="_blank" rel="noopener" onClick={() => kitEvent('cart')}>
            {t('kit.toCart')}
          </Button>
        ) : (
          <Button variant="contained" startIcon={<ShoppingCartIcon />} href={tagShop(SHOP_CATALOG, firstTouch())} target="_blank" rel="noopener" onClick={() => kitEvent('catalog')}>
            {t('kit.toCatalog')}
          </Button>
        )}
        <Button variant="outlined" disabled={k.messages.some((m) => m.level === 'block')} onClick={() => { setAli(true); kitEvent('aliexpress_list'); }}>{t('kit.toAli')}</Button>
        <Stack direction="row" spacing={1}>
          <Button size="small" startIcon={<LinkIcon />} onClick={onCopy}>{copied ? t('kit.copied') : t('kit.copyLink')}</Button>
          <Button size="small" startIcon={<PrintIcon />} onClick={() => window.print()}>{t('kit.sheet')}</Button>
        </Stack>
      </Stack>
      <AliDialog open={ali} onClose={() => setAli(false)} text={kitAsText(p, k.lines)} rows={kitRows(p, k.lines)} />
      {/* Every rule still to confirm is listed, used by this kit or not (marketing: stubs stay explicit). */}
      <Alert severity="info" sx={{ mt: 2 }}>
        <Typography variant="caption" component="div" fontWeight={700}>{t('kit.stubsTitle')}</Typography>
        {RULE_STUBS.map((s) => <Typography key={s} variant="caption" component="div">{stubs.has(s) ? '* ' : '· '}{t(`kit.stub_${s}`)}</Typography>)}
      </Alert>
    </Card>
  );
};

// ── page: the dashboard's Energy flow card on the left, the settings panel on the right ─────────

const SettingsPanel: React.FC<{ p: KitProject; setP: (p: KitProject) => void; onEdit: (e: Edit) => void; onAdd: (k: 'source' | 'circuit', group?: string) => void }> =
  ({ p, setP, onEdit, onAdd }) => {
    const main = p.sources.find((s) => s.role === 'MAIN_SUPPLY')!;
    const optNode = (h: Have): Edit | null => {
      const id = OPT_ID(h);
      const s = p.sources.find((x) => x.id === id); if (s) return { kind: 'source', node: s };
      const c = p.circuits.find((x) => x.id === id); return c ? { kind: 'circuit', node: c } : null;
    };
    // Every point (the switched-on options too — they can go into a group), sources without a group first.
    const points: Edit[] = [
      ...p.sources.filter((s) => s.role !== 'MAIN_SUPPLY' && !s.id.startsWith('opt-')).map((s) => ({ kind: 'source', node: s } as Edit)),
      ...p.circuits.map((c) => ({ kind: 'circuit', node: c } as Edit)),
    ];
    const moveTo = (id: string, group?: string) => setP({ ...p, circuits: p.circuits.map((c) => (c.id === id ? { ...c, group } : c)) });
    const removeGroup = (id: string) => setP({ ...p, groups: p.groups.filter((g) => g.id !== id), circuits: p.circuits.map((c) => (c.group === id ? { ...c, group: undefined } : c)) });
    const sub = (e: Edit) => `${e.node.amps} A${e.kind === 'circuit' && p.phases === 3 ? (e.node.poles === 3 ? ' · 3P' : ` · L${e.node.phase}`) : ''}`;
    const addGroup = () => setP({ ...p, groups: [...p.groups, { id: newId('g'), name: t('kit.n_group', { n: p.groups.length + 1 }) }] });
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary">{t('kit.presets')}</Typography>
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
          {PRESETS.map((x) => <Chip key={x.key} label={t(`kit.preset_${x.key}`)} onClick={() => { setP(x.build ? x.build() : { ...projectFromAnswers(x.phases, x.have), name: p.name }); kitEvent('preset', { preset: x.key }); }} variant="outlined" />)}
        </Stack>

        <Typography variant="overline" color="text.secondary">{t('kit.mainInput')}</Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
          <ToggleButtonGroup exclusive size="small" value={p.phases} onChange={(_, v) => v && setP(setPhases(p, v))}>
            <ToggleButton value={1}>{t('kit.phase1')}</ToggleButton>
            <ToggleButton value={3}>{t('kit.phase3')}</ToggleButton>
          </ToggleButtonGroup>
          <TextField size="small" type="number" label={t('kit.mainAmps')} value={main.amps} sx={{ flex: 1, minWidth: 120, maxWidth: 200 }}
            onChange={(e) => setP({ ...p, sources: p.sources.map((s) => (s === main ? { ...s, amps: Math.max(1, Math.min(400, Number(e.target.value) || 1)) } : s)) })} />
        </Stack>
        <FormControlLabel label={t('kit.exportCounted')} control={<Switch checked={main.exports} onChange={(x) => setP(setExport(p, x.target.checked))} />} />
        <FormControlLabel label={t(p.phases === 3 ? 'kit.billing3' : 'kit.billing1')} control={<Switch checked={p.billing} onChange={(x) => setP({ ...p, billing: x.target.checked })} />} />
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 2 }}>
          {t(inputIsStd(p) ? (p.phases === 3 ? 'kit.inputStd3' : 'kit.inputStd1') : (p.phases === 3 ? 'kit.inputBasic3' : 'kit.inputBasic1'))}
        </Typography>

        <Typography variant="overline" color="text.secondary">{t('kit.q2')}</Typography>
        <Stack sx={{ mb: 2 }}>
          {HAVE.map((h) => {
            const e = optNode(h);
            return (
              <Stack key={h} direction="row" alignItems="center" spacing={1}>
                <FormControlLabel sx={{ flex: 1, mr: 0 }} label={t(`kit.have_${h}`)}
                  control={<Switch checked={!!e} onChange={(x) => setP(setOption(p, h, x.target.checked))} />} />
                {e && <Button size="small" onClick={() => onEdit(e)}>{sub(e)}</Button>}
              </Stack>
            );
          })}
        </Stack>

        <Typography variant="overline" color="text.secondary">{t('kit.points')}</Typography>
        {/* Points by group (operator 25.11: «Add a group» must make a group you can fill and see): each group is a
            block with its name, its points and «Add a point» into it; each point can be moved with its group picker. */}
        {[...p.groups.map((g) => ({ id: g.id as string | null, name: g.name })), ...(p.groups.length ? [{ id: null, name: t('kit.noGroup') }] : [{ id: null, name: '' }])].map((g) => {
          const list = points.filter((e) => (e.kind === 'circuit' ? e.node.group ?? null : null) === g.id);
          if (g.id === null && p.groups.length && !list.length) return null;
          return (
            <Box key={g.id ?? 'none'} sx={{ mb: 1.5, ...(g.id ? { p: 1, border: 1, borderColor: 'divider', borderRadius: 1.5 } : {}) }}>
              {g.id ? (
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
                  <TextField size="small" variant="standard" value={g.name} sx={{ flex: 1 }} inputProps={{ 'aria-label': t('kit.groupName') }}
                    onChange={(e) => setP({ ...p, groups: p.groups.map((x) => (x.id === g.id ? { ...x, name: e.target.value.slice(0, 40) } : x)) })} />
                  <Button size="small" color="inherit" onClick={() => removeGroup(g.id!)}>{t('kit.removeGroup')}</Button>
                </Stack>
              ) : g.name ? <Typography variant="caption" color="text.secondary">{g.name}</Typography> : null}
              {g.id && (() => {
                const grp = p.groups.find((x) => x.id === g.id)!;
                const setG = (patch: Partial<typeof grp>) => setP({ ...p, groups: p.groups.map((x) => (x.id === g.id ? { ...x, ...patch } : x)) });
                return (
                  <Box sx={{ mb: 0.5 }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <FormControlLabel sx={{ flex: 1, mr: 0 }} label={<Typography variant="body2">{t('kit.groupFeeder')}</Typography>}
                        control={<Switch size="small" checked={!!grp.feeder}
                          onChange={(x) => setG({ feeder: x.target.checked ? { amps: 32, poles: 1, phase: 1 } : undefined })} />} />
                      {grp.feeder && (
                        <TextField size="small" variant="standard" type="number" value={grp.feeder.amps} sx={{ width: 64 }}
                          inputProps={{ 'aria-label': t('kit.amps') }}
                          onChange={(x) => setG({ feeder: { ...grp.feeder!, amps: Math.max(1, Math.min(400, Number(x.target.value) || 1)) } })} />
                      )}
                      {grp.feeder && p.phases === 3 && (
                        <TextField select size="small" variant="standard" value={grp.feeder.poles === 3 ? '3P' : `L${grp.feeder.phase}`} sx={{ width: 64 }}
                          inputProps={{ 'aria-label': t('kit.phase') }}
                          onChange={(x) => setG({ feeder: { ...grp.feeder!, poles: x.target.value === '3P' ? 3 : 1, phase: (x.target.value === '3P' ? 1 : Number(x.target.value.slice(1))) as 1 | 2 | 3 } })}>
                          {['L1', 'L2', 'L3', '3P'].map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
                        </TextField>
                      )}
                    </Stack>
                    <FormControlLabel label={<Typography variant="body2">{t('kit.groupRemote')}</Typography>}
                      control={<Switch size="small" checked={!!grp.remote} onChange={(x) => setG({ remote: x.target.checked || undefined })} />} />
                    <Typography variant="caption" color="text.secondary" component="div">
                      {t(grp.feeder ? 'kit.groupFeederOn' : 'kit.groupVirtual')}{grp.remote ? ` ${t('kit.groupRemoteOn')}` : ''}
                    </Typography>
                  </Box>
                );
              })()}
              <Stack divider={<Divider flexItem />}>
                {list.map((e) => (
                  <Stack key={e.node.id} direction="row" alignItems="center" spacing={1} sx={{ py: 0.5 }}>
                    <Box sx={{ color: 'primary.main', display: 'flex' }}>{icon(e.node.role)}</Box>
                    <Typography variant="body2" sx={{ flex: 1 }} noWrap>{e.node.name}</Typography>
                    {e.kind === 'circuit' && p.groups.length > 0 && (
                      <TextField select size="small" variant="standard" value={e.node.group ?? ''} sx={{ width: 110 }}
                        inputProps={{ 'aria-label': t('kit.group') }} SelectProps={{ displayEmpty: true }}
                        onChange={(x) => moveTo(e.node.id, x.target.value || undefined)}>
                        <MenuItem value="">{t('kit.noGroup')}</MenuItem>
                        {p.groups.map((gg) => <MenuItem key={gg.id} value={gg.id}>{gg.name}</MenuItem>)}
                      </TextField>
                    )}
                    <Button size="small" onClick={() => onEdit(e)}>{sub(e)}</Button>
                  </Stack>
                ))}
                {g.id && !list.length && <Typography variant="caption" color="text.secondary" sx={{ py: 0.5 }}>{t('kit.groupEmpty')}</Typography>}
              </Stack>
              {g.id && <Button size="small" startIcon={<AddIcon />} onClick={() => onAdd('circuit', g.id!)}>{t('kit.addPointHere')}</Button>}
            </Box>
          );
        })}
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => onAdd('circuit')}>{t('kit.addPoint')}</Button>
          {p.sources.length < 4 && <Button size="small" startIcon={<AddIcon />} onClick={() => onAdd('source')}>{t('kit.addSource')}</Button>}
          <Button size="small" startIcon={<AddIcon />} onClick={addGroup}>{t('kit.addGroup')}</Button>
        </Stack>
      </Card>
    );
  };

export const KitConfiguratorPage: React.FC = () => {
  const [p, setP] = useState<KitProject>(() => readLink() ?? projectFromAnswers(1, ['heatpump', 'boiler']));
  const [view, setView] = useState<'flow' | 'panel'>('flow');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [hot, setHot] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const frame = useMemo(() => exampleFrame(p), [p]);
  useReportHeight();
  const embedded = useMemo(() => inFrame(), []);
  // The page may keep its own address in step (`/kit?p=…`), so a reload or a shared tab opens this project.
  useEffect(() => {
    const id = setTimeout(() => kitEvent('project', { p: encodeProject(p) }), 600);
    return () => clearTimeout(id);
  }, [p]);

  const save = (e: Edit) => {
    setP((x) => {
      if (e.kind === 'source') {
        const exists = x.sources.some((s) => s.id === e.node.id);
        return { ...x, sources: exists ? x.sources.map((s) => (s.id === e.node.id ? e.node : s)) : [...x.sources, e.node] };
      }
      const exists = x.circuits.some((c) => c.id === e.node.id);
      return { ...x, circuits: exists ? x.circuits.map((c) => (c.id === e.node.id ? e.node : c)) : [...x.circuits, e.node] };
    });
    setEdit(null);
  };
  const del = (e: Edit) => {
    setP((x) => (e.kind === 'source' ? { ...x, sources: x.sources.filter((s) => s.id !== e.node.id) } : { ...x, circuits: x.circuits.filter((c) => c.id !== e.node.id) }));
    setEdit(null);
  };
  const add = (k: 'source' | 'circuit', group?: string) => setEdit(k === 'source'
    ? { kind: 'source', node: { id: newId('s'), role: 'ALTERNATIVE_SUPPLY' as SourceRole, name: t('kit.n_source'), amps: 25, exports: false } }
    : { kind: 'circuit', node: { id: newId('c'), role: 'CIRCUIT_BREAKER', name: t('kit.n_circuit'), amps: 16, poles: 1, phase: 1, ...(group ? { group } : {}) } });
  const copy = async () => {
    const code = encodeProject(p);
    const url = shareUrl(code);
    try { await navigator.clipboard.writeText(url); } catch { /* the address bar has it too */ }
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/kit?p=${code}`);
    kitEvent('copy_link', { p: code });
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1320, mx: 'auto' }}>
      {/* On the site's /kit page the page has its own H1: no second title. No «prototype» chip anywhere (
          30.11): the tool goes to rbgrid.io and its frames, where the chip reads as «not ready to use». */}
      {!embedded && <Typography variant="h4" fontWeight={800} sx={{ mb: 0.5 }}>{t('kit.title')}</Typography>}
      <Typography color="text.secondary" sx={{ mb: 3 }}>{t('kit.lead')}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 380px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField size="small" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value.slice(0, 60) })} sx={{ width: 220 }} inputProps={{ 'aria-label': t('kit.projectName') }} />
            <ToggleButtonGroup exclusive size="small" value={view} onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="flow">{t('kit.viewFlow')}</ToggleButton>
              <ToggleButton value="panel">{t('kit.viewPanel')}</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
          {view === 'flow' ? <HomeFlowCard frame={frame} /> : <PanelView p={p} hot={hot} onEdit={setEdit} onAdd={add} />}
          <Typography variant="caption" color="text.secondary">{t('kit.exampleNote')}</Typography>
          <KitSide p={p} onHover={(ids) => setHot(new Set(ids))} onCopy={copy} copied={copied} />
        </Stack>
        <Box sx={{ position: { md: 'sticky' }, top: 16 }}>
          <SettingsPanel p={p} setP={setP} onEdit={setEdit} onAdd={add} />
        </Box>
      </Box>
      <NodeDialog edit={edit} project={p} onSave={save} onDelete={del} onClose={() => setEdit(null)} />
    </Box>
  );
};

export default KitConfiguratorPage;
