# Settings

**Settings** holds the hub's own configuration: the site, the interface and time, metering, the network and Home Assistant, access, and maintenance. Tariffs and points have their own pages; Settings links to them.

Settings are kept in the hub's own memory and survive a restart. Once an API token is set (see [Security](#security)), every change needs it, and a browser without it gets "Admin token required." when it saves.

## The sections and their panels

From firmware **v1.3.0** the panels are grouped into six named sections, listed down the left of the page; on a
phone you choose the section from a list first. Each section has an address of its own, so a link can lead
straight to it.

| Section | Address | Panels |
|---|---|---|
| **Site** | `#/config/site` | Site · Mains · Consumer groups · Charging stations · **Tariff**, a card linking to Tariffs and to Points |
| **Interface** | `#/config/ui` | Interface — language, formats, theme, and the density choice **Roomy** or **Compact** |
| **Network & time** | `#/config/network` | Wi-Fi · Hub access point · Time |
| **Integrations** | `#/config/integrations` | Home Assistant (MQTT) · Telemetry · a card linking to AI assistants |
| **Security** | `#/config/security` | Security · Browser access (CORS). The section appears only on a hub that announces authorisation |
| **Device** | `#/config/device` | Hub firmware · Restore point · Setup wizard · Status lights · Administration |

Some panels appear only when your hub supports the feature; each section below says when.

### If you knew the old page

Three things moved. **Status** and **Connection** are now one **Wi-Fi** card, with *Join another network*
under the link you have. **Site scenario** is gone: the standard Overview follows what is actually connected
instead of asking you, so there is no scenario to choose anywhere in the app. And Settings has no **Points**
panel any more — points live on their own page, and the **Tariff** card in **Site** is what takes you there.

![Settings: the sections down the left, with Site open](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-groups.webp)

## Saving changes

From firmware **v1.3.0** each section has one bar of its own — **Cancel** and **Save** — and **Save** writes
everything you changed anywhere in that section. The bar tells you whether there is anything to save.

Changes that carry consequences do not ride on that bar. Joining another Wi-Fi network, changing the access
point, setting a token, restoring a restore point, restarting the hub and the factory reset each have their
own button and ask you to confirm first.

If a saved change needs a restart, a line at the top of the Overview and of Settings says so and offers
**Restart now**.

### What needs a restart

Most settings apply at once. These need a hub restart:

| Change | How it applies |
|---|---|
| Mains nominal voltage and frequency | **Save and restart** |
| NTP sync, the time source and the NTP server | after a restart; the Time panel says so |
| The MQTT broker | after a restart (**Restart now**) |
| Joining another Wi-Fi network | the hub restarts at once, and the app asks before it does |
| Restoring a restore point | the hub restarts at once |
| A firmware update | the hub restarts by itself |

The access-point password applies at once, with no restart.

![The bar at the top of Settings with one unsaved change: Reset · Apply](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-savebar.webp)

## Site

![Settings: the Site panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-site.webp)

Always shown.

| Field | What it does |
|---|---|
| **Site name** | The name of your home or building — **and the hub's own name with it.** See below. |
| **Location** | Where it is, for your reference. |

**This one field names the hub.** From firmware **v1.3.0** there is one name, not two, and it does three things
besides labelling your site: it is the name on the hub's own pages, the name the hub announces on your network,
and the name the hub gives when an AI assistant asks which hub it is talking to.

- **A hub with no name calls itself "RBgrid".** So does a hub set up before v1.3.0 whose name was left at the
  factory example *Default* — and so does one you save this field empty, because an empty field reaches the hub
  as *Default*. If two hubs on one network both answer as "RBgrid", this is why.
- **Renaming does not change the hub's address.** The `rbgrid-xxxx.local` name comes from the board's hardware
  address, not from this field, and so does the hub's own Wi-Fi name. Neither follows a rename.
- **It takes effect when you save, with no restart.** The announced name changes at once, and changing it back
  puts the old one back the same way.

Save with **Apply** in the saving bar; both apply at once. They're the same fields as **Name** and **Where it
is** in the [setup wizard](web-setup-wizard.md), which writes the same value.

Fields the hub reads only when it starts are listed under **Applies after a hub restart** and saved with **Save and restart**.

## Mains

![Settings: the Mains panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-mains.webp)

Shown when your hub supports a mains system setting.

