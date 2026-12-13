# Tariffs

## Overview

The **Tariffs** page holds the hub's electricity price plan: time-of-use zones, per-kWh taxes and fees, VAT, and the price for energy you export. The hub applies the plan to every reading and computes cost and export value per measurement point. Open it from the left navigation, **Set up → Tariffs & prices** (the **Tariffs** tab), or from the **Tariff** card in **Settings → Site** (**Open “Tariffs”**).

The hub keeps **one tariff plan**. Editing it changes the rates used from then on; costs already recorded keep the rates that applied.

### When a dynamic price is on

The hub can take the price for each 15-minute period from a provider instead of from this plan. The page has two tabs, **Tariffs** and **Dynamic prices**. While a provider's price covers the current period, a note at the top of Tariffs says so: "A dynamic price is on. The hub prices each 15-minute period from it; the zone rates below apply only where it has no price (or are added on top, if set so on Prices). This plan's fees and VAT are added to spot prices." Its button **Open prices** is a shortcut to the other tab.

![The Tariffs page with the note that a dynamic price is on and a button leading to the Prices page](https://www.rbgrid.io/assets/img/webapp-docs/wa-tariffs-dynamic-on.webp)

**The plan does not stop mattering, and this is the part that surprises people.** It carries on doing four jobs:

- **It is the fallback.** Any period the provider and the backup have no price for is priced by the zone in effect for it, exactly as before.
- **It supplies the charges.** On a *spot* provider, this plan's per-kWh energy tax, grid fee and renewable levy, and its VAT, are applied on top of the market price. (On an *all-in* provider nothing of the plan is added — that is what stops the taxes being counted twice.)
- **It can add its zone rate.** With **Add the plan's zone rate** on (on Dynamic prices), the zone's buy price is added to the spot price.
- **Its currency is the money currency.** A price zone trading in another currency is refused by the hub, which converts nothing. Set the currency here first. If you change it after a provider is set, the hub skips that provider, and periods are priced by the backup or by this plan.

Export follows the **Export price** setting on Dynamic prices. Its default, **From the provider**, uses the provider's export price where the provider has one (Octopus Agile, Home Assistant) and this plan's grid export price everywhere else.

→ [Where your price comes from](hub-dynamic-prices.md) · [Dynamic prices](web-prices.md)

![The Tariff card in Settings: the plan, zones and prices are on the Tariffs page](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-tariff.webp)

> **A quick plan from the setup wizard.** The wizard's Tariff step sets a simple one- or two-zone plan from your bill price. It rebuilds the whole plan: taxes, fees, fixed payments and net metering are cleared, progressive is turned off, VAT is set to the value you enter, and the export price you enter (or 0) is written into every zone. If the hub's plan has more than the wizard sets — levies, net metering, progressive pricing, fixed payments or more than two zones — the wizard first asks "Replace the hub's tariff?". For anything more, use this page. → [First setup: the wizard](web-setup-wizard.md)

## Saving

Changes are kept in the page until you save. While there are changes, a bar shows at the top: *The tariff has unsaved changes*, with **Cancel** and **Save** (while a field has an error, *Fix the fields marked red*). Saving applies at once — "Tariff saved." — and the hub doesn't restart. If you leave the page or switch tabs with unsaved changes, the app asks first.

The new plan is applied in one step: the costing never sees a half-loaded plan, so no 15-minute period is priced at a mixture of your old and new rates, even when a period closes just as you press **Save**. If the new plan changes the zone in force right now, paired nodes end their current period at once.

**Save** stays disabled while:
- nothing has changed;
- the plan has no name;
- some hour of the week has no zone and there's no default zone;
- an enabled zone has no days;
- a field has an error.

## Plan settings

The header shows the plan name with an **active** chip. If the plan has an end date that has passed, a warning says so: the hub keeps pricing with it.

| Field | What it does |
|---|---|
| **Plan name** | Required. Your name for the plan. |
| **Provider** | Your supplier's name, for your reference. |
| **Plan type** | A label: Flat rate, Two-zone (day/night), Three-zone, Multi-zone, Progressive, Seasonal, Dynamic or Custom. Prices always come from the zones. For **Flat rate**, **Two-zone (day/night)** and **Three-zone**, the app warns when the number of enabled zones doesn't match (1, 2 or 3); for **Flat rate** with more than one zone it offers **One zone all day**. The other labels never warn. |
| **Currency** | The currency for all prices and costs. |
| **VAT %** | 0–100. Added to the energy price and the per-kWh fees (see *How cost is calculated*). |
| **Default zone** | The zone used for any hour that no other zone covers. |
| **Net metering (monthly kWh credit)** | Turns on the monthly kWh credit (see *Export valuation*). It's part of the plan: whatever it shows when you press **Save** is what the hub keeps. Set it to match your contract: on only if your supplier nets a month's export against a month's import. If you're paid per exported kWh instead (a Smart Export Guarantee tariff, for example), leave it off and enter the grid export price on each zone — exports are valued at it either way. Switching it off zeroes the month's import and export counters from the next 15-minute period; the credit balance is kept. |

### Taxes and charges

Three plan-level charges on the **Taxes and charges** card, each a rate per kWh, added to every zone's buy price before VAT:

- **Energy tax, <currency>/kWh**
- **Grid fee, <currency>/kWh**
- **Renewable levy, <currency>/kWh**

There's no tax field on a zone: taxes and fees apply to the whole plan. The card also shows **Progressive: on/off**, read-only; a progressive tariff can't be set up in the app.

### Fixed charges

The hub doesn't include fixed (monthly or yearly) charges in any cost, so the editor doesn't show them. Costs and forecasts are energy-based only. Charges saved earlier stay in the plan untouched.

## Zones

A zone is a price that applies during a time window on chosen days of the week.

![Tariffs: the plan (name, currency, VAT, provider, plan type, default zone, net metering), «The week by zones» bar, one card per zone (buy price, type, hours, days), taxes and charges](https://www.rbgrid.io/assets/img/webapp-docs/wa-tariffs-editor.webp)

- **Up to seven zones**, under **Zones (n)**. **Add zone** picks a type that isn't in use yet, and is greyed out once the plan has seven zones (a Holiday zone kept from earlier counts). Each zone's **Zone type** list offers only the types no other zone uses, so every zone has a type of its own.
- **One time window per zone**, combined with the days.
- Any hour no zone covers falls to the **Default zone**, so you don't have to cover all 24 hours yourself. Without a default zone, the zones have to cover every hour of the week before the app lets you save.

### Zone fields

| Field | What it does |
|---|---|
| **now** | A chip on the zone in force right now. |
| **On** | On hub 1.3.2 every saved zone applies, whatever this switch shows, and after **Save** it shows On again. To stop a zone applying, remove it. |
| **Zone type** | Night, Morning peak, Day, Evening peak, Late evening, Weekend or Critical peak. Sets the zone's priority (below) and, unless you renamed it, its name. It doesn't set the days. |
| **Buy price, <currency>/kWh** | The energy price in this zone, before taxes, fees and VAT. A new zone starts with the first zone's price. |
| **From / To** | The time window. It can cross midnight (22:00–06:00 works). From = To (for example 00:00–00:00) means the whole day: use it for whole-day zones, and not by accident. |
| **Days** | Monday to Sunday on/off. At least one day. |
| **Grid export price, <currency>/kWh** | The value of one exported kWh in this zone. Every zone shows the field, whatever the net-metering toggle. A zone added in the app always gets a price of its own: the other zones' price, or 0 if they have none. |

The bin icon removes a zone after you confirm; the last zone can't be removed. The confirmation — "Remove zone "<name>"?" — says where that zone's hours go, in one of three ways:

- to the default zone: "Its hours go to the default zone "<zone>", unless another zone covers them.";
- if the zone you're removing **is** the default: "This is the default zone: hours without a zone of their own stay unpriced until you pick another default zone.";
- with no default zone at all: "Its hours stay unpriced until another zone takes them."

### Zone types and priority

When zones overlap, the hub applies the one with the highest-priority type:

1. Critical peak
2. Holiday
3. Weekend: on Saturday and Sunday only
4. Evening peak
5. Morning peak
6. Night
7. Late evening
8. Day

On Monday to Friday a Weekend zone ranks last, below Day, so any other zone that covers the same hours wins.

Notes:
- The type doesn't choose the days. A **Weekend** zone applies on the days you switch on under **Days**, like any other zone. For a Saturday-and-Sunday zone, switch on only those two days.
- **Holiday** dates can't be entered, so a Holiday zone never activates and the editor doesn't offer it. A Holiday zone saved earlier is kept.
- **Critical peak** is a fixed window like any other zone. It doesn't receive supplier-announced (day-ahead) events.

### Two windows on the same day

A zone has one time window. If your tariff has the same price in two separate windows of a day (for example a cheap night and a cheap midday), put the second window in a zone of another type with the same buy price.

### The week by zones

**The week by zones** shows which zone applies in every hour of the week. Below it, the app lists what it finds:

- **Hours without a zone.** With no default zone, an error, and **Save** stays disabled until the zones cover every hour or you pick a default zone. With a default zone, an info line names the default zone that takes them.
- **Overlaps:** which zone applies in those hours, and which zones it ranks above. The priority order is shown as a reminder only when zones overlap.
- **A zone that never applies**, and the zone that overrides it. Change its hours or days.

Check it after every change.

## Export valuation

Exported energy is valued at the **Grid export price** of the zone in effect: every zone carries one, 0 included. With a dynamic price on, the **Export price** setting on Dynamic prices decides instead (see *When a dynamic price is on*).

What the page shows for this:

- The **Grid export price** field on **every zone**, whatever the net-metering toggle (see *Zone fields*).
- Inside the net-metering block, so only with the toggle on: the **Selling ratio** field and the explainer "A zone's selling price is the money you get per exported kWh. The selling ratio prices exports in zones without their own selling price (buy price × ratio), and the hub uses it in the monthly kWh-credit settlement." In a plan edited in the app every zone has a price of its own, 0 included, so only the second use applies, and the ratio's hint reads: "Every zone has its own selling price, so the ratio doesn't price exports. It sets the share of a surplus month's kWh that goes into the credit (0–1)."
- **The selling ratio sets the kWh credit.** At the monthly settlement the hub adds a surplus month to the credit **at this ratio** (see [Economics](web-economics.md)). A plan starts at **0.7**, so unless you change it, a surplus month banks 70 % of the net surplus. Set it to your contract; 0 counts as 1 (full credit).
- With net metering **off**, that block is hidden. In its place, when some enabled zone has a grid export price above 0, the page says: "Exports are valued at the zones' sell prices below even with net metering off. Net metering adds the kWh credit on top. No feed-in contract? Set the sell prices to 0."

The hub values exports this way **whether net metering is on or off**. If your contract pays nothing for exported energy, set every zone's grid export price to 0. Watch for this after the setup wizard's quick tariff: its export price is written into every zone even though net metering stays off — open the zone cards and check.

The toggle is saved with the plan: if it's on when you press **Save**, the kWh credit is on from then. So set it to your contract and nothing else.

Export value = exported kWh × grid export price. No taxes, fees or VAT are applied to it, and it isn't subtracted from the cost: cost and export value are kept separately and shown side by side. Economics also shows **Net cost** (cost − the grid export earnings) and **Net energy** (imported − exported); the tile with that value is **Grid export earnings**.

Net metering **adds** a **kWh credit** on top: Economics shows a "Net metering — kWh credit" block with the credit balance, import and export this period, and credit earned and used. The credit is settled at each boundary of the local calendar month and doesn't change the money figures. It doesn't require a Main Supply point. Binding your supply as the **Main** point is still recommended, so the hub's totals describe your whole connection.

## How cost is calculated

> The chain end to end — the 15-minute period, the zone in effect for it, what happens when the clock or the link wasn't there — is on its own page: [How cost is calculated](web-cost-calculation.md). The formula and example below stay here because this is the page you are on while building the plan.

For each measurement point and each reading:

```
cost = ( kWh × zone buy price  +  kWh × (grid fee + energy tax + renewable levy) ) × (1 + VAT% / 100)
```

The zone buy price is the rate of the zone in effect for that energy. Every point, on a module or behind a node, is costed once per 15-minute period, at the zone in effect at the middle of that period, and the cost is stored with the period. Day, month and year costs are the sums of these. Nothing is prorated, and fixed charges aren't added (see *Fixed charges*). Months are calendar months.

### Example: a day/night plan

A plan with two zones, **Day** 07:00–23:00 at 0.30 and **Night** 23:00–07:00 at 0.15 per kWh, a **Grid fee** of 0.05 per kWh and **VAT** 20 %.

| Energy | Zone | Cost |
|---|---|---|
| 2 kWh at 14:00 | Day | (2 × 0.30 + 2 × 0.05) × 1.20 = **0.84** |
| 2 kWh at 02:00 | Night | (2 × 0.15 + 2 × 0.05) × 1.20 = **0.48** |

The same 2 kWh cost less at night because the zone's buy price is lower; the fee and VAT apply in both zones.

## Where you see cost

- **Economics:** cost, export value and net for a point and a period, and a split by zone since the hub's last restart. → [Economics](web-economics.md)
- **History:** the **Money** metric per point. → [History](web-history.md)
- **Overview:** cost per hour now, today, month to date, a month forecast and the **Tariff · today** ribbon. → [The Overview](web-dashboard.md)

## Backup

The tariff plan is part of the hub's **restore point** (**Settings → Device → Restore point**): a copy of the hub's settings, points, tariffs, time and modules, kept on the hub. There's one restore point; a new one replaces the previous. It isn't a downloadable file, and there's no separate plan export. The dynamic-price settings (provider, zone, contract) are not in it: note them down.

## Troubleshooting

**The wrong zone applies**
- Check the hub's time and time zone (see [Time](web-time.md)). **Until the hub's clock is set, periods are priced at the plan's default zone** — deliberately, rather than whatever zone an unset clock happened to fall into. So a hub that came up without internet produces real energy at default-zone prices until it has the time.
- Energy counted during a break in measurement is also priced at the default zone, on a fixed plan as with dynamic prices; the rest of that period keeps its own zone. History says so on the record. → [How cost is calculated](web-cost-calculation.md)
- When zones overlap, the higher-priority type wins (list above). A Weekend zone wins only on Saturday and Sunday.
- Check the zone's **Days**. On hub 1.3.2 a zone switched off still applies: remove a zone you don't want.
- Open **The week by zones** to see the zone in effect for each hour, and which hours fall to the default zone.

**Cost is zero**
- Check that the zones have a buy price above 0.
- Check that the point has measured energy in that period.

**Export has no value, or a value you didn't expect**
- Exports are valued at the zones' grid export prices, with net metering on or off; with a dynamic price on, at the **Export price** setting (see *Export valuation*).
- Check each zone's **Grid export price**; set it to your contract's price, or 0. A zone exports at its own price, so check them all, not just the one in force now. Leave **Net metering** as your contract has it.

**I can't save**
- See *Saving*: a change to save, a plan name, a default zone (or every hour covered), at least one day on each enabled zone, and no field errors.
