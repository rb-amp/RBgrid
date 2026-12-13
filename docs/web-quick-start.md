# Quick start

This page takes the shortest path: an **RBgrid Mini Hub** and one rbAmp **STD-UI1** energy meter on your supply (or an **STD-U3I3** for a three-phase supply). Each step links to the full description. The whole walk-through with explanations is in [Scenario: one main meter](web-scenario-main-meter.md).

**You need:**

- the Mini Hub, which arrives with the firmware and the app already on it;
- an rbAmp STD-UI1 or STD-U3I3 with its current sensors and its cable to the hub;
- a 5 V USB supply that gives **350 mA for the hub plus 50 mA for each module**, and a short micro-USB cable;
- your home Wi-Fi name and password (2.4 GHz);
- a phone or computer.

**Built your own hub?** An ESP32 or ESP32-S3 board with PSRAM and 16 MB flash goes through the same steps. Where something differs for it, the step says so in a line that starts with **Your own board**.

> For any work inside an electrical panel, call a qualified electrician.

## 1. Connect the meter, with the hub unplugged

▶ Which wire the sensor goes on, and which way it faces: [CT clamp installation: which wire, which direction](https://www.youtube.com/watch?v=5gK0IOQk-uE) — about three minutes.

1. Keep the hub unplugged while you connect modules.
2. Set the module's interface switch to **I²C**: the module reads the switch only at power-on.
3. Plug the module's cable into the hub's **bus 0** socket that takes an STD module. On firmware 1.3.2, modules you add later go into the **bus 1** sockets. The socket carries the module's 5 V and its bus, so there's nothing else to connect.
4. Put the current sensors on the supply conductor(s), each on the channel it's labelled for, with the **arrow towards your loads** — away from the grid, into the home. Connect the voltage input through a fuse: L and N on an STD-UI1; L1, L2, L3 and N on an STD-U3I3.
5. Leave the module at its factory address **0x50**: that's how the hub finds it as your grid input.

![Wiring of an STD-U3I3 and Basic UI1, UI2 and UI3 modules to the ESP32 hub: four wires to every module, with module VIN on the board's 5V/VIN pin, GND on GND, SDA on GPIO25 and SCL on GPIO26.](https://www.rbgrid.io/assets/img/webapp-docs/hw-i2c-bus-wiring.webp)

**Your own board:** four wires instead of a socket. Module **VIN to the board's 5 V/VIN**, GND to GND, and the two bus wires to the first-bus pins, **SDA 25 / SCL 26** on an ESP32 or **SDA 8 / SCL 9** on an ESP32-S3. Keep the cable up to 15 cm. → [Sensors and modules](web-sensors.md#cables-and-pull-ups)

Details: [Hardware](https://www.rbgrid.io/hardware)

## 2. Power the hub

Plug the USB supply into the hub's micro-USB socket. The socket is for power only. A weak USB port or a long thin cable can make the hub restart as it starts its Wi-Fi, so use a supply sized as above.

The **green light** comes on steady while the hub starts, then **blinks slowly, about once a second**: the hub is running its own Wi-Fi and waiting for yours.

**Your own board:** flash it first. Download the release archive, unpack it and run the one esptool command inside: the firmware and the app go on together. → [Flash the released image](https://www.rbgrid.io/source/build#flash-the-released-image)

## 3. Put the hub on your Wi-Fi

▶ Watch it done: [RBgrid setup, step 1: put the Mini Hub on your Wi-Fi](https://www.youtube.com/watch?v=SSi_vLywNB4) — about two and a half minutes.

1. On your phone or computer, join the hub's Wi-Fi **`rbgrid-xxxx`** — the four characters are the hub's own — with the setup password **`RBGRID123`**. It is the same on every hub, so you'll change it once you're in.
2. Open a browser and type **`http://192.168.4.1/wifi`** yourself — a phone doesn't always open the hub's page on its own. Press **Scan Networks**, choose your home Wi-Fi, enter its password and press **Connect**. The admin password on that page can wait: the setup wizard sets it.
3. The green light **blinks fast** while the hub joins your network, then gives **one short flash every three seconds**: it is up and running. The hub keeps its own Wi-Fi on as well.
4. Rejoin your home Wi-Fi and open **`http://rbgrid-xxxx.local/`**, with the same four characters.
   If that name doesn't open, join `rbgrid-xxxx` again and open **`http://192.168.4.1/wifi`**: it shows the address the hub took on your home network. Your router's list of devices shows it too. Write the address down: some Android phones don't open the name.

A red light counting out groups of flashes means something needs attention — count the flashes and look the number up. → [Status lights](web-settings.md#status-lights)

## 4. Open the app

Open the hub's address in any current browser, on a phone or a computer on your home Wi-Fi: `http://rbgrid-xxxx.local/` or `http://<the address you wrote down>/`. The app is on the hub, and it opens on the **Overview** of this hub.

You can also use the same app at [webapp.rbgrid.io](https://webapp.rbgrid.io/) in Chrome or Edge: enter the hub's address and allow local-network access when the browser asks. → [Opening the app](web-opening-the-app.md)

## 5. Run the setup wizard

▶ Watch it done: [RBgrid setup, step 2: the setup wizard](https://www.youtube.com/watch?v=38mIVkC6qmY) — about two minutes.

The Overview opens with the card **Left to set up**. Choose **Step-by-step wizard** on it; the menu has **Setup wizard** too until the hub is set up. → [First setup: the wizard](web-setup-wizard.md)

1. **Connection**: shows the hub you're connected to. Next.
2. **Security** (optional): set an **API token** and keep it with your passwords. Until you set one, anyone on your network can change the hub's settings. Once it is set, every change needs it.
3. **Site & time**: give the site a name, choose your **Time zone**, and check that the time shows **synchronized**.
4. **Sensors**: the hub has already made your STD meter the **grid input**, plus a voltage point. Nothing to bind for this scenario.
   - **STD-U3I3:** the input starts measured on L1 only. In **Points**, on the **Hardware** tab, the module card offers **One point, phases netted** and **One point per phase**: press the one your meter uses, then **Restart now**. We recommend setting **Settings → Site → Mains** to **Three phase** too. → [The three-phase input](web-sensors.md#use-as-the-three-phase-input)
5. **Tariff** (optional): enter your price per kWh (and a night price if you have one), as on your bill. **Check the VAT, %**: a new hub starts with the factory example's 21 %. Save it.
6. **Integrations** (optional): skip, or set your MQTT broker for Home Assistant later. → [MQTT broker](hub-mqtt.md)
7. **Done**: **All set** needs a site name, a synchronized clock, your tariff and at least one point; the time zone and the token are optional. Choose **Go to overview**.

A hub that can run remote nodes shows one more optional step, **ESP-NOW nodes**, before Tariff.

## 6. See it working

▶ Watch it done: [RBgrid setup, step 3: is the reading true?](https://www.youtube.com/watch?v=PbH-NbxhIY4) — one minute.

The **Overview** shows what you import from the grid right now, in watts and in money per hour, the tariff zone you're in, and today and month to date. → [The Overview](web-dashboard.md)

![The Overview after setup, with one meter at the main input: what the home takes from the grid now, and today's totals](https://www.rbgrid.io/assets/img/webapp-docs/wa-scenario-overview-live.webp)

## 7. Make it yours

- Change the hub's access-point password in **Settings → Network & time → Hub access point**, and set an API token if you skipped it. The app's warning goes away only when both are done. → [Settings](web-settings.md)
- Add rbAmp Basic modules to measure single circuits, one new module at a time, into the bus-1 sockets. → [A second module on a Mini Hub](web-sensors.md#a-second-module-on-a-mini-hub-hub-132)
- After adding points, restart the hub so they start keeping history. → [Points](web-points.md)
- Refine your tariff: zones, taxes, fees, VAT, export price. → [Tariffs](web-tariffs.md)
