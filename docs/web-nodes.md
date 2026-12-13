# Remote nodes (ESP-NOW)

## Overview

A **remote node** is a small ESP32-S3 board with its own rbAmp modules. It measures where a module cable from the hub can't reach: a garage, a pool pump, a water heater in the basement, a sub-panel in an outbuilding. It sends its readings to the hub by radio, over **ESP-NOW**. The node is not on your Wi-Fi network and has no address of its own: it talks to its hub only. Its inputs become ordinary **points** on the hub, with live values, history and cost like any other point.

This page describes **Node 2**, node firmware 2.0 on an ESP32-S3, which needs hub firmware **1.3.1 or later** (the standalone hub or the ESPHome build). The node on an original ESP32, firmware 1.5, is still supported; what differs for it is in [Older nodes on an original ESP32](#older-nodes-on-an-original-esp32).

A node is a sender. It has no display, no web page and no history you can read. It keeps finished 15-minute periods in its own flash until the hub has them — a queue, not a record you can open. The hub does the rest.

**You flash a Node 2 once; the hub carries every update after that.** The first install is from your computer over USB (or, with no tools, by turning a spare hub board into a node). Later updates go from the app, over the radio: see [Updating a node](#updating-a-node-from-the-app).

> For any work inside an electrical panel, call a qualified electrician.

## What you need

| | Requirement |
|---|---|
| **Node board** | An **ESP32-S3** with **16 MB flash and PSRAM** (N16R8): a DevKitC-1 class board, or an RBgrid hub board. |
| **rbAmp modules on the node** | Up to **eight** modules on the node's bus, **SDA 8 / SCL 9**, at addresses **0x50–0x57**; up to **16** inputs in all. Basic modules (UI1, UI3, UI7) and the STD-U3I3, which the node reads phase by phase, each input with its own phase voltage. |
| **A voltage measurement on the node** | A node records energy only from inputs that have a voltage measurement on the node. An input without one gives live values, but no 15-minute periods, so no history and no cost. |
| **The hub** | Firmware 1.3.1 or later, connected to your Wi-Fi. The hub's radio for nodes runs on the same channel as your router; a hub with no Wi-Fi can't run nodes. One hub takes up to **six** nodes. |
| **History slots** | Node points share the hub's history slots with the hub's own points; they don't add to them. The Nodes section shows "History: *used* of *n* points in use" before you pair. |
| **A computer with USB** | For the first install only (or a spare hub board, see [Flash the node firmware](#flash-the-node-firmware)). |
| **Current clamps** | As for a module on the hub; the clamp model is set per input from the hub (see [Node settings](#node-settings)). |
| **Power** | 5 V for the board and its modules, from a USB port of its own or a 5 V supply. A shared USB hub can brown an S3 board out when its radio starts. |

## Wiring the node

A node is wired like a small hub: its rbAmp modules sit on the node's bus, and the current clamps go on the modules.

- **Bus:** four wires between the board and the modules: SDA to GPIO 8, SCL to GPIO 9, GND, and 5 V to the modules' VIN (the modules run on 5 V; the bus itself works at 3.3 V). The node takes the modules it finds at 0x50–0x57 when it starts and keeps them by their serial number. A module plugged in later is picked up by itself: the node restarts, and the module's points reach the hub within about a minute, with no new pairing. Cable length and pull-ups are as in the rbAmp wiring guide, the same as for modules on the hub.
- **Addresses:** every new rbAmp module arrives at 0x50. Connect them one at a time, and give each a free address from the app (**Modules**, on the node's card) before you plug in the next.
- **Voltage:** wire a voltage measurement on the node to the mains it meters (an STD measures each phase's voltage itself; a Basic module takes its voltage lead). On an STD the voltage also gives each current its direction, import or export.
- **Clamps:** one per input, on the conductor you want to meter, **along its arrow**. If a point behind a node shows export where you expect consumption, or reads near zero with a load on, turn the clamp round. The clamp model is set per input from the hub (see [Node settings](#node-settings)); a wrong model scales the readings wrongly.
- **Power:** see *What you need*. The node has no battery and no hold-up: a power cut stops it, and the energy of the period that was open is lost. The periods it already holds survive.
- **Place:** where it will live. A node does not have to be near the hub to pair; the link is checked where it stands (see [Checking the link](#checking-the-link)). Avoid metal enclosures between the node and the hub where you can.

> For any work inside an electrical panel, call a qualified electrician.

## Flash the node firmware

The node firmware is published with every hub release on the RBgrid Releases page on GitHub: `rbgrid-node2-esp32s3_v2.0_full.zip` for the first install over USB, and `rbgrid-node2-esp32s3_v2.0.bin` for an update from the hub. There is no browser installer for a node; you install it one of two ways.

**Over USB, with esptool.** With the board in download mode and esptool installed (`pip install esptool`), unpack the zip and write the full set as its `FLASH.txt` gives it:

```
python -m esptool --chip esp32s3 -b 921600 write_flash 0x0 bootloader.bin 0x20000 rbgrid_node.bin 0x10000 partition-table.bin 0x17000 ota_data_initial.bin
```

**From a hub board, with no tools.** On an ESP32-S3 board running the standalone hub image, open **Hub firmware** and choose **Turn this hub into a node** with the node file. The board restarts as a node and has two minutes to be paired; if it isn't, it goes back to being a hub by itself. So open a pairing window on the parent hub first.

The node needs no key file and no channel setting. It gets its key from the hub when you pair it, and it finds the hub's channel by itself.

### Building the node firmware yourself

The source is the `node2/` folder of the RBgrid repository, under the same license as the hub firmware, with its build notes in that folder's README. It builds with ESP-IDF for the `esp32s3` target. No key file is needed.

## Pair a node

▶ Watch it done: [RBgrid setup, step 6: measure the garage with a remote node](https://www.youtube.com/watch?v=J1FQZVVJ5wg) — about a minute and a half.

Nodes are managed on **Set up → Points**, on the **Hardware** tab, in the **Remote nodes (ESP-NOW)** section. The header shows "*n* of 6 nodes" and the state of the radio for nodes, "radio on" or "radio off". On a hub that can run nodes the section sits at the top of the page, above **rbAmp modules**, and the setup wizard gets an optional **ESP-NOW nodes** step ("Step 5 of 8", after Sensors and before Tariff) with the same section in it.

Before pairing, the section says: "Press «Pair a node», then power the node up. Each node brings up to 16 points."

1. Place the node where it will live, with its modules and clamps fitted, but leave it unpowered.
2. In the app, choose the **Pairing time** (1, 2, 5 or 10 minutes) and press **Pair a node**. The section says: "Power the node up now. It shows up below in a few seconds." and counts down: "Waiting for a node… *time* left". **Stop pairing** closes the window early. The radio for nodes starts by itself at the first pairing.
3. Power the node up (or reset it). It scans the Wi-Fi channels for the hub, exchanges keys with it and appears in the list, marked **new**. Its points are added at once: "Paired in this window: *n*. Their points are already added; no restart needed."

![The Remote nodes section with a pairing window open: «Waiting for a node… 1:56 left» and «Stop pairing», above the two node cards](https://www.rbgrid.io/assets/img/webapp-docs/wa-nodes-pairing-window.webp)

> ⚠️ **While the pairing window is open, any RBgrid node in range that asks is paired.** There is no PIN. That includes a node someone else owns whose own hub has gone quiet: a paired node that gets no answer for about 150 seconds starts asking to pair by itself. Open the window only when you are about to power a node up, keep it short, and close it with **Stop pairing** once your node is in the list; then check that the list holds only the nodes you expect.

The keys are kept on the node and on the hub. After a restart, or after the radio was off, the node reconnects by itself; you pair it once. A node that asked to pair again while its hub still holds it simply resumes, with no pairing.

Before you pair, check the two capacity lines in the section: "*n* of 6 nodes" (when the hub is full the button is replaced by "The hub takes up to 6 nodes. Remove one to pair another.") and "History: *used* of *n* points in use. Points beyond *n* show live values only." (or "History: all *n* points are in use. A new node's points will show live values only."). If the radio is off, the section says "Turn the radio for nodes on to pair one."

A node brings up to 16 points, one for each input on its modules. They are named after the node and its inputs; rename them and give them roles on their own pages, like any other point (see [Points](web-points.md)). Node points can't be bound or unbound by hand: an input turned off in the node's settings stops measuring, and removing the node removes its points.

## The node card

![The Remote nodes section: the radio on channel 6, the pairing control, and two node cards — one online with its signal, clock sync and two receiving channels, one offline for 90 minutes](https://www.rbgrid.io/assets/img/webapp-docs/wa-nodes-list.webp)

Each paired node has a card in the section.

| On the card | What it means |
|---|---|
| **online** / **offline** | The hub has heard the node within the last 15 seconds, or not. A node that is off (see below) shows **off**. |
| **new** | Paired in the current pairing window. |
| **update *version*** | A newer node firmware is on the release page (see [Updating a node](#updating-a-node-from-the-app)). |
| **Last heard** | "now", "*n* s ago", "*n* min ago", "*n* h ago", or "not heard since the hub started". |
| **Signal** | The strength of the node's last frame, in dBm, as the hub's radio saw it. |
| **Lost packets, last minute** | The share of the hub's time beacons the node missed over the last minute, in percent. It reads "measuring (1 min)" until a full minute has passed. |
| **Clock sync** | How closely the node's clock follows the hub's: "±*n* µs · *n* ppm". |
| **Firmware** | "*version* · *chip*", once the node has reported it. |
| **Period** | "15 min". The period is fixed; the Settings dialog says so: "Energy records: every 15 min, fixed." |
| **Channel *n*** | Each input of the node: the point it feeds (its name, a link to the point's page; "Point *key*" until the point has a name) and its state, "receiving", "no data" or "off (Settings)". |
| settings not applied yet / settings not applied | Settings were sent to the node and it has not confirmed them yet, or it refused them. |
| Signal, lost packets and clock sync missing | A node not heard since the hub started has none of them: the card leaves the three rows out and **Last heard** reads "not heard since the hub started". They appear with the node's first frame. |

The buttons: **Modules** · **Update firmware** · **Settings** · **Turn off** / **Turn on** · **Delete**. **Modules** and **Update firmware** show for a node that reports its firmware version (a Node 2); **Settings** shows once the node has reported its period or settings.

![One node's card in full: the MAC and its online badge, Last heard, Lost packets in the last minute, Clock sync, Signal, Firmware 1.5 and the 15-minute period, with the node's two channels bound to named points](https://www.rbgrid.io/assets/img/webapp-docs/wa-nodes-card-detail.webp)

### Modules on the node

**Modules** opens "Node *mac*: modules". **Scan the bus** lists what answers: "BASIC module", "STD module" or "other device", with "inputs: *n*". To move a module, **Change address** → **New address** → **Change**: "The module is now at *address*. Its points and history stay with it." Then "The node restarts to take its modules: offline for a few seconds."

"The node takes its modules at 0x50–0x57 when it starts. A module added to the node gets its points by itself within about a minute; no pairing again."

## Updating a node from the app

When you open the Nodes section, the hub checks the release page for newer node firmware and shows an **update *version*** chip on the card. It installs only when you ask.

**Update firmware** opens "Node *mac*: firmware": "Now: *version* · *chip*" and "Latest release: *version*" with **Update to *version*** (or "This node runs the latest release."). Two other ways in the same dialog:

- **From a link**: paste the link to the node `.bin` from the release page ("The hub downloads it itself; this computer doesn't need to."), optionally its **SHA-256**, and press **Update from the link**.
- **From a file**: **Choose a file (.bin)**, then **Upload and update**.

The progress goes "The hub is downloading the file" → "Offering it to the node" → "Sending to the node" → "The node is checking the image" → "The node is restarting" → "Done", and ends "Updated: the node runs *version*." or "Not updated: *message*".

"It takes about a minute. The node keeps measuring on its old firmware until it restarts. Don't update the hub meanwhile: that stops the transfer (the node keeps its firmware; start again). If the new firmware doesn't start, the node goes back to the old one by itself."

In the ESPHome build, Home Assistant also offers a node's update as an entity of its own.

**Make it a hub again…** (in the same dialog) turns the node board back into a hub with the S3 hub `.bin` from the release page: "The board restarts as a hub and leaves this list. Open it on its own address once it is back on Wi-Fi."

## Node settings

**Settings** opens "Node *mac*: settings". For every input it shows **Channel *n* measures** (on or off) and **Current clamp**, the clamp model fitted to that input. "Pick the clamp actually fitted to each channel: a wrong one scales its readings wrongly. A channel turned off stops measuring." At least one input has to stay on.

**Send to the node** sends the settings through the hub: "Sent. The node applies the settings on its next contact; the card shows «settings not applied yet» until it confirms." If the node is offline, the hub keeps the settings and hands them over when the node is back ("The node is offline. It takes the settings when it's back.").

The energy period of a node is fixed at 15 minutes ("Energy records: every 15 min, fixed."); it can't be changed.

## Turning a node off and on

**Turn off** keeps the node paired but makes the hub discard its data. The app asks first: "The hub discards the node's data while it's off: that energy won't be in History or the totals, and turning it back on doesn't bring it back. To pause a node and keep its energy, leave it on." While off, the card shows **off** and, under its header, "The hub discards this node's data until you turn it back on. Energy for that time isn't kept." Its points show no live values. **Turn on** resumes.

Use it when a node measures something you don't want counted for a while. To stop a node for good, remove it.

## The radio for nodes

The **Radio for nodes** line in the section header shows one of three states:

- "On, channel *n*: the same as your Wi-Fi router's." The hub's radio for nodes is up. It runs on the hub's Wi-Fi channel, which your router chooses; if the router moves to another channel, the hub and its nodes follow.
- "Starts by itself when a node is paired (factory setting)." Nothing is running yet; the radio starts with the first pairing or when a node is already paired.
- "Off. Nodes can't send data." You switched it off.

Switching it off asks first: "The nodes stop sending live values. They keep their 15-minute energy records and send them when the radio is on again (up to 2 hours on node firmware 1.4, about 5 days on 1.5). The hub remembers this after a restart." A Node 2 holds about three weeks (see [How a node keeps time and energy](#how-a-node-keeps-time-and-energy)). Every node goes offline at once. The live values of that time are not kept; the records are, for as long as the node can hold them.

## Removing a node

**Delete** asks "Remove node *mac*?": "The node and its points (channels: *n*) are removed, with their stored history, for good. Download the history first in History (CSV) if you need it. To use the node again, pair it again."

> ⚠️ **Removing a node deletes its points and all their stored history.** If you may need the records, download them first in [History](web-history.md#downloads).

The hub stops accepting the node's data at once and confirms: "Node removed, with its points: *n*." To use the node again, pair it again: open a pairing window and reset the node (or wait about 2½ minutes: a node that gets no answer from its hub for 150 seconds starts asking to pair by itself).

## Moving a node to another hub

A paired node keeps asking its hub; once it has had no answer for 150 seconds it marks itself unpaired and asks to pair again, and after a reset it asks at once. So moving a node to another hub, or putting a second-hand node into service, is a pairing:

1. **Delete** it on the old hub (if you have it).
2. Open a pairing window on the new hub and reset the node (or wait about 2½ minutes). The node takes the new hub's key.

Erasing the node's flash first (`python -m esptool --chip esp32s3 erase_flash`, then [flash the firmware again](#flash-the-node-firmware)) is optional: a clean start, not a requirement.

## How a node keeps time and energy

- **Clock.** The hub is the clock. The node asks for the time every 5 seconds until it has it, then every minute, and keeps its own timer in between. The card's **Clock sync** shows how closely it follows.
- **Live values** are sent about once a second and shown on the node's points. They are not stored.
- **Energy** is recorded in **15-minute periods**, which the node closes by its own clock on the hub's 15-minute boundaries. When your tariff zone changes, the hub asks every node to close its period at that moment too, so cost per zone is exact.
- **A period reaches the hub, or it is kept.** The node sends a finished period until the hub confirms it has recorded it, so records survive a weak link better than the live view does. The hub recognises a period it already has and never counts it twice.
- **Out of reach.** The node keeps closing periods on time and holds the finished ones until the hub confirms them. When the link is back they arrive together and are filed and priced by the time they were measured, not by the time they arrived. A Node 2 writes them to its own flash, up to 1 MB, and they survive a power cut on the node: **about 21 days** with up to 6 inputs, about 10 days with 7–12, about 7 days with 13–16 (tariff-zone changes use a little more). Once the hold is full the oldest period goes, and the node says so in its log.
- **A node that boots without its hub** closes no periods until it has heard the hub once. The energy is not lost: the first record after a start covers everything from the node's boot to the end of its first full 15-minute period, so that period can read higher than the load really was.

## Checking the link

There is no pass mark for signal or lost packets in the firmware, and this page gives none; the node is either reliable where it stands or it isn't. The honest test is behavioural:

1. Pair the node where it will live, with its load actually running.
2. Watch the card for about ten minutes: the node should stay **online**, **Lost packets, last minute** should stay at 0 and **Last heard** should stay at "now" or a few seconds.
3. If lost packets climb above zero, or the node flips between online and offline, the link is marginal. Move the node, or the hub, a little, and watch again.

Two thresholds exist in the firmware, and they are all that exists: a node is **offline** after 15 seconds without a frame (the hub publishes `node_offline` and `node_online` on MQTT), and a node that hears no beacon for 8 seconds starts scanning for the hub's channel again (this is how it follows a router that changes channel; no restart is needed).

A weak link shows up as lost packets above 0 and gaps in the live values while the records keep arriving; a worse one makes the node flap. **A node out of range and a node without power look the same** to the app and the API. Only the card's history before the drop tells them apart: a weak link drifts first (rising losses, falling signal, flapping), a power cut is clean.

### Knowing later that a node has gone quiet

The node's hold only helps if you notice in time.

**The hub writes it down.** A node falling silent and coming back are lines in the Hub log — `espnow: node <MAC> offline` and `… online` — so a node that went quiet while you were away leaves a trace you can find afterwards, with its time. → [Events](web-events.md)

The app raises no alarm: the log is a record to look at, not a notification that reaches you. For that, use Home Assistant.

**With Home Assistant, you have a proper alarm and it costs one automation.** The hub publishes a per-node **Online** connectivity entity by MQTT discovery, as a sub-device of the hub, and it follows the node's retained status. Automate on that entity turning off and you will be told within the minute. The same transition is published as a `node_offline` event on the hub's event topic, if you prefer to watch events.

**Without MQTT, the card and the log are what there is.** Open the Nodes section now and then — or give the node's points a glance in History, where a silent node leaves a growing gap.

What the transition actually is, so you can set the automation's patience:

- the edge fires after **15 seconds without a live frame** — the same threshold the card uses, and a node sends about one frame a second;
- there is **no debounce**: every gap longer than 15 s produces one offline/online pair, and gaps shorter than that produce nothing. A marginal link gives you a handful of pairs, not hundreds;
- the status topic is refreshed **once a minute** with signal and loss, as a state rather than an event — so a dashboard reading it is never more than a minute stale.

## Totals and the "unmetered" remainder

The house total can't be double-counted: the system totals are taken at the grid boundary, from the input point only. Load points, on the hub or on a node, never add into them.

The **unmetered** remainder on the Overview can. It is the input minus the sum of all line points, and node points are line points. If you meter a sub-panel on a node *and* a load inside that sub-panel on another input, that load is subtracted twice, and the remainder can go negative.

**Tell the hub about it:** mark the inner point as measured **inside** the outer one, and it stops being subtracted a second time. That is the right answer for a workshop or garage sub-feed metered on a node with its loads metered behind it — you keep both figures and the remainder still means something. It changes nothing in the measurement and nothing in the house total.

The setting is **Set up → Points** → the point → **Point setup** → **Point settings** → **Measured inside**, where **None: a line of its own** is the default. The list leaves out the input, the voltage bus, the point itself and anything already inside it; a choice the hub refuses reads *"The hub refused that choice: the point is gone, is an input, or is already inside this one. Pick another."* → [Points](web-points.md)

> ⚠️ **It holds for one level.** B inside A is counted once. Where a chain goes deeper — C inside B inside A — and the middle point is not shown, some views can still count the innermost point twice.

## Where nodes appear elsewhere

- **Points:** a node's inputs are points like any other, with their own pages, roles and names (see [Points](web-points.md)).
- **History and Economics:** by point, as for any point; node points share the hub's history slots (see [History](web-history.md)).
- **Events:** the Hub log records a node's pairing, going offline and coming back (`espnow: node <MAC> online` / `offline`), the settings it confirms, and `FAIL` lines for frames or records the hub could not count (see [Events](web-events.md)).
- **MQTT:** the hub publishes a retained status per node on `rbgrid/<mac>/node/<NODEMAC>/status` (`online`, signal, lost packets, last heard), refreshed every minute, and node events on `rbgrid/<mac>/event`; the same node actions are available over the command channel (see [MQTT broker](hub-mqtt.md)).
- **Home Assistant:** one device per node, with an **Online** sensor and a **Signal** sensor, by discovery. The node's points appear like local ones. In the ESPHome build there is also a node update entity.
- **The hub's API:** `GET /api/v1/espnow` lists the radio state and every node with its health; `POST /api/v1/espnow` runs the same actions as the app (see below).

## The hub's API

Everything the app does with nodes goes through one endpoint of the hub, which you can use yourself.

**`GET /api/v1/espnow`** (the read token, as for other reads) returns the radio and the registry:

| Field | Meaning |
|---|---|
| `running`, `enabled` | the radio is up; `enabled` is `auto` (starts by itself when a node is paired), `on` or `off` |
| `keys`, `key_source` | whether this hub image can run nodes, and where the hub's key came from: `generated`, `stored`, `dev` or `none` |
| `max_nodes`, `max_channels_per_node` | 6 and 16 |
| `channel` | the radio channel, the Wi-Fi router's |
| `pairing_open`, `pairing_left_s`, `paired_count` | the pairing window, the seconds left in it, the nodes paired in this window |
| `nodes_total`, `nodes_online` | all paired nodes, and those online now |
| `inject_age_ms` | how long ago the hub's node-data task last ran; `-1` means it isn't running |
| `beacons_sent`, `rt_recv`, `stats_recv`, `periods_recv`, `periods_injected`, `periods_dropped`, `periods_dup`, `periods_curonly_skipped` | counters since the hub started: time beacons sent, live frames and period frames received, periods recorded, dropped, recognised as repeats, and skipped for inputs without a voltage measurement |
| `node_ota`, `node_module`, `node_latest` | the state of a node update in progress, of a module action, and the latest node release the hub knows |
| `nodes[]` | per node: `mac`, `online`, `disabled`, `last_seen_s` (`-1` = not heard since the hub started), `rssi_dbm`, `sync{ resid_sd_us, skew_ppm, fits, loss_pct }`, `channels[{ ch, ct_code, unit_id, present }]`, `config_state` (`none`, `pending`, `applied`, `failed`), `config[]`, `period_s`, `fw`, `version`, `chip` |

**`POST /api/v1/espnow`** (the admin token) with `{ "action": … }`:

| `action` | Fields | What it does |
|---|---|---|
| `hub_on` / `hub_off` | — | switch the radio for nodes on or off (kept across restarts); off marks every node offline at once |
| `pair` | `seconds` 10–600 | open the pairing window; `409 ESPNOW_DISABLED` while the radio is off |
| `pair_cancel` | — | close it early |
| `configure` | `mac`, `config: { channels: [ { ch, enabled, ct_code } ] }` | node settings; the hub resends until the node confirms. `400 PERIOD_UNSUPPORTED` for any `period_s` other than 900; `400 BAD_REQUEST` for an unknown channel, a `ct_code` outside 1–7 or every channel off |
| `disable` / `enable` | `mac` | turn a node off or on |
| `remove` | `mac` | remove the node and its points, with their history |
| `latch` | — | ask every node to close its current period now |
| `add` | `mac`, `channels: [ { ch, ct_code } ]` | register a node by hand, without pairing |
| `ota` | `mac`, `url` + optional `sha256`, or `latest` | update a node's firmware; with `role: "hub"`, make the node a hub again |
| `ota_check` | optional `manifest_url` | read the latest node release |
| `module` | `mac`, … | scan a node's bus or change a module's address |

An image file goes to `POST /api/v1/espnow/ota?mac=<MAC>`.

Errors come back as `{ "ok": false, "error": "BAD_REQUEST" | "NOT_FOUND" | "BUSY" | "ESPNOW_DISABLED" | "ESPNOW_OFF" | "ESPNOW_START_FAILED" | "REGISTRY" | "NO_LATEST" | "NO_MEMORY" | "SEND_FAILED", "message": "…" }` (`NOT_FOUND` is a 404, `BUSY` a 409). Node points are ordinary points in every other endpoint (`src: "espnow"` in the live frame), and `GET /api/system/provisioning` reports `nodes_paired`.

**Over MQTT** the same works on the command channel: `{"cmd":"get","section":"espnow"}` returns the GET above, and `{"cmd":"set","section":"espnow","token":"<admin>","data":{"action":"pair","seconds":60}}` runs an action and answers with the hub's reply. The hub publishes a retained status per node on `rbgrid/<mac>/node/<NODEMAC>/status` (`{ "online", "rssi_dbm", "loss_pct", "last_seen_s" }`, refreshed every minute) and node events on `rbgrid/<mac>/event` (`paired`, `removed`, `node_online`, `node_offline`). In Home Assistant each node is a device with an **Online** and a **Signal** (dBm) sensor; a node not heard since the hub started reads "no data".

## Messages

| Message | What it means |
|---|---|
| Remote nodes are not available in this hub firmware. | This hub's firmware image can't run nodes. |
| Turn the radio for nodes on to pair one. | The radio is switched off; turn it on first. |
| The hub takes up to 6 nodes. Remove one to pair another. | All six node slots are used. |
| Added. Restart the hub to register the node's points. | The hub took the node; its points register after a restart. |
| The radio for nodes is off. Turn it on first. | An action needs the radio and it is off. |
| The hub couldn't start the radio for nodes. Try again; if it keeps failing, restart the hub. | The radio failed to start. |
| The hub couldn't change its node list (full, or the node isn't known). | The node registry refused the change. |
| Busy: another update is running, or the hub has just restarted and is still confirming its own firmware (about a minute). Try again shortly. | Wait a minute and try again. |
| The hub didn't accept the request. | The hub answered that the request was malformed. Reload the page and try again. |
| The hub refused: *message* | The hub's own reason. |
| The hub didn't answer. Check the connection and try again. | No reply from the hub. |
| The hub doesn't know this node any more. Reload the page. | The node was removed, perhaps from another browser. |
| The hub takes only the 15-minute period. | Only the 15-minute period is accepted for a node. |
| No release information yet: the latest release doesn't list node firmware. You can update from a link or a file. | Use **From a link** or **From a file**. |
| Couldn't read the latest release: *message*. You can update from a link or a file. | The hub couldn't reach the release page. |
| The latest release has no firmware for this node's chip (*chip*). | Use a link or a file for that chip. |
| Not updated: *message* | The update failed; the node keeps its firmware. Try again. |
| The node is offline. | **Modules** needs the node online. |
| The node didn't answer within 15 s. Check that it's online and try again. | — |
| No modules answered on the node's bus. | Check the modules' wiring and power. |
| All addresses 0x50–0x57 are taken. | The node has its eight modules. |

## Troubleshooting

**I pressed Pair a node, but nothing appears**
- Power the node up, or reset it, *while* the window is open.
- Check the radio for nodes is not off, and that the hub is connected to your Wi-Fi.
- A node that was paired with another hub asks again once that hub has not answered it for 150 seconds, or at once after a reset (see [Moving a node to another hub](#moving-a-node-to-another-hub)).
- Check the node's power (its own USB port or a 5 V supply), and that its flash finished without errors.

**The node is offline, or keeps going online and offline**
- Nothing has been heard from it for 15 seconds. Check its power first; then its place. See [Checking the link](#checking-the-link).
- The hub's radio for nodes may be off: every node is offline then.

**Signal, lost packets and clock sync are missing from the card**
- The node has not been heard since the hub started ("Last heard: not heard since the hub started"). The rows appear with its first frame.

**A point behind a node shows export, or near zero, with a load on**
- The clamp is the wrong way round. Turn it so its arrow points towards the load; the reading follows at once.

**The node's points show live values but no history**
- The hub's history slots were already in use when the node was paired: "Points beyond *n* show live values only." Remove a point you don't need, then re-pair the node, or accept live-only points.
- The input has no voltage measurement on the node: it gives live values **and an estimated live power** (your nominal voltage × current, 230 V if none is set), but the hub books no energy for it, so no periods, no history and no cost.

**Every node reads offline although they are powered and paired**
- The Remote nodes section shows: "The hub isn't taking in the nodes' data: its node-data task isn't running, so their readings and records don't reach the hub. Restart the hub. If this comes back, tell RBgrid support." with **Restart now**. (In the API, `inject_age_ms` reads `-1`.)

  ![The Remote nodes section with a warning that the hub is not booking node data, and a «Restart now» button](https://www.rbgrid.io/assets/img/webapp-docs/wa-nodes-inject-stopped.webp)

**Energy is missing for a while**
- The node was out of reach for longer than it can hold periods (about three weeks on a Node 2 with up to 6 inputs), or lost power while a period was open.
- The node was **off** (Turn off) for that time: the hub discards a node's data while it is off.
- The node booted while the hub was unreachable: the energy from its boot lands in its first full 15-minute period, so an earlier period looks empty and that one looks high. Nothing is lost.

**My router changed its Wi-Fi channel**
- Nothing to do. The hub's radio for nodes follows the router, and a node that hears nothing for 8 seconds scans for the hub again.

## Older nodes on an original ESP32

Node firmware **1.5** on an original **ESP32** (4 MB flash, no PSRAM needed) is still supported. Where it differs from Node 2:

- **Modules:** up to **three**, at 0x50, 0x51 and 0x52 (set on the modules), on **SDA 25 / SCL 26**; the hub uses up to **four** inputs per node. Single-phase points only.
- **Firmware:** `rbgrid-node_v1.2.1.bin` and `rbgrid-node_v1.2.1_full.zip` on the release page (the number in the name is neither the hub's version nor the node's). It has no receiver for a radio update: you flash it from your computer every time, writing all three files:

  ```
  python -m esptool --chip esp32 -p <PORT> -b 460800 write_flash 0x1000 bootloader.bin 0x8000 partition-table.bin 0x10000 rbgrid-node_v1.2.1.bin
  ```

  1.5 adds the flash partition the kept periods live in; a node given only the application falls back to eight periods in memory, and the card does not say so. Building it yourself: the `node/` folder of the repository, target `esp32`.
- **Hold:** about **five days** of periods in its flash on 1.5; eight periods (about two hours) in RAM on 1.4, lost in a power cut.
- **Clock sync keeps getting lost on a 1.4 node:** another RBgrid hub is on the same Wi-Fi channel and the node accepted both hubs' time beacons. Update it to 1.5: it then follows only the hub it is paired to, and needs no re-pairing.
- **Card:** no **Modules** and no **Update firmware** buttons.
