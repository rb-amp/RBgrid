# Knowing when energy is cheapest, in time to use it

You can read yesterday's prices on any screen. What is hard is knowing, **right now**, whether this
15-minute period is one of the cheap ones — and having something act on that without you writing a price
comparison by hand and rewriting it every time your tariff changes.

The hub does the comparing. It works out which periods are the cheap ones under rules you set, and publishes
one small message saying what is open now and what opens next. Something else reads that message and acts.

> ⚠️ **The hub switches nothing.** There is no relay on it, and no setting that makes it turn anything on or
> off. It computes windows and publishes them. The decision and the switching belong to whatever reads the
> notification — a Home Assistant automation, a diverter, a charger that subscribes to MQTT itself. If you
> were looking for a device that controls a load by price, this is not that device.

---

## It is not only for dynamic prices

The rules work on the **all-in buy price of each 15-minute period**: the dynamic price when one covers that
period, and otherwise **your plan's zone rate with its charges**. So a hub on a plain time-of-use plan gets
cheap windows too — they simply follow your own zones, and time-of-use grid fees count towards the comparison
like everything else. A price pushed from Home Assistant counts as well, even with dynamic prices off.

Which means this page is worth reading whether or not you use
[dynamic prices](hub-dynamic-prices.md). What changes with a market price is how much the cheap periods
move about from day to day; the mechanism is the same.

The rules need the hub's clock to be set, and they use the hub's own time zone to decide what "a day" and
"07:00" mean — see [Time](web-time.md).

---

## Three kinds of rule

**Where:** **Set up → Tariffs & prices**, the **Dynamic prices** tab, the **Cheap windows** block between
**Where the price comes from** and **Import peaks**. The block shows with the dynamic price off too. It needs a
direct connection to the hub, and on a hub with an admin token, the token in this browser.

Up to **eight** windows: **Add a window** opens the form, and at eight it reads «Up to 8 windows». Each row
shows the window's name, a state chip, a one-line description, an on/off switch, a pencil to edit and a bin to
delete. Every change goes to the hub at once — the switch, a delete, the form's **Save** — and the page answers
"Windows saved on the hub." There is no page-level Save.

The form, «New window» or «Window «<name>»», asks for a **Name** and a **Kind**; a new window starts as
**Cheapest periods in a time span**. A name is at most **23 bytes** as the hub stores it — the app says so
plainly, and a Cyrillic letter counts as two.

| State chip | means |
|---|---|
| «on» / «on until <time>» | the window is open now |
| «next <time>» | the next opening is planned |
| «not today» | nothing more today |
| «waiting for the price» | a **Price below a level** window with no known period under its level ahead |
| «none left before <time>» | all the periods it picked are behind; the next pick waits for that day's prices |
| «off» | switched off |

**A window's number is the hub's.** A new window gets a number no window has had before, so one created after a
deletion never takes over what pointed at the deleted one — an entity in Home Assistant, an automation that
switches a load on its window. Over the API (`GET`/`POST /api/v1/rules`, kinds `threshold`, `cheapest`,
`deadline`): send a new rule without `id`; an `id` that names an existing rule edits it, and a rule sent without
`id` keeps the number of the existing rule with the same name and kind. Read the rules back after saving to see
the numbers given.

### Price below a level
The app calls it **Price below a level**. You give a price at or below which the window **opens**, and a price at or above which it **closes** — the window is a signal, and what to do with it stays with whatever reads it.

| Parameter | |
|---|---|
| **On at or below** (`on_below`) | opens when the all-in buy price is at or under this |
| **Off at or above** (`off_above`) | stays open while the price is under this, and closes at the first period at or above it; not below the «on» level (left out over the API, it equals `on_below`) |

The two levels exist so a price hovering around one number doesn't make the window flicker on and off every
period. Set them equal and you get exactly that flicker, so give yourself a gap. After a restart, or after the windows
are saved, this kind starts closed and opens again once the price is at or under the «on» level.

**Use it when** your threshold is absolute: "run while electricity is under 10 cents, whenever that happens."

### Cheapest periods in a time span
The app calls it **Cheapest periods in a time span** — «for a load that can run any time in a span, such as a water heater». You give a count of 15-minute periods and the hours to look within.

