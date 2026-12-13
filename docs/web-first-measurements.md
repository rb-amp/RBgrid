# First Measurements

This page takes you from a running hub to a reading you can trust: see the first number move, check that each clamp faces the right way, and fix the usual first-time problems. Everything here is done in the web app — no code. It follows the [Quick start](web-quick-start.md): the hub is on your Wi-Fi, the wizard is done, and your first module is in.

▶ Which way a clamp faces, and how to prove the reading: [CT clamp installation — which way round](https://www.youtube.com/watch?v=5gK0IOQk-uE&t=56s) and [prove the reading is true](https://www.youtube.com/watch?v=5gK0IOQk-uE&t=168s).

## 1. Connect a module

1. Plug the module in with the hub unplugged — on a Mini Hub, the first module goes into the **bus 0** socket that takes an STD module, and on firmware 1.3.2 the next ones go into the **bus 1** sockets. → [Quick start, step 1](web-quick-start.md#1-connect-the-meter-with-the-hub-unplugged)
2. Put a current clamp on a conductor — **one conductor only** (live *or* neutral, not both), with the clamp's **arrow towards the load**.
3. For a module whose voltage input is used, connect its voltage input as described with the module.

Right after it starts, the hub checks its modules, and it looks again for a missing one every 10 seconds, so a module that answers late still turns up. For the physical install and the clamp line-up, follow the [rbAmp module docs](https://github.com/rb-amp/rbamp-docs). Adding a second module is its own step: [Sensors and modules](web-sensors.md).

## 2. Bind a channel to a point

1. Open **Points**. It has two tabs, **Points (N)** and **Hardware (N)**. On **Hardware**, under **rbAmp modules**, each module is a card: its model on the title line and below it a line such as `module 0 · 0x50 · 1U + 7I · 1 of 7 in use`, then one line per channel with the point it feeds, or `free`. On a new hub the first channel of module 0 is already your input.
   - **Basic or STD?** A Basic module's card carries the line "BASIC line: counts consumption only (doesn't see export)…". A card without it is an STD.
2. On the **Points** tab, open **Free sensors (N)**, find the channel and press **Bind**. In **Bind sensor as a point**, give it a **Name** (e.g. *Water heater*) and a **Role**. **Point ID**, **Phase**, **Line rating, kW** and **Location** are optional. There's no history setting: the hub keeps hourly history for every point, up to the number of points it reports. → [Binding a point](web-points.md#binding-a-point)
3. Check the clamp model. On a module that takes a clamp-on CT of your choice (SCT series), the model is the point's **Current sensor**, in **Point settings** on the point's page. The factory set it to the sensor the channel was calibrated with. **Change it only if a different clamp is really fitted:** a new model is written to the module with its type calibration, and the channel's factory calibration is lost for good. On a factory-paired channel (CT series) the model is fixed. On an uncalibrated module it can't be chosen. → [Current sensor](web-points.md#point-settings)

On a new hub, the voltage input of the module at `0x50` appears on its own as a voltage point, **Main Voltage Bus**. It cannot be deleted, and neither can the main input. Modules added later get no voltage point of their own. If such a module sees mains, its voltage still feeds the hub's mains voltage and frequency.

## 3. Verify the reading

▶ Watch it done: [RBgrid setup, step 3: is the reading true?](https://www.youtube.com/watch?v=PbH-NbxhIY4) — one minute.

**The direction is set at the wire.** The web app has no sign setting for a point: when a clamp faces the wrong way, you turn the clamp round on the wire, arrow on its body towards the load. How a reversed clamp shows depends on where it is.

**Your input — the kettle test.** Choose **View → Show power** on the Overview: once a tariff is set, the tile leads with the cost per hour, and this check needs watts. Then switch on a load you know, a kettle for example, and watch the **Now** tile at the top:

- its heading changes from **Input · no flow** to **Importing from grid**, and the big figure jumps by about the kettle's rating, with a **↓** arrow;
- **House load** in the same tile rises with it; while only the input is metered, the two are the same;
- **Voltage** and **Frequency** in the tile show values, not "—".

**Today** and **Today by hour** climb slowly, so don't use them for this check. If the tile says **Exporting to grid**, with **↑** in the export colour, and the warning "The input reads export to the grid, but there is no generation or storage on site…" appears under the figure, the input's clamp faces the wrong way. The hub itself raises nothing for it; that warning is the sign. Switch off the supply, or have your electrician do it, and turn the clamp round.

**A circuit on a Basic module.** A Basic module meters forward flow only. Fitted backwards, its point reads **sensor reversed — not metered**, and the load is **not metered at all** until you turn the clamp. The point's page says it in words, the hour's record in History is marked **sensor reversed — consumption not metered**, and **Needs attention** lists it as serious. The hub raises the flag once the point stays below about −1.5 % of the clamp's rated power in three of the last five readings, with mains present — so put a real load on the circuit, around 70 W on a 20 A clamp, and give it a few seconds.

**A circuit on an STD module.** An STD module measures both directions, so a reversed clamp is booked as **export**, and nothing flags it. The point shows the load with **↑** in the export colour, and the tile prices it as income: a consuming circuit that seems to earn **is** the symptom. Turn the clamp round. What the hub booked while it read backwards stays as it was booked.

**A Basic module behind a remote node.** Here a reversed clamp is **not flagged**: the point reads as export, and its energy is not counted, so the circuit is unmetered without a message. Check each Basic circuit behind a node once, with a known load on: a consuming circuit that shows export has its clamp the wrong way round. → [Remote nodes](web-nodes.md)

> ⚠️ **One exception to "export means backwards": a point with the Generation role.** There the arrow also points towards the load — from the inverter towards the house — and being counted as export is exactly what you want: the role books that flow as **production**. The point reads *Produced today*, the Overview counts it under *Exported*, and the hub keeps it on its export side — the value Home Assistant shows as **Energy Out**. Turning that clamp round is what breaks it. → [Points](web-points.md#roles) 

Then check three more things on each point:

- **The value is plausible.** Switch a known load on and off (a kettle, a heater) and watch the point follow it. The reading is the current on **that one conductor** — RBgrid never multiplies it by the number of phases.
- **No limit flags.** If the point shows **`clipping`** or **`sensor limit`**, the current is at or near the CT's range: readings above a CT's rating are under-counted and the module cannot tell, so fit a CT with a higher rating (or move it to a smaller branch). The tags appear on the point's tile and in the points table, and **Needs attention** — on a home, on the Overview's **Details** board — lists them with the percentage of the rating; the point's page shows an alert. → [The Overview](web-dashboard.md)
- **Correction applied.** If a channel line on the module's **Hardware** card shows **⚠ readings not corrected** with a reason, the module did not apply its CT correction, and the values may differ from the real ones. Check that the **Current sensor** set for the point matches the clamp, and that the module recognises it.

## 4. Troubleshoot

**No data on the point**
- Right after boot the hub is still checking its modules; it looks again for a missing one every 10 seconds.
- Confirm the channel is bound (not `free`) and the CT is clipped around a conductor.
- Check the module's I²C wiring and that it appears on the expected address.

**Reading is zero or tiny**
- On a BASIC module the hub keeps two floors of its own, and both scale with the clamp's rating. For **live readings**, below about 1.5 % of the clamp's nominal current it reports current, power and power factor as 0, in place of a figure it treats as noise. For **energy**, a 15-minute period whose average power stays below about 0.2 % of the clamp's nominal power books nothing, so a standby load under that level stays out of history and cost. Both thresholds are the hub's, not the module's: the clamp itself reads usefully from about 0.5 % of its rating, which is lower. STD modules do their metering on the module itself, so these two floors belong to BASIC alone. Put a real load on the circuit to confirm. → [Why a circuit reads zero](https://www.rbgrid.io/blog/circuit-reads-zero)
- A large clamp on a small circuit makes this threshold higher: choose a clamp rating close to the circuit.
- Make sure the CT is around **one** conductor — a CT around both live and neutral sees (almost) no net current.

**"Sensor reversed — not metered", or export on a consuming load**
- The CT is fitted backwards. Turn it round on the wire (arrow towards the load). On a BASIC module the load isn't metered until you do; behind a node there's no message, only export on a consuming load.
- Two more places say the same thing in their own words, each outside the point's own flags: the health check of the AI assistant reports a load point reading below −20 W as `ct_reversed`, "Turn the clamp round"; and a main supply reading negative on a site with no generation gets the Overview card text "The input reads export to the grid…".

**Reading looks too high / too low by a round factor**
- Check that the **Current sensor** set for the point matches the clamp fitted; a mismatch applies the wrong correction. Change it only if a different clamp is really fitted.
- Do not divide a three-phase total by three in your own tooling — each point already reports one conductor only.

Once the point reads correctly, add the rest of your channels the same way and set your tariff plan ([Tariffs](web-tariffs.md)) to turn measurements into costs.
