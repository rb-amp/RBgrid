# Scenario: one main meter

This is the smallest useful RBgrid system: **one hub and one rbAmp STD meter** measuring everything your home takes from the grid. It is the best way to start. Every other setup (single circuits, solar, more modules) is this one with more points added.

The short version of this page is the [Quick start](web-quick-start.md).

## What you get at the end

- What your home imports from the grid right now, in watts and in money per hour, at your own tariff.
- Today, this month to date and the tariff zone in force, on the [Overview](web-dashboard.md).
- Hourly, daily and monthly history of the input, with cost, in [History](web-history.md).
- Optional: the same data in Home Assistant over [MQTT](hub-mqtt.md).

## Choose the meter

| | STD-UI1 | STD-U3I3 |
|---|---|---|
| Supply | single-phase | three-phase |
| Inputs | 1 voltage, 1 current | 3 voltages, 3 currents |
| In the app | one input point | one input point with the sum and each phase |

Both measure in both directions (import and export), so the input stays right if you add solar later.

## What you need

- An **RBgrid Mini Hub**. It arrives with the firmware and the app already on it.
- The rbAmp STD-UI1 or STD-U3I3 with its current sensors and its cable to the hub.
- A 5 V USB supply that gives **350 mA for the hub plus 50 mA for each module**, and a short micro-USB cable.
- Your home Wi-Fi name and password. The hub uses **2.4 GHz** Wi-Fi only.
- A phone or computer with a current browser.

**Built your own hub?** An ESP32 or ESP32-S3 board with PSRAM and 16 MB flash follows the same steps. You flash it once, in step 2, and wire the module with four wires, in step 1. Those lines start with **Your own board**.

> **Safety.** The voltage input connects to mains. For any work inside an electrical panel, call a qualified electrician. The current sensors clamp around the conductor and don't touch it.

## Step 1. Connect the meter