| Parameter | |
|---|---|
| **From**, **To** (`from_h`, `to_h`) | the daily window, local hours; **To** earlier than **From** crosses midnight, and the same hour means the whole 24 hours |
| **Periods of 15 min** (`periods`) | 1 to 96; the form shows the run time in hours |
| **In one block** (`consecutive`) | when on, the cheapest run of periods in a row — for a load that shouldn't stop and start |

**Use it when** the amount of running time is what you know: "the four cheapest 15-minute periods between
22:00 and 06:00." With **In one block** on you get one unbroken hour instead of four scattered quarter-hours —
which is what you want for anything that dislikes being interrupted.

### Cheapest periods before a time
The app calls it **Cheapest periods before a time** — «for a load that must be done by a time, such as an EV by 07:00». Same idea as above, anchored to the hour it must be finished by.

| Parameter | |
|---|---|
| **Done by** (`deadline_h`) | the local hour it must be done by |
| **Periods of 15 min** (`periods`) | 1 to 96 |
| **In one block** (`consecutive`) | as above |

The hub looks at the 24 hours ending at that hour each day (07:00 the day before to 07:00) and picks the
cheapest periods in them. On a plain night tariff the picks land in the night on their own.

**Both cheapest kinds plan ahead, before tomorrow's prices exist.** A period without a known price is ranked at
your plan's zone rate, the price the hub would book for it. So a window is drawn at once, and it can move when
tomorrow's prices arrive, usually after 13:00 CET. The picks cover the whole window, the periods already behind
included: a window doesn't re-plan the rest of the night, so if its cheapest periods were before you made the
rule, nothing more opens in that window.

**Use it when** the deadline is the real constraint: "give it two hours of running before 07:00, and pick the
cheapest two hours in the night to do it."

A rule is refused rather than quietly trimmed if it cannot be satisfied. The form catches the usual cases
first, under the field, with **Save** greyed: «Give the window a name.», «The name is too long for the hub…»,
«Set both levels.», «The «off» level can't be below the «on» level.», «From 1 to 96 periods (24 h).»
Anything the hub refuses after that comes back as «The hub didn't save the windows: …», naming the field. That is deliberate: a window silently shortened to fit
would be a different rule from the one you wrote.

---

## Two flags, for when you don't need a window

Alongside the windows, two simple levels, in the **Notification flags** part of the block:

| Switch | Flag true while |
|---|---|
| **«Cheap now» below** | the buy price now is at or under the level you set |
| **«Low export price» below** | the sell price now is at or under the level you set — export is worth little, or nothing |

Turning a switch on shows a **Below** field; off leaves the level unset, and its flag stays false. The flags have
their own **Save** ("Flags saved on the hub."). On **Price now** the live chips read «Cheap now» and «Low export
price». These are not windows: there is no hysteresis and no planning
ahead, just a statement about the price right now. The sell flag is the one to watch on a site with
generation: it is the cheap signal for using your own energy instead of exporting it.

---

## What gets published

One message, about a kilobyte, on **`rbgrid/<mac>/price`** — **retained**, so anything that connects later
still gets the current state at once. Also at `GET /api/v1/signal`, and in the ESPHome build through
`rbgrid_cmd`.

