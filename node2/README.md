# RBgrid Node 2

Firmware for a remote metering node. The node reads rbAmp metering modules and sends their data to an RBgrid hub over ESP-NOW. It needs no Wi-Fi network of its own and no channel setting.

Node firmware 2.0. Works with RBgrid hub firmware 1.3.1 or later (standalone or ESPHome). Node 1.5 for ESP32 boards is in the `node/` folder.

## Hardware

- **ESP32-S3** with **16 MB flash** (N16R8): the RBgrid hub board, or an ESP32-S3 DevKitC-1. The node uses the hub's partition table, so one board can be a hub or a node.
- **rbAmp modules** on I2C, at addresses `0x50` to `0x57`: up to eight modules, BASIC or STD, one- or multi-channel (UI1, UI3, UI7, U3I3). The node finds the ones present at start, and a module plugged in later at a new address within ten seconds.
- **I2C pins:** SDA = GPIO 8, SCL = GPIO 9 (the hub board's bus 0).
- The node must be within ESP-NOW range of the hub.

## Build

ESP-IDF 5.5.1.

```
idf.py -B build_node2_s3 -D SDKCONFIG_DEFAULTS=sdkconfig.node2_s3.defaults build
```

The rbAmp library is fetched at build time; `dependencies.lock` pins its version.

No key file is needed. The node gets its key from the hub when you pair it. `espnow_keys.example.h` is only for development builds that pair with a pre-shared key; release hubs don't accept that.

## Flash

The first install is over USB, with all four files (from `build_node2_s3/`):

```
esptool.py --chip esp32s3 -p <PORT> -b 921600 write_flash 0x0 bootloader/bootloader.bin 0x10000 partition_table/partition-table.bin 0x17000 ota_data_initial.bin 0x20000 rbgrid_node.bin
```

After that the node updates from the hub, over ESP-NOW: in the web app on the node's card (*Update firmware*), in Home Assistant, or with the hub's `ota` action. A new image that does not start rolls back to the previous one by itself.

## Pair with the hub

1. In the RBgrid app, open **Points → Nodes** and press **Pair**. The pairing window stays open for the time you choose (10–600 s).
2. Power up the node, or reset it.
3. The node finds the hub's channel, and the two exchange keys. The node appears in the list, and its points appear at once.

The key is kept on the node. After a restart it reconnects without pairing again. A paired node that hears no reply for about 2½ minutes starts asking to pair by itself (the hub removed it, or it was moved to another hub).

## What the node does

- Follows the hub's channel. If the router moves the hub to another channel, the node finds it again.
- Keeps its clock in step with the hub and closes a period every 15 minutes, on the hub's 15-minute boundaries.
- Sends live readings, and one record per 15-minute period with the energy from the modules.
- While the hub is out of reach, it keeps closing 15-minute periods on time and keeps them in its flash until the hub confirms them. They are sent when the link is back.
- Reports up to 16 inputs: the modules in address order, every channel of each module.
- Keeps each module by its rbAmp UID: a module moved to another address keeps its inputs, so its points and history on the hub stay.
- Tells the hub which inputs it has after each start; a module added to the node brings its points by itself.
- Scans its I2C bus and changes a module's address when the hub asks (*Modules* on the node's card).
- Takes its settings from the hub: each input on or off, and the clamp model. Switch off the inputs that have no clamp.

## Development builds

`rbgrid_node_main.c` also has development variants (`RBN_ROLE_MASTER`, `RBN_FREERUN`, `RBN_OUTPUT_NODE`). They are not part of the release and are not supported.

## Licence

PolyForm Noncommercial License 1.0.0 (see `LICENSE`). Commercial use needs a separate licence (see `COMMERCIAL.md`). Third-party components: see `NOTICE`.
