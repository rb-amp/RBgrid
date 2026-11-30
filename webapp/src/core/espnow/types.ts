/**
 * ESP-NOW topology types — the hub's wireless remote metering nodes. Shape confirmed by
 * root 2026-06-23 (GET /api/v1/espnow, BARE). The hub is the Thing; each node is a
 * group member; a node's channels are its metering units.
 * fw 1.1.7 contract: hub repo documents/api/ESPNOW_API.md (root espnow-nodes-ui). Fields marked
 * planned there are optional here and shown only when a hub sends them.
 */

export interface EspnowNodeSync {
  resid_sd_us: number;
  skew_ppm: number;
  /** Lost beacons over the last ≥ 60 s (fw e163afd). Absent until the first window completes. */
  loss_pct?: number;
  fits: number;
}

export interface EspnowNodeChannel {
  ch: number;
  ct_code: number;
  /** Bound unit id, e.g. "0x6A00". */
  unit_id: string;
  present: boolean;
  /** planned (F3/F5): the channel measures; absent = on. */
  enabled?: boolean;
}

/** planned (F3/F5) `configure` body: the node takes it on its next contact and confirms. Channels
 *  only — the period is fixed at 900 s (the hub rolls node periods up as 15-min quarters; root
 *  espnow-test-scenarios Q1). ct_code is `enums.ct_model` (Q2). */
export interface EspnowNodeConfig {
  channels: { ch: number; enabled: boolean; ct_code: number }[];
}

export interface EspnowNode {
  /** "AA:BB:CC:DD:EE:FF". */
  mac: string;
  online: boolean;
  disabled: boolean;
  /** Seconds since last seen; -1 or absent = not heard since the hub started. */
  last_seen_s?: number;
  /** Only for a node heard since the hub started (root espnow-panel-bench, 07.11). */
  sync?: EspnowNodeSync;
  channels?: EspnowNodeChannel[];
  // planned (F3/F5) — shown when present
  fw?: string;
  rssi_dbm?: number;
  held_frames?: number;
  period_s?: number;
  /** none = never configured (ESPNOW_API.md aeacb18). */
  config_state?: 'none' | 'applied' | 'pending' | 'failed';
  /** The channel settings the hub holds for the node (from its CONFIG_ACK); preferred over channels[]. */
  config?: { ch: number; enabled?: boolean; ct_code?: number }[];
  /** Node 2 and later (fw 1.3.1): the node's firmware version, e.g. "2.0-dev.11" — only such a node updates over the air. */
  version?: string;
  /** Node 2 and later: the chip, e.g. "esp32s3" — picks the node image in the release manifest. */
  chip?: string;
}

/** fw 1.3.1: the node firmware transfer. Kept after it ends; a new run = a non-final state or a changed record. */
export type NodeOtaState = 'downloading' | 'offer' | 'sending' | 'verifying' | 'restarting' | 'confirmed' | 'failed';
export interface NodeOtaStatus {
  mac: string;
  state: NodeOtaState | string;
  size?: number;
  received?: number;
  sent?: number;
  resends?: number;
  elapsed_s?: number;
  node_version?: string;
  message?: string;
}

/** fw 1.3.1: a module found on a node's bus. */
export interface NodeModuleDevice {
  addr: number;
  addr_hex: string;
  kind: 'rbamp_basic' | 'rbamp_std' | 'other' | string;
  inputs?: number;
}
/** fw 1.3.1: the last bus operation on a node (scan / address). */
export interface NodeModuleStatus {
  mac: string;
  op: 'scan' | 'address' | string;
  state: 'waiting' | 'done' | 'no answer' | string;
  ok?: boolean;
  message?: string;
  devices?: NodeModuleDevice[];
}

/** auto = the radio starts by itself once a node is registered (fw 1.1.7). */
export type EspnowEnabled = 'auto' | 'on' | 'off';

