# RBgrid kit project — one format for the configurator, the cart, the demo and the hub wizard

Version 1 · 2026-11-25 · code: `src/kit/project.ts` (format), `src/kit/derive.ts` (what is sold), tests `src/kit/kit.test.ts`.

## 1. What the project holds — and what it never holds

The project is **what the buyer says about the home**, nothing else:

| field | meaning |
|---|---|
| `name` | the project's name (≤ 60) |
| `phases` | 1 or 3 |
| `billing` | accurate accounting on the main input: 1 phase «like the utility meter», 3 phases «on all phases» |
| `sources[]` | `role`, `name`, `amps` (breaker current), `exports` (export is counted; on the main input: «export to the grid is counted») |
| `circuits[]` | `role`, `name`, `amps`, `poles` 1/3, `phase` 1..3, optional `group` |
| `groups[]` | `name`; optional `feeder` {`amps`, `poles`, `phase`} — the group's own point on the line that feeds it (else the group is virtual, Σ its points); optional `remote` — measured by a remote ESP-NOW node |

Roles are the hub's own point roles: sources `MAIN_SUPPLY` (always one), `RENEWABLE_SOURCE`, `STORAGE_SYSTEM`, `ALTERNATIVE_SUPPLY`; circuits `CIRCUIT_BREAKER`, `DEVICE_LOAD`, `ZONE_LOAD`, `EV_CHARGING`, `HEATING_COOLING`, `SMART_APPLIANCE`. The wizard and the demo already speak them.

**Not in the project:** module models, clamp ratings, bus layout, prices, the cart. They are derived each time from the project and the live catalogue (`derive.ts`), so a rule or price change re-prices an old link instead of freezing a stale kit. **No physical binding** either (which module channel is which circuit): the hub's wizard asks the person (25.11).

The two views — energy flow and panel (rails of breakers) — draw the same project. The panel order is not stored: rails are filled in circuit order (as the shop places breakers).

## 2. Wire form (the link)

Compact JSON, base64url, in `?p=<code>`:

```
{ v:1, n:name, f:phases, b:billing 0|1,
  s:[[role, name, amps, exports 0|1], …],
  c:[[role, name, amps, poles, phase, groupIndex|-1], …],
  g:[groupName | [groupName, feederAmps|0, feederPoles, feederPhase, remote 0|1], …] }
```

Decoding never throws: junk → `null` (the page starts fresh); values are clamped (names ≤ 40, amps 1..400, ≤ 48 circuits, ≤ 4 sources, ≤ 12 groups, unknown roles → the generic one, a missing grid input is added).

## 3. The four places

| place | reads | writes |
|---|---|---|
| configurator (demo-build screen, embedded on rbgrid.io `/hardware`) | `?p=` | the project → `?p=`, the cart link |
| cart `shop.rbamp.com/kit?i=221x1,<catalog key>x<qty>,…&src=rbgrid.io` (the shop's kit link, agreed 25.11: keys or variant ids, idempotent; hub = variant 221 until it has a key) | the derived priced lines + the hub | — (the project code `p=` is supported by the shop but NOT sent yet: a GET link lands in server logs with the buyer's room names — operator's decision) |
| AliExpress | the kit as a list to add by hand, with where each piece goes; store / product links from the operator | — |
| demo «your home» | `?p=` → simulated points (next step, not built) | — |
| hub wizard | `?p=` or a pasted code → names, roles, clamp ratings suggested; the person confirms circuit ↔ channel (next step, not built) | — |

rbamp.com's extended configurator: same format, more source/circuit kinds later (v stays 1 while fields are only added).

## 4. Derivation rules (RBgrid mode) and their sources

- **Main input (operator 25.11):** 1 phase — STD-UI1 when export to the grid is counted or accounting «like the utility meter» is wanted; 3 phases — STD-U3I3 when accounting on all phases (or export) is wanted. Otherwise one BASIC SCT-UI1 module per phase on the input: three separate modules on a three-phase input, not packed with the circuits. Kit sensor 60 A for a main breaker ≤ 60 A, else 100 A; above 100 A the cart is blocked (the shop's message «big»).
- Another source (solar, battery) gets its own STD-UI1 only when its export is counted; otherwise it is a BASIC channel — cost accounting without generation counters (operator 25.11). The solar / battery switches follow «export counted» of the main input.
- Everything else is a BASIC channel; a BASIC module measures only its own phase (the shop's per-phase rule), channels packed per phase into UI5 / UI3 at the lowest catalogue price; a three-pole circuit takes one channel per phase.
- Mini Hub 1.3.0: 2 buses × 4 sockets, per bus 3 BASIC + 1 STD-or-BASIC; 49 history points; up to 6 nodes (25.11).
- Groups: a virtual group adds nothing; a group with its own feeder point adds a BASIC channel (per phase for a three-pole feeder) and its clamp, and one point with history; a remote group's channels (and its feeder) go onto ESP-NOW node(s) — one node per 4 points, up to 6 nodes, their modules packed like the hub's but not on its sockets.
- One hub per order; its price is the shop's ($4.99 / $3.99 with a module, commerce) — not in the catalogue snapshot, so the hub line shows without a price.

### Rules nobody has given yet — explicit stubs (operator / rbAmp)

| stub | what the code does now |
|---|---|
| clamp rating by breaker current | the smallest SCT-013 rating ≥ the breaker current (5/10/20/30/50/60/100) |
| when a project needs a node | not decided; more modules than the Mini Hub's sockets is flagged «doesn't fit one hub» |
| ribbon cables | one per module, no product key yet (shown, not priced) |
| a node's own kit | board, power and which modules a node carries — not given; one node per 4 points of a remote group, shown without a price |

The old configurator has none of these: its kits let the buyer pick each clamp's rating, and its input sensor follows the main breaker (≤ 32 A → 60 A, else 100 A; here the threshold is 60 A — to confirm).