| Field | What it does | When it applies |
|---|---|---|
| **Mains system** | **Single phase** or **Three phase**. "Not set — counted as single-phase" until you choose. An option the hub hasn't validated on hardware is marked "— not validated on hardware". | Saved as soon as you choose ("Mains system saved on the device."); applies at once. |
| **Nominal voltage, V** | Your mains nominal voltage, 90–480 V. 0 means not set: the hub uses its default. | **Save and restart** |
| **Nominal frequency, Hz** | Your mains nominal frequency, 45–65 Hz. 0 means not set. | **Save and restart** |

The line "Nominal: … V · … Hz" shows the values in use.

The panel also helps keep the points consistent:

- If no system is set but your points' phases suggest one, it says "The points' phases suggest: … Choose the system if that is right."
- If a point has a phase the chosen system doesn't allow, it lists those points. Change the phase on the point's page.

## Consumer groups

Shown when your hub supports consumer groups.

Groups gather points, for example "Ground floor" or "Workshop".

| Field | What it does |
|---|---|
| **Group n name** | The group's name. Required, up to 31 bytes (fewer characters for non-Latin letters). The helper shows how many points are in the group. |
| Delete icon | Removes the group. The app warns if the group still has points. |
| **Add group** | Adds a group, up to 16. |

Press **Save** (or **Cancel**). Changes apply at once. You add a point to a group on that point's page, in its **Group** field.

## Charging stations

![Settings: the Charging stations panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-charging.webp)

Shown when the hub carries charging settings of its own **and** at least one point has the **Charging station** role. A hub without those settings shows no panel even when stations are metered.

| Field | What it does | Default |
|---|---|---|
| **"Charging" threshold, W** | Above this power a station counts as charging. 0–100000 W. | 0 = 500 W |
| **Idle wait after session, min** | How long a station must stay below the threshold before the session counts as finished. 0–1440 min. | 0 = 30 min |
| **Charging price for the customer, per kWh** | The price per kWh used to count charging fees. 0–1000. | 0 = charging fees aren't counted |

Save with **Apply** in the saving bar; changes apply at once.

## Interface

![Settings: the Interface panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-interface.webp)

Always shown.

| Field | What it does | When it applies |
|---|---|---|
| **Interface language** | English, Russian, German, French, Italian, Spanish or Portuguese. English is built in; another language is downloaded once and kept on the hub, so it works without internet afterwards. "Not set — browser language" follows each browser's language. The language is stored in the hub: it's the same for everyone who opens it. If the hub doesn't store a language, the field is off and the browser's language is used. | At once, no restart. |
| **Number and date format** | How numbers and dates look: as the language, or a fixed format (ru-RU, en-GB, en-US, de-DE). Each option shows a sample. | At once, **this browser only**. |

The light/dark theme isn't in Settings: its switch is at the bottom of the left panel (on a phone, under **More**).

## Time

![Settings: the Time panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-time.webp)

Always shown. The time zone, the time servers (SNTP) and setting the hub's clock from your browser. The panel says: "NTP sync, the time source and the NTP server apply after a hub restart; the time zone applies at once." See [Time](web-time.md).

## Tariff and Points

![Settings: the Tariff card in Site, with «Open "Tariffs"» and «Open "Points"»](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-tariff.webp)

Always shown, in **Site**. Neither the tariff nor a point is set here: the card exists to say where they are
set and to take you there. The tariff plan, its zones and prices are on the **Tariffs** page — **Open
"Tariffs"**. Each point's name, role, phase, nominals and input limit are on that point's own page under
**Points** — **Open "Points"**. See [Tariffs](web-tariffs.md) and [Points](web-points.md).

## Telemetry

![Settings: the Telemetry panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-telemetry.webp)

Always shown. The live data stream the hub sends to the app.

| Field | What it does |
|---|---|
| **Stream profile** | **Lean**: realtime values only; energy and money are read on demand — less load on the hub. **Full**: every frame carries realtime values plus energy and money. Switches at once, no restart. The buttons are off if your hub doesn't support changing the profile. |
| **Apps connected now** | How many apps are receiving the live stream right now. Read-only. |
| **Technical details** → **Frame format** | The version of the live data frame. Read-only. |

## Hub-access warning

