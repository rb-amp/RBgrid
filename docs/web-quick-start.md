# Quick start

This page takes the shortest path: one hub and one rbAmp **STD-UI1** energy meter on your supply (or an **STD-U3I3** for a three-phase supply). Each step links to the full description. The whole walk-through with explanations is in [Scenario: one main meter](web-scenario-main-meter.md).

**You need:** a hub · an rbAmp STD-UI1 or STD-U3I3 with its sensors · a USB cable · your home Wi-Fi name and password.

**Two kinds of hub, and they start differently.**

| The hub you have | What step 2 is for you |
|---|---|
| **A board of your own** — an **ESP32** or **ESP32-S3** with PSRAM and **16 MB** flash. Both matter, so check a board you already have with `esptool.py -p <PORT> flash_id` before you erase it. You also need a computer with Python (for esptool) and `curl`. | You flash the firmware yourself. |
| **An RBgrid hub board**, which comes with the firmware already on it. | **Skip step 2.** Power it over USB and go to step 3. |

> ⚠️ **If your hub came with the firmware on it, do not flash it.** Step 2 erases the board, and on a ready hub there is nothing to gain by it — the image it ships with is the release image, and later versions arrive over the air.

> For any work inside an electrical panel, call a qualified electrician.

## 1. Wire the meter

1. Set the module's interface switch to **I²C** before you power it: the module reads the switch only at power-on.
2. Mount the sensors on the supply conductor(s), each on the channel it's labelled for, with the arrow pointing in the import direction. Connect the voltage input through a fuse (STD-U3I3: N, L1, L2, L3).
3. Connect the module to the hub with four wires: the module's **VIN to the board's 5 V/VIN** (not 3.3 V), GND, and the two bus wires to the hub's first-bus pins: **GPIO25 and GPIO26** on an ESP32, **GPIO8 and GPIO9** on an ESP32-S3. Those are the defaults, and you can set other pins in the hub's settings. Keep the cable up to 15 cm and leave the module's pull-ups as they are.
4. Leave the module at its factory address **0x50**: that's how the hub finds it as your grid input.

![Wiring of an STD-U3I3 and Basic UI1, UI2 and UI3 modules to the ESP32 hub: four wires to every module, with module VIN on the board's 5V/VIN pin, GND on GND, SDA on GPIO25 and SCL on GPIO26.](https://www.rbgrid.io/assets/img/webapp-docs/hw-i2c-bus-wiring.webp)

Details: [Hardware](https://www.rbgrid.io/hardware), the rbAmp STD wiring guide.

## 2. Flash the firmware — only on a board of your own

Download the release archive, unpack it and run one esptool command: the firmware and the web app go on together, and no toolchain is involved. → [Flash the released image](https://www.rbgrid.io/source/build#flash-the-released-image)

An RBgrid hub board arrives flashed: power it over USB and go on to step 3.

## 3. Put the hub on your Wi-Fi

Join the hub's own Wi-Fi `rbgrid-xxxx` with the setup password **`RBGRID123`** — the same on every hub, so change it once you are in — open `http://192.168.4.1`, choose your home Wi-Fi (2.4 GHz) and enter its password. The hub joins your network and keeps its own Wi-Fi on.

Find its new address. Join `rbgrid-xxxx` again and open `http://192.168.4.1`: the page shows the address the hub took on your home network. Your router's list of devices shows it too. Many computers can also reach the hub by name, at `http://rbgrid-xxxx.local/` — the same four characters as its Wi-Fi name — but that depends on the name service running on the computer you are using, so write the address down.
**On an ESP32-S3 board, the green light says where the hub is in all this.** A slow blink means it is running its own Wi-Fi and waiting for your settings, a fast blink means it is joining your network, and a short flash every few seconds means it is up and running. A red light counting out groups of flashes means something needs attention. → [Status lights](web-settings.md#status-lights)

## 4. Open the web app

On a computer on the same network, open [webapp.rbgrid.io](https://webapp.rbgrid.io/) in Chrome or Edge, enter the hub's address in **Device IP or URL**, choose **Connect**, and allow local-network access when the browser asks. Or install the app on the hub from `rbgrid-ui_<version>.zip` in the same release. → [Opening the app](web-opening-the-app.md)

## 5. Run the setup wizard

The app opens on the Overview with the checklist **Left to set up**. Choose **Step-by-step wizard** (the wizard is also in the menu under **Set up → Setup wizard** until the hub is set up). → [First setup: the wizard](web-setup-wizard.md)

1. **Connection**: shows the hub you're connected to. Next.
2. **Security**: set an **API token** and write it down. (Optional, but recommended.)
3. **Site & time**: pick the scenario **Home**, give the site a name, choose your **Time zone**, and check that the time shows **synchronized**.
4. **Sensors**: the hub has already made your STD meter the **grid input** (plus a voltage point). Nothing to bind for this scenario.
   - **STD-U3I3:** in **Points**, on the module card choose **Use as the three-phase input** and restart the hub. We recommend setting **Settings → Site → Mains** to **Three phase** too.
5. **Tariff**: enter your price per kWh (and a night price if you have one), as on your bill. **Check the VAT, %**: a new hub starts with the factory example's 21 %. Save it. (App v1.1.3 first asks **Replace the hub's tariff?** here: choose **Replace**.)
6. **Integrations**: skip, or set your MQTT broker for Home Assistant later. → [MQTT broker](hub-mqtt.md)
7. **Done**: **All set** needs a site name, a synchronized clock, your tariff and at least one point; the time zone and the token are optional. Choose **Go to overview**.

## 6. See it working

The **Overview** shows what you import from the grid right now, in watts and in money per hour, the tariff zone you're in, and today and month to date. → [The Overview](web-dashboard.md)

![A flat on one 7-channel module: what the Overview shows after setup](https://www.rbgrid.io/assets/img/webapp-docs/wa-scenario-overview-live.webp)

## 7. Make it yours

- Change the hub's access-point password in **Settings → Network & time → Hub access point**, and set an API token if you skipped it. The app's warning goes away only when both are done. → [Settings](web-settings.md)
- Add rbAmp Basic modules to measure single circuits, one new module at a time. → [Sensors and modules](web-sensors.md)
- After adding points, restart the hub so they start keeping history. → [Points](web-points.md)
- Refine your tariff: zones, taxes, fees, VAT, export price. → [Tariffs](web-tariffs.md)
