# Opening the app

There are two ways to open the RBgrid web app. Both are the same app, and in both your data goes **straight from your browser to your hub** on your home network.

- **From your hub:** open the hub's address. The app is on the hub already: a Mini Hub arrives with it, and the release's install set puts it on a board of your own.
- **At [webapp.rbgrid.io](https://webapp.rbgrid.io/):** you open our page and connect it to your hub's address.

You can use both and switch at any time: settings, points and history are on the hub, not in the app.

![The Overview on a new hub: the card «Left to set up», with «Step-by-step wizard» on it](https://www.rbgrid.io/assets/img/webapp-docs/wa-open-overview-first.webp)

## Which one to use

| | From your hub | At webapp.rbgrid.io |
|---|---|---|
| **Install** | None: the app is on the hub. You update it with a new release. | None. |
| **App version** | The version on the hub. | Always the latest. |
| **Internet** | Not needed: the app works on your home Wi-Fi alone; even its fonts are on the hub. | Needed to load the page. |
| **Where your data goes** | From the browser straight to the hub. | From the browser straight to the hub. It doesn't pass through our servers. |
| **Browsers** | Any current browser. | Checked in Chrome and Edge. The browser asks once to allow access to devices on your local network. |
| **Where you can use it** | On a phone or computer on the same network as the hub. | On a device on the same network as the hub; checked on a computer. |

Neither way gives you access from outside your home. For that, use your own VPN into your home network. If you run Home Assistant, its own remote access shows the hub's data from MQTT, but not the RBgrid app.

## Open the app from your hub

On a phone or computer on your home Wi-Fi, open the hub's address:

- by name, `http://rbgrid-xxxx.local/`, with the four characters of the hub's own Wi-Fi name — some Android phones don't open it;
- or by number, `http://192.168.1.50/` for example: the address the hub shows at `http://192.168.4.1/wifi` on its own Wi-Fi, and that your router lists. → [Quick start, step 3](web-quick-start.md#3-put-the-hub-on-your-wi-fi)

The app opens on the **Overview** of that hub. On a hub that isn't set up yet, the Overview carries the card **Left to set up**, and its **Step-by-step wizard** button opens the [setup wizard](web-setup-wizard.md).

If the hub's address shows only a minimal page from the firmware, the app isn't on that hub: install it as described in [Update the app on your hub](#update-the-app-on-your-hub), or use webapp.rbgrid.io meanwhile. The hub's API works either way.

## Open the app at webapp.rbgrid.io

1. On a computer on the **same network as the hub**, open `https://webapp.rbgrid.io` in Chrome or Edge.
2. On the connect screen, enter the hub's address in **Device IP or URL**, for example `192.168.1.50`, and choose **Connect**.
3. The browser asks whether this site may access devices on your local network. **Allow** it. It asks only once.

![webapp.rbgrid.io: the connect screen — the hub's IP, Connect, or the demo](https://www.rbgrid.io/assets/img/webapp-docs/wa-open-connect.webp)

The browser remembers the last address, so next time the app opens on your hub.

If you said no, or the app says *No hub answers at this address*, allow it in the browser's site settings (**Local network access**) and connect again. Check the address too: it's the hub's address on your home network, not `192.168.4.1`.

From hub firmware v1.1.3, the hub always accepts the RBgrid app at `https://webapp.rbgrid.io` and `https://demo.rbgrid.io`; there's nothing to set. A hub on v1.1.2 or older accepts any site, unless you limited it in **Settings → Security → Browser access (CORS)**: then add `https://webapp.rbgrid.io` there. → [Settings: Browser access](web-settings.md#browser-access-cors)

## Update the app on your hub

The app is updated separately from the firmware. A firmware update over the air keeps the app that is on the hub, and installing an app doesn't change the firmware. After a firmware update, put the app from the same release on the hub.

The app comes as a separate package with each release, `rbgrid-ui_<version>.zip`: a `kit/` folder and a `ui-manifest.json` file. It goes onto the hub over the hub's API: upload each file of `kit/`, then commit the manifest. The commands are in [Build & flash](https://www.rbgrid.io/source/build#install-the-web-app) and in the release notes. There's no button for it in the app.

- If you've set an API token, send it with each call.
- The swap is atomic: the hub switches to the new app only after the whole package has arrived and been checked.

Until the new app is on the hub, webapp.rbgrid.io already runs the latest one against the same hub.

### Install the app on your hub

The same commands put the app on a hub that has none, for example a board you flashed with the firmware alone.

## Security

The app talks to the hub over plain HTTP on your home network, in both ways. Changes to the hub are protected once you set an **API token** (Settings → Security). On hub firmware v1.1.2 and later, the app warns you while there's no token or the hub's own Wi-Fi still has its setup password; the warning goes away when both are done.

The hub answers browser requests only from its own pages and from the RBgrid app. Other websites can't use your hub from a visitor's browser unless you add them in **Settings → Security → Browser access (CORS)**.

## Getting around the app

From firmware **v1.3.0** the left-hand menu comes in three parts:

| Part | What is in it |
|---|---|
| **Look** | Overview · History · Economics |
| **Watch** | Events, carrying the number of active ones |
| **Set up** | Points · Tariffs & prices · Settings, and AI assistants on a hub that offers them |

**Setup wizard** is in the menu while the hub is still unset; afterwards you start it from the
**Step-by-step wizard** button on the Overview's **Left to set up** card. Prices are no longer a menu item of their own: they are the **Dynamic prices** tab of
**Tariffs & prices**.

On a phone the bottom bar carries **Overview · Economics · History · Points · More**, and events are the bell
with a number in the header.

### Finding things by typing

**Ctrl K** (**⌘K** on a Mac) opens a search box — it is the **Find…** field at the top of the menu, and the
search icon on a phone. A touch screen shows no "Ctrl K" label; the icon is the way in.

It searches:

- **pages**;
- **your points**, by their name and by their role;
- **settings panels** — and the answer names the section the setting lives in, so you learn where it is as
  well as getting there.

Type in your own language: the search understands words in the app's other languages, not only English.

This is part of the app, so it works with any hub. Things that only newer firmware has — the AI assistants
page, the status lights — show up in the search only on a hub that offers them.

## Several hubs

In the sidebar, choose **Switch**. Enter the other hub's address (**Device IP or URL**) and **Connect**. **Open demo mode** shows the app with sample data instead.

- At webapp.rbgrid.io, you can connect to any of your hubs this way, with nothing to set on them.
- In the app served by one hub, the other hub must accept the first hub's address. Hubs on v1.1.3 and later accept only listed sites, so add `http://<first hub's address>` in **Settings → Security → Browser access (CORS)** on the other hub.

## Try it without a hub

[demo.rbgrid.io](https://demo.rbgrid.io/) runs the same app with built-in sample homes. It isn't connected to any hub.