![The access warning: the hub's own Wi-Fi still on the setup password and no API token](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-hub-access-warning.webp)

On a hub with firmware v1.1.2 or later, a warning appears at the top of the connectivity panels (and on the Overview) while the hub is open to anyone nearby:

- the hub's own Wi-Fi still uses its setup password **and** no API token is set: anyone nearby can join it and change the hub;
- no API token is set: anyone who reaches the hub can change it;
- the hub's own Wi-Fi still uses its setup password: anyone nearby can join it.

The buttons **Access-point password** and **API token** take you to the panel that fixes it. **Hide** hides the warning for this browser session.

Without an API token, the hub doesn't tell the app whether its access point still has the setup password. So the warning stays until **both** are set: an API token and your own access-point password.

## Wi-Fi

![Settings: the Wi-Fi panel in Network & time](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-network.webp)

Always shown, and it is **one** card. Up to v1.2.x it was two, **Status** and **Connection**; from v1.3.0 the
two are one panel, and neither of those names appears on screen any more.

The top of the card shows the connection the hub has now, read-only. Until the hub has answered, each row
reads **—**.

| Row | What it shows |
|---|---|
| **Mode** | **connected to Wi-Fi**, **own access point**, or **Wi-Fi + own access point**. |
| **Network** | The Wi-Fi network the hub is on. |
| **Address** | The hub's IP address. |
| **Signal** | The signal in dBm with a word beside it — **good**, **fair** or **weak**. |

**Scan networks** is in the card's heading, on the right; while it is searching it reads **Scanning…**. What it
finds appears under **Join another network**, each network with its security and channel and a signal badge; one
that does not announce its name is marked **(hidden)**. Click a network and its name goes into **SSID**.

**Join another network** is a subheading, not a disclosure — it is always there, with **SSID** and **Password**
under it. Fill them in and press **Save and reboot**.

The app asks first: *"Save Wi-Fi network "<name>"? The device will reboot to apply it."* This button saves on
its own, apart from the section's **Cancel · Save** bar. The hub then restarts at once and joins the new
network; if it gets a new IP address there, connect to it again from the app's start screen.

The hub's own access point stays on after it joins your network, so you can always reach the hub at
`192.168.4.1` through it.

## Status lights

RBgrid hub boards carry **two status lights**, green and red, from firmware **v1.3.0**. They tell you what the
hub is doing without opening anything, which is what you want from a board sitting by the panel. An ESP32 hub
has no status lights.

You set how much they show in the app, under **Set up → Settings → Device**, in the **Status lights** panel
(the quick search finds it by "status lights", "LED" or "find this hub"). The panel appears only on a hub that
has the lights. You can also set it with `POST /api/v1/led`, or by asking an AI assistant — to an assistant it
is the hub setting *LED mode*.

The panel also says in words what each light is showing right now, and gives the red light's flash count, so
you do not have to count them yourself.

**Green shows what the hub is doing.**

| What you see | What it means |
|---|---|
| Both light briefly, then green stays on | The hub is starting. |
| Slow blink, about once a second | The hub is running its own setup access point and waiting for Wi-Fi settings. |
| Fast blink, about five times a second | It is connecting to Wi-Fi. |
| Two flashes, repeating | A pairing window is open — an AI assistant's code or a node pairing — and the hub is waiting for you. |
| Three flashes, repeating | The hub is preparing its statistics storage. |
| A short flash every three seconds | Normal operation. The flash comes from the running firmware, so if it stops, the hub has stopped. |

**Red counts out something that needs attention.** The hub repeats a group of flashes with a pause between
groups; count the flashes.

| Flashes | What it means |
|---|---|
| 1 | No module answers. |
| 2 | A module that was set up is missing. |
| 3 | The clock is not set yet. |
| 4 | The hub cannot store statistics. |
| 5 | The saved Wi-Fi has been out of reach for more than five minutes. |
| 6 | The MQTT broker has been out of reach for more than five minutes. |
| 7 | The hub restarted unexpectedly. |
| 8 | A firmware update was rolled back. |

Codes 7 and 8 report an event rather than a present fault, so they stay until you press **Acknowledge** in
the Status lights panel, or for 24 hours. Red off means nothing needs
attention. If two things apply at once, the lower code wins: a hub with no module answering shows **1**, even
if it also cannot store statistics.

**Code 4 in full.** Three things raise it, and the first is the common one: the statistics chip the hub had
been using has stopped answering; the hub's own statistics storage has failed; or the stored history is in a
format this firmware cannot read. In the first two cases the hub keeps statistics in memory only and the app
shows its warning. → [The statistics chip](web-points.md#the-statistics-chip)

**Both lights together** mean one of three things: they alternate quickly during a firmware update, both stay
on during a factory reset, and both blink fast together when you press **Find this hub** in the same panel, or ask
an AI assistant to identify it. It runs for **ten seconds** unless you ask for longer, and stops the moment
you cancel it.

### Turning them down

The lights have three modes, three buttons in a row: **All**, **Quiet** and **Off** (`full`, `quiet` and `off`
in the API). **Quiet** switches off only the normal-operation flash, so the hub stops winking at you across a
dark room but still reports everything else. **Off** goes further, and even then four things still show: a
firmware update, a factory reset, **Find this hub**, and "no module answers". A change applies at once, with no
restart.

## Hub access point

![Hub access point](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-hub-ap.webp)

Shown on hubs with firmware v1.1.2 or later. The hub runs its own Wi-Fi access point, named `rbgrid-<id>`. This panel sets its password.

| Field | What it does |
|---|---|
| **Network** … | The access point's name, with **your password** or **first-login password** (the setup password is still in use). The hub shows which only with the API token. |
| **New access-point password** | Your own password: 8–63 characters, Latin letters, digits and symbols only. |

- **Change password** sets it, after you confirm: "Change the hub's Wi-Fi password? Phones and laptops connected to the hub's own Wi-Fi drop off and need the new password." It applies at once, with no restart, and the hub stays on your home network. Changing it needs the API token on a hub that has one.
- **Back to the first-login password** returns to the setup password. Shown only once you've set your own.

The access point stays on all the time, so you can always reach the hub at `http://192.168.4.1`; there is no switch to turn it off or hide it. That is why it should carry a password of your own. The app never shows or makes up a password. Keep yours somewhere safe.

## Home Assistant

![Home Assistant + MQTT broker + what to pick in HA's Energy dashboard](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-home-assistant.webp)

Shown when your hub supports MQTT. The hub sends its measurements to an MQTT broker; Home Assistant finds the hub's sensors there by itself.

At the top, the panel shows whether the hub is connected to a broker ("The hub is connected to broker …"), or that it isn't ("The device isn't connected to an MQTT broker — HA won't see it."). With no broker saved, the panel says "No broker set — MQTT is off, so Home Assistant won't see the hub."

**MQTT broker**:

| Field | What it does |
|---|---|
| **Broker address** | The broker's IP address or host name, for example 192.168.1.100. No spaces, `/`, `@` or `:`. |
| **Port** | 1–65535. Default 1883. |
| **Login** | The broker user for the hub. |
| **Password** | That user's password. A password without a login isn't accepted. |

If the hub already has a login and password stored, it doesn't show them: type them again when you save, or the broker is saved without them.

Press **Save**. The hub connects to the new broker after a restart: press **Restart now**. With no broker saved, MQTT is off. There is no separate switch to turn MQTT off.

**Secure connection (TLS, mqtts).** A switch under the broker fields; the port is usually **8883**. With it on, the hub verifies the broker's certificate. From firmware **v1.1.8** it also says what came of it: *"Secure connection to the broker: certificate verified."*, or the reason it was refused — an expired certificate, one not valid yet, a host name that doesn't match, an unknown authority, *"Waiting for the clock…"*, or a TLS failure. The hub opens a TLS connection only once its clock is set, because an unset clock makes every certificate look not valid yet; a plain `mqtt://` broker is not delayed.

**Broker CA (for mqtts).** From **v1.1.8** this block takes the certificate of **your own** authority — *"For a broker with its own certificate authority, such as Mosquitto in Home Assistant: upload that authority's certificate (a .pem or .crt file, up to 8 KB). Without it the hub connects only to brokers with a public certificate."* With nothing uploaded the button reads **Upload CA certificate**; once one is stored, the block shows its subject, its issuer and the dates it is valid between, with **Replace** and **Remove** beside them. The uploaded CA **replaces** the public bundle and applies at the next restart.

![Settings → Integrations → Home Assistant: the MQTT broker on port 8883 with the secure-connection switch on, «certificate verified», and a stored broker CA with Replace and Remove](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-mqtt-ca.webp)

> ⚠️ **Upload the authority's certificate, never a key.** The hub refuses a file that holds a private key, isn't PEM, is over 8 KB, or isn't a CA certificate, and says which of those it was. **Remove the broker CA?** warns first: after a restart the hub trusts public authorities only, so a broker that depends on this CA stops connecting.

The states, the refusals and the API (`POST /api/system/mqtt-ca`): see [MQTT broker](hub-mqtt.md#your-own-broker-ca).

The panel also lists what to pick in Home Assistant's **Energy** dashboard:

| Energy dashboard entry | Sensor |
|---|---|
| Grid consumption | RBGrid Main · Energy In |
| Return to grid | RBGrid Main · Energy Out |
| Solar panels | RBGrid *your generation point* · Energy Out |
| Individual devices | RBGrid *point* · Energy In, for each point |

> ⚠️ **A point measured inside another needs one extra step in Home Assistant.** Adding both the sub-panel and a point inside it to **Individual devices** makes HA count the inner load twice. Either add only the level you want to see, or add both and set the outer one as the inner device's **upstream device** in HA's Energy dashboard, which is what stops the double count. (The hub's own figures are unaffected; this is about what you select in HA.) → [Points](web-points.md)
>
> On firmware **v1.1.8** the panel listed both plainly, without saying they overlap, so the trap was invisible until the figures looked wrong. From **v1.2.0** the panel names the relationship itself — a nested point is listed with **(upstream device: …)** after it, so you can see which entry to set as the upstream before you add anything.

![Settings → Integrations → Home Assistant, «Individual devices», with a nested point listed as «(upstream device: RBGrid Garage sub-panel)»](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-ha-devices.webp)

Topics, discovery and the command channel: see [MQTT broker](hub-mqtt.md).

## AI assistants

Always shown, in the **Integrations** section. A link card, like Tariff and Points: pairing an assistant with the hub, and
what it is allowed to do, are set on their own page, and the card's button opens it. See [AI
assistants](ai-assistants.md).

## Security

![Settings: the Security panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-security.webp)

Shown when your hub supports an API token. (The whole Access group, this panel and **Browser access**, is shown then.)

The **API token** is a password for changing the hub. The chip shows **set** or **not set**.

| Action | What it does |
|---|---|
| **Set token** + **Set** | Sets a token of your choice, 1–46 characters; use Latin letters and digits. From then on every change to the hub needs it ("Token set — writes now require it."). |
| **New token (change)** + **Change** | Replaces the token. The app asks first: "Change the API token? Current sessions will need to use the new token." |
| **Delete** | Removes the token, after you confirm: "Delete the API token? Writes will become open (no authorization)." Changes become open to anyone who reaches the hub. |

**Make changes from the browser you set the token in.** The app keeps the token in that browser, for that hub's address. In app version 1.3.9 another browser or phone can't take a token that already exists: it shows everything, and its changes are refused with "Admin token required." (some fields say only "Could not apply"). Clearing this browser's site data removes the token from it as well. A change from anywhere else goes through the hub's API, with the token in the request. → [The two tokens](hub-api-rest.md#the-two-tokens)

Keep the token with your passwords: if it is lost, the hub still shows everything, but no setting can be changed, factory reset included; write to [support](https://www.rbgrid.io/contact). → [FAQ: I forgot the token](web-faq.md)

On a hub with no token, every change is open — the factory reset too. AI assistants also need a token before they can be switched on.

## Browser access (CORS)

![Settings: Browser access (CORS), with the built-in origin row](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-cors.webp)

Shown with **Security**. Sets which other web pages may call the hub's API from a browser, for example your own dashboard on another address. If the hub doesn't let you read the policy, the panel says "Policy unavailable — an admin token is required or the device does not support this setting."

| Field | What it does |
|---|---|
| Status chip | **open to any site** or **allowed origins only**. |
| Built-in rows | On a v1.1.3 hub, the hub's own allowed sites are shown as fixed rows marked "always allowed — the RBgrid app at this address". You can't remove them, and they don't count toward your list. |
| **Allowed origins (n/max)** | Your own list of allowed addresses ("No origins of your own yet." when empty). The maximum comes from the hub. Remove one with its cross. |
| **App origin (https://…)** + **Add** | Adds an address: `http://` or `https://`, a host, and an optional port, for example `https://host:8443`. |
| **Add this origin** | Adds the address of the page you're using now. Shown when it isn't on the list, and not on the app served by the hub itself. |
| **Close access (list only)** / **Allow any website (not recommended)** | Allows only the built-in and listed addresses, or any site. For any site, the app asks "Allow any website?" → **Allow all**. |

Press **Save**. It applies at once, no restart ("Access policy saved (no restart needed)."). The app won't save a list that would lock out the page you're using.

From v1.1.3, a hub allows **only its own pages and the listed addresses** by default. The RBgrid app at `https://webapp.rbgrid.io` and `https://demo.rbgrid.io` is always allowed: these are the built-in rows. A hub that was set to allow any site before the update keeps that setting.

## Restore point

![Settings: the Restore point panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-restore-point.webp)

Always shown. A copy of the hub's settings, kept on the hub: settings, points, tariffs, time and modules. Tokens aren't included. There's one restore point; a new one replaces the previous.

| Item | What it does |
|---|---|
| Status | "No restore point." or "Saved … · files: n". |
| **Save restore point** | Saves a copy now. If one exists, the app asks before replacing it. |
| **Restore and restart** | Brings the saved copy back and restarts the hub, after you confirm. The hub is back in 20–30 seconds. |

Nothing is saved automatically, so save one before a big change. The restore point stays on the hub; it isn't a file you download.

## Hub firmware

![Settings: the Hub firmware panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-firmware.webp)

Shown when your hub supports firmware updates over the network.

The panel shows the hub's current version and build. To update:

1. **Choose a .bin file**: from the release, `main_release_s3.bin` for an ESP32-S3 hub (the Mini Hub is one) or `main_release.bin` for an ESP32 hub. The app checks the file first. It refuses a file that isn't a firmware image, one without a description, and firmware for another device or another chip ("This is another device's firmware, not the hub's"). If you pick the build that is already installed, it says "This build is already installed. No need to update."; **Install** is still offered.
2. **Install**, after you confirm. A progress bar shows the upload.
3. The hub restarts by itself. The app waits for it (up to about three minutes) and then confirms the new firmware started.

If the new firmware doesn't start, the hub goes back to the previous one, and the app tells you so.

For about a minute after an update the hub is still confirming the image it has just installed, and it refuses a second update in that window: the panel shows "Failed: The hub is still confirming the firmware installed less than a minute ago. Try again in about a minute." That is the only thing wrong — wait a minute and install again. (Firmware **v1.1.6** with the matching app package; on **v1.1.5 and earlier** the attempt failed with a generic error instead.)

Wi-Fi, settings, points, tariff, tokens, history and the installed web app are kept. The modules keep counting during the update. Afterwards, install the release's matching `rbgrid-ui_<version>.zip`.

> ⚠️ **Give the hub a minute before you restart it.** For about a minute after an update the new firmware is still unconfirmed, and a restart inside that minute — by hand or by pulling the power — rolls the hub back to the firmware it had before. Wait until the app confirms the new version.

## Setup wizard

Always shown, in the **Device** section. A link card: the wizard walks a new hub through the connection, the site and time,
the sensors, the tariff and the integrations, and the card's button opens it. You can run it at any time, not
only on a new hub. See [First setup: the wizard](web-setup-wizard.md).

## Administration

![Settings: the Administration panel](https://www.rbgrid.io/assets/img/webapp-docs/wa-settings-admin.webp)

Always shown.

**Reboot device** restarts the hub, after you confirm.

**Factory reset** is shown on hubs with firmware v1.1.2 or later. It returns the hub to its first start: the settings, points, tariff, Wi-Fi, tokens and the access-point password are erased. **Also erase the measurement history** is ticked by default; untick it to keep the history. The hub then restarts with its own access point, as on first boot, and the app loses its connection to it.

## Troubleshooting

**A change didn't take effect**
- Check whether it needs a restart (see *What needs a restart*), and use **Save and restart** or **Restart now**.

**"Admin token required."**
- An API token is set on the hub. Enter it in **Security**.

**The app can't reach the hub after a change**
- If you changed the Wi-Fi network, the hub may now have another address. Join its own access point, `rbgrid-<id>`, and read its address off the **Wi-Fi** card.

**Settings went wrong after an experiment**
- If you saved a restore point earlier, use **Restore and restart**. Save one before the next experiment.
- To start from scratch, use **Administration → Factory reset**.

**I cannot tell whether the hub is running at all**
- Look at the board, if it is an ESP32-S3. The green light's short flash every few seconds comes from the running firmware, so if
  that flash has stopped, the hub has stopped — unless its lights are set to **quiet** or **off**, which hide
  exactly that flash and nothing else.
- A red light counts out what needs attention; the codes are in *Status lights* above.