▶ Which wire the sensor goes on, and which way it faces: [CT clamp installation: which wire, which direction](https://www.youtube.com/watch?v=5gK0IOQk-uE) — about three minutes.

Do all of this with the hub unplugged.

1. **Set the module to I²C.** The hub talks to the module over I²C. Set the module's interface switch to I²C before it gets power: the module reads the switch only at power-on.
2. **Fit the current sensors.** Clamp each sensor around the supply conductor of its channel, after the utility meter and before the main breaker. The **arrow points towards your loads**: from the grid into the home. On an STD-U3I3, each current sensor must sit on the conductor whose voltage goes to the matching input: sensor 1 on L1, 2 on L2, 3 on L3. The module works out each phase's power from that pair, so a swap gives wrong per-phase power and power factor.
3. **Connect the voltage input** through a fuse: L and N on an STD-UI1; L1, L2, L3 and N on an STD-U3I3.
4. **Plug the module into the hub.** Its cable goes into the **bus 0** socket that takes an STD module. On firmware 1.3.2, modules you add later go into the **bus 1** sockets. The socket gives the module its 5 V and its bus. There are no pins to choose and no pull-ups to change.

![Wiring of an STD-U3I3 and Basic UI1, UI2 and UI3 modules to the ESP32 hub: four wires to every module, with module VIN on the board's 5V/VIN pin, GND on GND, SDA on GPIO25 and SCL on GPIO26.](https://www.rbgrid.io/assets/img/webapp-docs/hw-i2c-bus-wiring.webp)

**Your own board:** connect the module with four wires: its **VIN to the board's 5 V/VIN pin** (4.5–5.5 V, up to 50 mA per module), GND, and the two bus wires to the hub's first-bus pins, **SDA 25 / SCL 26** on an ESP32 or **SDA 8 / SCL 9** on an ESP32-S3. Those are the defaults, which you can change in the hub's settings. The bus itself works at 3.3 V and connects to the ESP32 directly, with no level shifter. Keep the cable up to 15 cm and leave the module's pull-up resistors as they are. → [Sensors and modules](web-sensors.md#cables-and-pull-ups)

The module leaves the factory at I²C address **0x50**. Leave it there. On first start, the hub finds the module at 0x50 and creates two points by itself: the **grid input** (the module's first channel) and the **voltage**. If the module answers at another address, no grid input is created, so keep the factory address for this scenario.

More: [Hardware](https://www.rbgrid.io/hardware) and the rbAmp STD wiring guide.

## Step 2. Power the hub

Plug the USB supply into the hub's micro-USB socket; the socket is for power only. A weak USB port or a long thin cable can make the hub restart just as it starts its Wi-Fi, so use a supply sized as above.

The status lights show the hub starting: both light briefly, then green stays on. Then green **blinks slowly, about once a second**: the hub is running its own Wi-Fi network and waiting for your settings.

**Your own board:** flash it first. Download the release archive, connect the board over USB and run the one `esptool` command that ships inside it: the bootloader, the partition table, the OTA data, the firmware and the web app go on together. → [Flash the released image](https://www.rbgrid.io/source/build#flash-the-released-image). After flashing, the board restarts and opens its own Wi-Fi network for setup. A board of your own has no status lights, so follow the steps below without them.

## Step 3. Put the hub on your Wi-Fi

▶ Watch it done: [RBgrid setup, step 1: put the Mini Hub on your Wi-Fi](https://www.youtube.com/watch?v=SSi_vLywNB4) — about two and a half minutes.

1. On a phone or computer, join the hub's Wi-Fi network `rbgrid-xxxx` with the setup password **`RBGRID123`**. The four characters are the hub's own. The password is the same on every hub, so you'll change it in step 6.
2. Open a browser and type `http://192.168.4.1/wifi` yourself. Some phones open the hub's page on their own when they join its Wi-Fi, many don't, so don't wait for it.
3. Press **Scan Networks**, choose your home Wi-Fi, enter its password and press **Connect**. The admin password on that page can wait: the setup wizard sets it in step 5.
4. Watch the green light: a **fast blink** while the hub joins your network, then **one short flash every three seconds** once it is up and running.
5. Find the hub's address on your home network. Rejoin your home Wi-Fi and try the hub by name first, at `http://rbgrid-xxxx.local/`, with the same four characters as its Wi-Fi name (for example `rbgrid-bfac.local`). If that name doesn't open:
   - join `rbgrid-xxxx` again and open `http://192.168.4.1/wifi`: the page shows the address the hub took on your home network;
   - or look in your router's list of devices.

   Write the address down: some Android phones don't open the name, and the address works everywhere.

The hub keeps its own Wi-Fi on as well, so you can always get back to `http://192.168.4.1`. You'll set your own password for it in step 6.

If the red light starts counting out groups of flashes, count them: **5** means the hub hasn't reached your Wi-Fi for five minutes. Join `rbgrid-xxxx`, open `http://192.168.4.1/wifi` and enter the network again: check the password, and that it is a 2.4 GHz network. → [Status lights](web-settings.md#status-lights)

## Step 4. Open the app

Open the hub's address in a browser on your home Wi-Fi, on a phone or a computer: `http://rbgrid-xxxx.local/` or `http://<hub address>/`. The app is on the hub and opens on the **Overview** of this hub.

The same app also runs at [webapp.rbgrid.io](https://webapp.rbgrid.io/), in Chrome or Edge: enter the hub's address in **Device IP or URL**, choose **Connect** and allow access to devices on your local network when the browser asks. → [Opening the app](web-opening-the-app.md)

The Overview shows the card **Left to set up**. Choose **Step-by-step wizard** on it to start. The menu also has **Setup wizard** until the hub is set up.

![The Overview on a new hub: the card «Left to set up», with «Step-by-step wizard» on it](https://www.rbgrid.io/assets/img/webapp-docs/wa-open-overview-first.webp)

## Step 5. The setup wizard

▶ Watch it done: [RBgrid setup, step 2: the setup wizard](https://www.youtube.com/watch?v=38mIVkC6qmY) — about two minutes.

The wizard has seven steps, or eight on a hub that can run remote nodes: an optional **ESP-NOW nodes** step comes before Tariff. You can move between them in any order, skip the optional ones and come back later: nothing is blocked. A step that isn't finished shows a note, and **Done** lists what's left. → Full reference: [First setup: the wizard](web-setup-wizard.md)

### 5.1 Connection

Shows the hub the app is working with. Nothing to fill in.

### 5.2 Security (optional)

The **API token** is a password for changing the hub's settings. Without it, anyone on your network who opens the app can change settings or the tariff. Behind a home router that's often acceptable, but we recommend setting one.

Type a token — 1–46 characters, Latin letters and digits — choose **Set** and keep it with your passwords. The app keeps it in this browser: make your changes from here, because in app version 1.3.9 another browser can't take an existing token. If it is ever lost, the hub still shows everything, but no setting can be changed; write to [support](https://www.rbgrid.io/contact) then.

### 5.3 Site & time

- **Site:** give it a **Name** (for example "My home") and optionally **Where it is**. Up to 31 characters each. Choose **Save**.
- **Time:** choose your **Time zone** and **Save**. The zone applies at once.
- Check the status chip: it must read **synchronized**. The hub sets its clock from the internet (NTP). If it doesn't sync, choose **Sync with NTP**. On a network without internet, choose **Use this device's time**: the hub's clock is set from your browser's clock.

Time matters: tariff zones, "today" and "this month" all follow the hub's clock and time zone. → [Time](web-time.md)

### 5.4 Sensors

The step lists the module's channels. In this scenario the hub has already created the **grid input** and the voltage point, so there's nothing to bind, and the step is complete.

The other channels of the module (if any) show as **free**. Leave them free for now.

**STD-U3I3 only: measure all three phases.**

1. Recommended first: open **Settings → Site → Mains** and set **Mains system** to **Three phase**. This applies at once.
2. Open **Points**, the **Hardware** tab. The module card says "Input: measured on L1 only" and offers **One point, phases netted** and **One point per phase**. Press the one your meter uses: most household meters net the phases. → [One point, or one point per phase](web-sensors.md#one-point-or-one-point-per-phase)
3. Choose **Restart now**. After the restart, the input measures all three phases: the Overview shows the total with each phase's voltage, and the input's page shows each phase (voltage, current, power, power factor). The input's history is kept.

These buttons are on the **Points** page only, not in the wizard.

### 5.5 Tariff (optional, but needed for money)

Without a tariff, the hub counts energy but shows money from a factory example. Enter your price as it is on your bill:

- **Currency**
- **Price per kWh**. With a day/night tariff, switch on **There is a night rate (23:00–07:00)** and enter both prices.
- **Price as on the bill, incl. VAT**: leave it on if the bill price includes VAT, and **check the VAT, %**. On a new hub it starts at the factory example's 21 %; set your own rate. The hub stores the price without VAT and adds it back.
- **The grid pays per exported kWh**: only if you have solar and a feed-in contract. Otherwise leave it empty: any price here values every exported kWh.

Choose **Save the tariff**. With app v1.1.3 the app first asks **Replace the hub's tariff?**, because the factory example is a fuller plan than the quick form; choose **Replace**. App v1.1.4 replaces the factory example without asking. Money starts counting at your price from now.

> The wizard's tariff always rebuilds the whole plan: other zones, taxes, fees and net metering are reset. Use it on a new hub. To change an existing plan, use **Tariffs**. → [Tariffs](web-tariffs.md)

If your night hours aren't 23:00–07:00, or you have more zones, taxes or fees, set the plan in **Tariffs** instead.

### 5.6 Integrations (optional)

Home Assistant and other smart-home systems get the hub's data over MQTT. If you don't use them, choose **Skip**. → [MQTT broker](hub-mqtt.md)

### 5.7 Done

A summary of the setup:

| Row | Needed for "All set" |
|---|---|
| Site: a name other than "Default" | yes |
| Time zone | no |
| Time: synced | yes |
| Tariff: yours, not the factory example | yes |
| Metering points: at least one | yes |
| Security: token set | no |

When all the required rows are green, the title reads **All set**. Otherwise it reads **Almost done** and lists what's left, with a **Fix** button on each row. Choose **Go to overview**.

## Step 6. Secure the hub's own Wi-Fi

The hub keeps its access point `rbgrid-xxxx`, still with the setup password. Until you change it, anyone nearby can join it. The Overview and Settings show a warning until you've changed this password **and** set an API token (without a token the hub doesn't tell the app the password's state).

Open **Settings → Network & time → Hub access point**, enter a new password (8–63 characters: Latin letters, digits and symbols) and choose **Change password**. It applies at once; a phone that is on the hub's own Wi-Fi drops off and needs the new password. The hub stays on your home network. The access point itself stays on, so you can always reach the hub at `http://192.168.4.1` with your new password. → [Settings](web-settings.md)

## Step 7. Check that it works

▶ Watch it done: [RBgrid setup, step 3: is the reading true?](https://www.youtube.com/watch?v=PbH-NbxhIY4) — one minute.

Open the **Overview**, choose **View → Show power** so that the power leads in the tiles, and watch the **Now** tile at the top:

- Switch on a known load, a kettle or a heater. Within a few seconds the heading changes from **Input · no flow** to **Importing from grid**, and the figure rises by about the load's rating, with a **↓** arrow and its cost per hour.
- **Voltage** and **Frequency** in the same tile show values, not "—".
- If the tile says **Exporting to grid** (↑) while you're only consuming, and a warning under the figure says the input reads export with no generation on site, the input's current sensor faces the wrong way and needs turning round on the conductor (work inside the panel). → [First measurements](web-first-measurements.md#3-verify-the-reading)

![The Overview after setup, with one meter at the main input: what the home takes from the grid now, and today's totals](https://www.rbgrid.io/assets/img/webapp-docs/wa-scenario-overview-live.webp)

**History** starts with the first full hour. Daily and monthly views fill in as time passes. → [History](web-history.md)

## What next

- **Measure single circuits:** add rbAmp Basic or STD modules, one at a time, from **Points → Add a module**. The hub moves modules off the factory address for you. Up to 8 modules, on hub firmware v1.1.2 and later. → [Sensors and modules](web-sensors.md)
- **Bind the free channels** as points (water heater, kitchen, heat pump). Restart the hub after adding points so they start keeping history. The hub keeps history for the number of points it reports; points beyond that show live values only. → [Points](web-points.md)
- **Refine the tariff:** more zones, energy tax, grid fee, VAT, a feed-in price. → [Tariffs](web-tariffs.md)
- **Home Assistant:** connect a broker. → [MQTT broker](hub-mqtt.md)
- **Questions:** [FAQ](web-faq.md)
