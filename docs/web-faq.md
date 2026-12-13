# Web app FAQ

## Opening the app

**Where do I open the app?**
At the hub's own address, `http://rbgrid-xxxx.local/` or its number on your network: the app is on the hub, and any current browser on a phone or computer opens it. Or at [webapp.rbgrid.io](https://webapp.rbgrid.io/), in Chrome or Edge, connected to the hub's address. → [Opening the app](web-opening-the-app.md)

**The hub's address opens, but there's no app (only a minimal page).**
The app isn't on that hub: a board flashed with the firmware file alone has none. Put `rbgrid-ui_<version>.zip` from the release onto the hub, or open the app at [webapp.rbgrid.io](https://webapp.rbgrid.io/) instead. → [Opening the app](web-opening-the-app.md)

**webapp.rbgrid.io says no hub answers.**
- Your computer must be on the same network as the hub.
- Check the address: it's the hub's address on your home network, not `192.168.4.1`.
- When Chrome or Edge asked whether the site may access devices on your local network, you had to allow it. If you didn't, allow it in the browser's site settings (**Local network access**) and connect again.
- Firefox and Safari haven't been tested yet: use Chrome or Edge.

**Do I need internet for the app?**
At webapp.rbgrid.io, only to load the page. The app on the hub works on your home network alone. The hub uses internet only to set its clock; without internet, set the clock from your browser (**Use this device's time**). → [Time](web-time.md)

**Does my data go through RobotDyn's servers?**
No. In both ways the app talks to the hub directly on your network. At webapp.rbgrid.io only the page itself loads from our site.

**What is demo.rbgrid.io?**
A demo with sample sites, so you can look around without a hub. It can't connect to your hub.

## Setup

**Which board do I need?**
Three ways in, and they differ in what the board itself can do, not in the app or in what you can measure.
- **An ESP32 of your own**, with PSRAM and **16 MB** flash. Both matter, so check a board you already have
  before you erase it. Its stored history covers **12** points, and it has no status lights.
- **An ESP32-S3 of your own** (an N16R8 module). Fit it with an SPI flash chip for statistics and the stored
  history covers **49** points instead of 12; from firmware **v1.3.0** the two status lights work on this chip.
- **A ready-made RBgrid Mini Hub.** It comes with the firmware on it, so there is no flashing step at all; it
  has the statistics chip and the status lights, and its modules go into sockets on the board instead of onto
  wires. → [Sensors and modules](web-sensors.md#the-two-module-buses)

→ [Quick start](web-quick-start.md) · [The statistics chip](web-points.md#the-statistics-chip)

**Can I leave the wizard half-way?**
Yes. Nothing is blocked: skip optional steps and come back later from **Setup wizard** in the menu, which stays until the hub is set up, or from the **Step-by-step wizard** button on the Overview's **Left to set up** card. **Done** lists what's left. → [Setup wizard](web-setup-wizard.md)

**The wizard says "Almost done". What's missing?**
The **Done** step lists it: a site name (not "Default"), a synchronized clock, your own tariff and at least one point. Each row has a **Fix** button.

**The time says "not synchronized".**
The hub sets its clock over the internet (NTP). Check that the hub is on your home Wi-Fi with internet and choose **Sync with NTP**. Without internet, choose **Use this device's time**: from firmware v1.1.6 that counts as a synchronization. On a hub on **v1.1.5 or earlier**, check one thing first — if you had saved the time zone in the app, that firmware dropped the NTP servers at the next restart and the hub never synced again. Update the hub and open **Settings → Network & time → Time** once. → [Time](web-time.md)

**Why do "today" and the tariff zones look shifted?**
The hub's time zone differs from where you are. Set it in **Settings → Network & time → Time**. The Overview shows a note when the hub's zone and your browser's differ by 30 minutes or more.

**I changed a setting, but nothing happened.**
Each Settings section has a bar: *Unsaved changes: n*, with **Cancel** and **Save**. Choose **Save**. A setting that applies only after a restart adds **Save and restart**. A few panels save with their own button instead: Hub access point, Security, the Wi-Fi network, Hub firmware, backup, the status lights and the interface language. → [Settings](web-settings.md)

**I changed my home Wi-Fi. How do I move the hub?**
In **Settings → Network & time**, the **Wi-Fi** card: press **Scan networks**, pick your network under **Join another network**, enter its password and press **Save and reboot**. The app asks to confirm, then the hub restarts and joins. If it gets a new address, open the app at the new one. → [Settings](web-settings.md#wi-fi)

## Tariff and money

**Why does money show "factory example"?**
No tariff has been set yet. Set yours in the wizard (new hub) or in **Tariffs**. → [Tariffs](web-tariffs.md)

**I used the wizard's tariff step and my taxes and zones are gone.**
The wizard's quick tariff always rebuilds the whole plan. When the hub has a fuller plan of your own, it asks **Replace the hub's tariff?** first. Use it on a new hub; to change an existing plan, use **Tariffs**.

**Are standing (monthly) charges counted?**
No. Costs and forecasts are energy-based: per-kWh prices, per-kWh taxes and fees, and VAT.

**What does "≈" mean next to an amount?**
It's the app's own estimate at your current rates, for example the cost per hour of the power right now, or a month forecast. → [The Overview](web-dashboard.md)

**If I change the tariff, do past costs change?**
No. The hub stores the cost of each period at the rates in force then. A new tariff applies from the moment you save it.

**Can the hub use my supplier's hourly or market price?**
Yes, from **v1.2.0**. It fetches the day-ahead price for your zone itself and prices each 15-minute period with it; your tariff plan stays as the fallback and supplies the charges. Home Assistant can push prices instead, if your supplier isn't one the hub knows. → [Where your price comes from](hub-dynamic-prices.md)

**Every cost suddenly looks much too high, and the price itself looks right.**
An all-in price is being treated as a spot one, so your plan's taxes and VAT are added on top of a price that already contained them. For a network provider the hub sets the class and you read it in the provider list (**· all-in**); for Home Assistant it is yours to set, under **What Home Assistant sends**. → [Dynamic prices](web-prices.md)

**A period cost less than zero. Is that a bug?**
No — the market price was negative and your contract passes that through, so the hub booked a negative cost. If yours doesn't pass negative prices through, set a **Lowest buy price**.

**My provider failed and the hub carried on. What was I charged for those hours?**
Whatever came next in the chain: the backup provider, or your tariff plan's zone rate. Every 15-minute period's applied price and its source are kept for 40 days on **Dynamic prices**, and the failure itself is a `FAIL price:` line in the Hub log. → [Events](web-events.md)

## Points and modules

**What's a "point"?**
One measured line with a name and a role: the grid input, a circuit, an appliance, solar. Points come from the current channels of your rbAmp modules. → [Points](web-points.md)

**How many modules and points can the hub take?**
Up to 8 rbAmp modules (hub firmware v1.1.2 and later). The hub keeps history for the number of points it reports — 12 in its own flash, 49 with a statistics chip; points beyond that number show live values only.

**Can I rename a point?**
Yes, on hub firmware v1.1.4 and later. On v1.1.3 and earlier, on ESP32 chip revisions before v3, a renamed point could disappear after the next restart, together with its history: update the hub first. → [Points](web-points.md#point-settings)

**I added a point, but it has no history.**
Restart the hub: a newly bound point starts keeping history after a restart. If every history slot is in use, the point shows live values only.

**How do I add a second module?**
**Points → Add a module**, then follow the dialog. New modules all arrive at the same factory address, so the app first moves a module off it for you. Connect one new module at a time, with the hub off. → [Sensors and modules](web-sensors.md)

**What happens when I unbind or delete a point?**
Both do the same: the point stops being metered and leaves the overview, and **its stored history on the hub is erased for good**. Download it first in **History** (CSV) if you may need it. The sensor channel stays free and can be bound as a new point.

**The scan doesn't find my new module.**
- Connect new modules **one at a time**, with the hub switched off: every new module arrives at the same factory address, 0x50.
- If a module already sits at 0x50, the dialog first moves it to a free address. Do that before you connect the new one.
- *A bus line is held low* or *the module bus is stuck*: a module may be without power, set to another mode, or wired wrong. When you remove a module, unplug its whole cable, not only the power.
→ [Sensors and modules](web-sensors.md)

**What does "Unmetered" mean?**
The difference between what the grid input measures and the sum of your metered lines. It isn't one device: it's everything no point measures.

**The input shows export, but I have no solar.**
A current sensor on the input most likely faces the wrong way. Switch off the supply and turn the sensor round on the conductor (arrow towards the home).

**A point says "sensor reversed — not metered".**
A Basic module counts consumption in one direction only. Its sensor faces the wrong way, so the load isn't counted. Turn the sensor round (arrow towards the load).

🔸 **On a module behind a remote node you get no such message** (hub 1.3.2 with Node 2.0): there a backwards clamp simply reads as **export**. The load is still not counted — only the warning is missing. The fix is the same — turn the clamp round. → [First measurements](web-first-measurements.md)

**What do "clipping" and "sensor limit" mean?**
The current is at, or near, the top of the sensor's range. Above it, readings are cut off and the point counts less than it uses. Fit a sensor with a higher rating.

**Can I measure three phases?**
Yes, with an rbAmp STD-U3I3 on the input: set **Settings → Site → Mains** to **Three phase**, then open **Points**, the **Hardware** tab. On a Mini Hub the STD's card offers **One point, phases netted** and **One point per phase**: press the one your meter uses. If your input is on another module, the button is **Use as the three-phase input**. Then press **Restart now**. → [Scenario: one main meter](web-scenario-main-meter.md)

## Home Assistant and MQTT

**How do I get the data into Home Assistant?**
Connect the hub to an MQTT broker in **Settings → Integrations → Home Assistant**. Home Assistant finds the hub's sensors by itself (MQTT discovery). → [MQTT broker](hub-mqtt.md)

**Which sensors go into the Energy dashboard?**
The points' energy sensors ("Energy In", "Energy Out"). **Settings → Integrations → Home Assistant** shows a table of what to pick.

**I deleted a point, but Home Assistant still shows it.**
The hub removes a deleted point's entities from Home Assistant, as long as it's connected to the MQTT broker when you delete it. If it wasn't, delete the leftover device in Home Assistant (**Settings → Devices & services → MQTT**).

**Is the MQTT connection encrypted?**
Yes, with an `mqtts://` broker: from firmware **v1.1.7** against a certificate from a public authority, and from **v1.1.8** also against your own authority — a home broker with a private CA or a self-signed certificate, which covers Mosquitto in Home Assistant. Either way, keep the broker on your own network with its own users and access rules. → [MQTT broker](hub-mqtt.md#your-own-broker-ca)

## Security

**Do I need an API token?**
It's optional, but recommended. Without it, anyone on your network who opens the app can change the hub's settings and tariff. → [Settings](web-settings.md)

**I set a token, and another browser can't save anything.**
**Make changes from the browser you set the token in.** The app keeps the token in that browser, for that hub's address. In app version 1.3.9 another browser or phone can't take a token that already exists: it shows everything, and its changes are refused with "Admin token required." (some fields say only "Could not apply"). Clearing this browser's site data removes the token from it as well. A change from anywhere else goes through the hub's API, with the token in the request. → [The two tokens](hub-api-rest.md#the-two-tokens)

**The app warns about the hub's access point or the API token.**
The hub's own Wi-Fi still uses the setup password, or no API token is set, or both. The warning's buttons lead to **Access-point password** and **API token**. It goes away only when both are done: without a token, the hub doesn't tell the app whether its password was changed.

**I forgot the token.**
The hub keeps working and keeps showing everything: the Overview, history, points and live values read as before. The token guards changes only, so what you can't do is change a setting, factory reset included. A new flash doesn't help: the token isn't kept where the firmware goes. Write to [support](https://www.rbgrid.io/contact), and keep the next token with your passwords.

## Updates

**How do I update the app?**
At webapp.rbgrid.io it's always the latest; nothing to do. For the app installed on the hub, install the new `rbgrid-ui_<version>.zip` from the release the same way as the first time. Your settings and history are on the hub and stay. → [Opening the app](web-opening-the-app.md)

**I use dynamic prices and I'm on firmware v1.2.0 — should I update?**
Yes. On v1.2.0 the fetched prices shared the hub's small settings store with the hour being measured, so they could fill it and a restart could lose part of that hour (the Hub log shows `FAIL hour persist …`). **v1.2.1** moves the prices to the file system and frees the space on the first start. Nothing else changes. → [Where your price comes from](hub-dynamic-prices.md)

**How do I update the hub's firmware?**
In **Settings → Device → Hub firmware**, upload `main_release.bin` from the new release (the other three files are for USB flashing only). Wi-Fi, settings, points, tariff, tokens and history are kept, and the modules keep counting during the update. If the new firmware doesn't start, the hub goes back to the previous one by itself. For about a minute after an update the hub is still confirming the new image, and a second update started in that minute is refused: the panel says "Failed: The hub is still confirming the firmware installed less than a minute ago. Try again in about a minute." Wait a minute and try again (on firmware v1.1.5 and earlier the same attempt failed with a generic error instead). Then install the release's matching `rbgrid-ui_<version>.zip`. Don't restart the hub in the first minute after an update: the new firmware isn't confirmed yet, and a restart inside that minute rolls it back to the previous one. → [Settings](web-settings.md#hub-firmware)