/** GET /api/v1/espnow — hub status + nodes. */
export interface EspnowStatus {
  running: boolean;
  channel: number;
  pairing_open: boolean;
  paired_count: number;
  // fw 1.1.7 — absent on older hubs
  enabled?: EspnowEnabled;
  /** false: this image can't run ESP-NOW. Absent: a hub before 1.1.7. */
  keys?: boolean;
  max_nodes?: number;
  max_channels_per_node?: number;
  pairing_left_s?: number;
  periods_recv?: number;
  periods_injected?: number;
  periods_dropped?: number;
  periods_dup?: number;
  /** fw 1.1.8: ms since the hub's node-data task last ran; -1 = the task isn't running (nodes' data isn't taken in). */
  inject_age_ms?: number;
  beacons_sent: number;
  rt_recv: number;
  stats_recv: number;
  nodes: EspnowNode[];
  /** fw 1.3.1: the last node firmware transfer. */
  node_ota?: NodeOtaStatus;
  /** fw 1.3.1: the last bus operation on a node. */
  node_module?: NodeModuleStatus;
  /** fw 1.3.1: the release's node manifest as the hub read it (`ota_check`). */
  node_latest?: NodeLatestStatus;
}

/** fw 1.3.1: what `ota_check` found — the newest node images of the latest release. */
export interface NodeLatestStatus {
  state: 'checking' | 'ok' | 'failed' | string;
  manifest_url?: string;
  message?: string;
  /** unix seconds */
  checked?: number;
  images?: { chip: string; version: string; url?: string; sha256?: string; summary?: string }[];
}

export type EspnowAction = 'pair' | 'pair_cancel' | 'hub_on' | 'hub_off' | 'add' | 'remove' | 'disable' | 'enable' | 'latch' | 'configure' | 'ota' | 'module' | 'ota_check';

export interface EspnowActionParams {
  mac?: string;
  /** pair: how long to keep the pairing window open. */
  seconds?: number;
  /** add: channel definitions. */
  channels?: { ch: number; ct_code: number }[];
  /** configure (planned F3/F5). */
  config?: EspnowNodeConfig;
  /** ota (fw 1.3.1): the hub downloads the node image itself. */
  url?: string;
  /** ota: 64 hex, optional. */
  sha256?: string;
  /** ota (fw 1.3.1): take the url and sha256 from the hub's `node_latest` entry for the node's chip. */
  latest?: boolean;
  /** ota: "hub" turns the node board into a hub (not offered in the app). */
  role?: 'hub';
  /** module (fw 1.3.1): a bus scan, or an address change from → to (0x08–0x77). */
  op?: 'scan' | 'address';
  from?: number | string;
  to?: number | string;
}


/** A restart is needed only where the reply says `reboot_to_register:true` (fw 1.1.7 F2: pairing and
 *  `add` register a node's points at once, with history). */

/** Error codes of `{ok:false, error, message}` (HTTP 400/409/503, or the MQTT ack's reply). */
export type EspnowErrorCode = 'BAD_REQUEST' | 'NOT_FOUND' | 'PERIOD_UNSUPPORTED' | 'ESPNOW_DISABLED' | 'ESPNOW_OFF' | 'ESPNOW_START_FAILED' | 'REGISTRY' | 'BUSY' | 'NO_LATEST';

export interface EspnowActionResult {
  ok: boolean;
  error?: EspnowErrorCode | string;
  message?: string;
  running?: boolean;
  enabled?: EspnowEnabled | boolean;
  pairing_open_s?: number;
  paired?: number;
  config_state?: 'none' | 'applied' | 'pending' | 'failed';
  cfg_seq?: number;
  removed_units?: number;
  latched?: boolean;
  reboot_to_register?: boolean;
  /** ota / module (fw 1.3.1): "downloading" / "sent". */
  state?: string;
  /** module address (fw 1.3.1): the node restarts to take its modules (offline for a few seconds). */
  node_restarting?: boolean;
  /** ota upload: the hub's transfer record (409 = not started, see its message). */
  node_ota?: NodeOtaStatus;
}