| Field | What it tells you |
|---|---|
| `period_from`, `period_until` | the 15-minute period this is about |
| `buy`, `sell`, `currency` | the price now |
| `price_state`, `provenance` | the dynamic-price state, and where this price came from: your source, the backup, a push from Home Assistant, the hour's mean, or your plan |
| `rank_buy`, `rank_sell` | where this period ranks in its local day, 1 being the cheapest; it changes only if today's prices change |
| `periods_today` | how many periods today has — 96, or 92 / 100 on a clock-change day |
| `windows[]` | one entry per enabled rule: `rule_id` (the hub's number), its name, whether it is active, until when, and when it next starts. Match automations on `rule_id`: a rename keeps it |
| `buy_cheap`, `sell_low` | the two flags |
| `ts`, `v` | when the message was built, and its schema version |

### It is a state, not an event

The notification is republished at **every 15-minute boundary**, when a window opens or closes, and when prices
change (a fetch stored, a push from Home Assistant, dynamic-price settings saved). An edited window or flag level
shows at the next boundary, or within seconds if the edit opens or closes a window. The hub checks about every
30 seconds, so an opening shows up to half a minute after its period starts.

**Build your automation on the current value, not on the arrival of a message.** A consumer that treats each
publication as an event will fire repeatedly through a long window and will miss a transition that happened
while it was offline. A consumer that reads `windows[].active` and acts on what it says is right at every
moment, including the moment it reconnects — which is what `retained` is for.

Openings and closings are also written to the hub's own log, where you can read them afterwards in
[Events](web-events.md):

```
price: window 'Water heater' on until 1765488600
price: window 'Water heater' off, next 1765510200
```

The times are Unix seconds (UTC).

---

## The example, drawn honestly

A water heater that runs on the cheapest two hours of the night:

1. On the hub: a window named `Water heater`, kind **Cheapest periods in a time span**, **From** 22:00, **To** 06:00,
   **Periods of 15 min** 8, **In one block** on.
2. In Home Assistant: an automation triggered by the MQTT topic `rbgrid/<mac>/price` (or, in the ESPHome
   build, by the hub's own entity). On the MQTT route the hub publishes no ready-made entity for windows: the
   retained topic is what you read.
3. Its condition reads `Water heater`'s entry in `windows[]` (by its `rule_id`). Active — Home Assistant turns the water heater
   switch on. Not active — it turns it off.

Every decision in that list after step 1 is Home Assistant's. The hub contributed one sentence: *this period
is in the window you described.* A diverter or a charger that subscribes to the topic itself works the same
way, and the division is the same: the hub states a fact about price, the other device decides what to do
about it.

Which also means the hub cannot be the reason something failed to run. If the automation didn't fire, the
notification is the thing to read first — it says what the hub believed, and that is checkable.

---

## What it does not do

- **No switching of any kind by the hub.** This is the whole design, not a gap waiting to be filled.
- **Eight windows.** The app offers no ninth, and the hub refuses one sent over the API.
- **No windows on the sell side.** Windows use the all-in buy price; for export use the **«Low export price»** flag.
- **Nothing happens without a set clock.** Rules describe hours and days, and a hub that hasn't synchronised
  its clock cannot place them.

---

## When it doesn't do what you expected: what to check

**A window never opens.**
Read the notification itself — `windows[]` carries `next_start` for every enabled rule. A time there means the
rule is working and you are early. `0` means nothing is planned yet: the periods it picked for this window are
behind, and the next pick waits for that day's prices (on a hub without dynamic prices, until the window rolls
over). If the rule is missing from the list, it is switched off.

**A window opens at a different time every day, and I expected a fixed one.**
That is a cheapest-periods rule doing its job: the cheap periods move when prices move, and a window planned on
your plan's rates can move again when tomorrow's prices arrive. If you want the same
hours daily, you want a zone in your [plan](web-tariffs.md), not a window.

**The window flickers on and off.**
A below-a-price rule with its two levels too close together, and a price sitting between them. Widen the gap
between switch-on and switch-off. A restart in the middle of a run between the two levels also closes the
window, until the price comes back under the «on» level.

**My rule was refused when I saved it.**
The form names the field before sending: a missing name or level, an «off» level below the «on» level, or a
period count outside 1 to 96. What the hub refuses after that comes back naming the field.

**Windows ignore the dynamic price and follow my plan instead.**
They follow the all-in buy price of each period, which falls back to the plan whenever no dynamic price covers
that period. Check the `provenance` field in the notification: `plan` there means no market price was in force
for that period — see [Where your price comes from](hub-dynamic-prices.md).

**My automation fires over and over through one window.**
It is triggering on the message rather than reading the state. The notification republishes every 15 minutes
by design; condition the automation on `windows[].active` instead.

**My automation missed a window that the log says opened.**
The consumer was offline at the transition and is waiting for an event that already happened. Read the
retained message on connect — that is what it is retained for.

**The hours are wrong by a fixed offset.**
The rules use the hub's own time zone, not your phone's or Home Assistant's. Check
[Time](web-time.md).

**I want the window to account for my demand charge too.**
It doesn't — windows are about price per kilowatt-hour. The highest import of a billing cycle is measured
separately and is not priced into anything: see [Import peaks](hub-peaks.md).

> ⚠️ For any work inside an electrical panel, call a qualified electrician.
