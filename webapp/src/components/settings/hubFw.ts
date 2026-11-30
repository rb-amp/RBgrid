/**
 * Hub firmware image checks before an OTA upload — read from the .bin itself (ESP-IDF app image):
 * byte 0 = 0xE9, chip id at offset 12, esp_app_desc_t at offset 32 (magic 0xABCD5432) with
 * version @48, project_name @80, time @112, date @128, idf_ver @144 (32/32/16/16/32 bytes).
 * The hub reports the same fields in GET /api/system/version, so the app shows what is installed
 * vs what is about to be, and refuses another project or chip before anything is sent.
 */
export interface AppImage {
  chipId: number;
  version: string;
  project: string;
  /** «Oct 18 2026 08:14:20», the same shape as the hub's build_date. */
  built: string;
  idf: string;
}
export type ImageProblem = 'notImage' | 'noDesc' | 'project' | 'chip' | 'nodeImage' | 'notNode' | 'esphomeImage' | 'notEsphome' | 'esphomeOld';

/** The RBgrid node firmware's esp_app_desc.project_name (root switch-hub-to-node, fw 1.3.1). */
export const NODE_PROJECT = 'rbgrid_node';

/** RBgrid for ESPHome 1.3.1+ carries this tag (the standalone hub's flash layout); the hub takes `X-FW-Role: esphome`
 *  only with it (fw 1.3.1, rbwebserver_ota.c). Older ESPHome images use another layout and are refused. */
export const ESPHOME_LAYOUT_TAG = 'RBGRID-ESPHOME-LAYOUT:standalone-v1';

/** The image carries the ESPHome layout tag anywhere in its bytes (the hub searches the whole image the same way). */
export function hasEsphomeTag(buf: ArrayBuffer): boolean {
  const b = new Uint8Array(buf);
  const tag = Array.from(ESPHOME_LAYOUT_TAG, (c) => c.charCodeAt(0));
  const last = b.length - tag.length;
  for (let i = b.indexOf(tag[0]); i >= 0 && i <= last; i = b.indexOf(tag[0], i + 1)) {
    let j = 1;
    while (j < tag.length && b[i + j] === tag[j]) j++;
    if (j === tag.length) return true;
  }
  return false;
}

const str = (b: Uint8Array, off: number, len: number) => {
  let end = off;
  while (end < off + len && end < b.length && b[end] !== 0) end++;
  return String.fromCharCode(...Array.from(b.subarray(off, end)));
};

export function parseAppImage(buf: ArrayBuffer): AppImage | ImageProblem {
  const b = new Uint8Array(buf);
  if (b.length < 176 || b[0] !== 0xe9) return 'notImage';
  const dv = new DataView(buf);
  if (dv.getUint32(32, true) !== 0xabcd5432) return 'noDesc';
  return {
    chipId: dv.getUint16(12, true),
    version: str(b, 48, 32),
    project: str(b, 80, 32),
    built: `${str(b, 128, 16)} ${str(b, 112, 16)}`.trim(),
    idf: str(b, 144, 32),
  };
}

/** ESP-IDF chip ids by the hub's IDF target (schema `idf_target`: "esp32", "esp32s3"…); unknown → not checked.
 *  Never fed from schema `hw_profile`: the firmware reports "esp32-wrover-psram" on every board, S3 included
 *  (30.11: the app refused S3 files on an S3 hub and hid «Turn this hub into a node» there). */
const CHIP_BY_PROFILE: [string, number][] = [['esp32s3', 9], ['esp32s2', 2], ['esp32c3', 5], ['esp32c6', 13], ['esp32', 0]];
export function chipOfProfile(target: string | null | undefined): number | null {
  const p = (target ?? '').toLowerCase().replace(/-/g, '');
  return CHIP_BY_PROFILE.find(([k]) => p.startsWith(k))?.[1] ?? null;
}

/** Why this image must not go to this hub (null = fine). */
export function imageProblem(img: AppImage, hub: { project?: string; target?: string | null }, esphome = false): ImageProblem | null {
  // The node firmware in the ordinary update: point to the switch-to-node step (the hub refuses it, NODE_IMAGE).
  if (img.project === NODE_PROJECT && hub.project !== NODE_PROJECT) return 'nodeImage';
  // RBgrid for ESPHome in the ordinary update: point to the switch-to-ESPHome step (the hub refuses it, OTHER_PROJECT).
  if (hub.project && img.project && img.project !== hub.project) return esphome ? 'esphomeImage' : 'project';
  const chip = chipOfProfile(hub.target);
  if (chip != null && img.chipId !== chip) return 'chip';
  return null;
}

/** Why this image can't turn this hub into a node (null = fine): it must be the node firmware for the hub's chip. */
export function nodeImageProblem(img: AppImage, target: string | null | undefined): ImageProblem | null {
  if (img.project !== NODE_PROJECT) return 'notNode';
  const chip = chipOfProfile(target);
  if (chip != null && img.chipId !== chip) return 'chip';
  return null;
}

/** Why this image can't move this hub to ESPHome (null = fine), the hub's own checks in the same order:
 *  another project than the hub's and not the node firmware, the 1.3.1 layout tag, the hub's chip. */
export function esphomeImageProblem(img: AppImage, esphome: boolean, hub: { project?: string; target?: string | null }): ImageProblem | null {
  if (img.project === NODE_PROJECT || (hub.project && img.project === hub.project)) return 'notEsphome';
  if (!esphome) return 'esphomeOld';
  const chip = chipOfProfile(hub.target);
  if (chip != null && img.chipId !== chip) return 'chip';
  return null;
}

const fwNum = (version: string | undefined): number | null => {
  const v = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '');
  return v ? Number(v[1]) * 1e6 + Number(v[2]) * 1e3 + Number(v[3]) : null;
};

/** The hub → ESPHome switch: hub fw 1.3.1+ (X-FW-Role: esphome), both chips. 'old' = the hub's firmware can't. */
export function esphomeSwitchBlocked(version: string | undefined): 'old' | null {
  const n = fwNum(version);
  return n == null || n < 1_003_001 ? 'old' : null;
}

/** The hub → node switch: hub fw 1.3.1+ (X-FW-Role) on an ESP32-S3 (the node firmware exists for the S3 only).
 *  'old' = the hub's firmware can't, 'chip' = not an S3 hub, null = can. */
export function nodeSwitchBlocked(target: string | null | undefined, version: string | undefined): 'old' | 'chip' | null {
  if (esphomeSwitchBlocked(version)) return 'old';
  // Only a hub known to be another chip is told so; an unknown chip shows the step and the hub decides
  // (fw 1.3.1 refuses a node file for another chip with WRONG_CHIP before writing).
  const chip = chipOfProfile(target);
  return chip == null || chip === 9 ? null : 'chip';
}

/** The hub already runs exactly this build (same version, build date/time, IDF). */
export const sameBuild = (img: AppImage, hub: { version?: string; build_date?: string; idf?: string }): boolean =>
  !!hub.build_date && img.version === hub.version && img.built === hub.build_date && (!hub.idf || img.idf === hub.idf);

/** What the hub's event log says about the new image after it came back. */
export function otaVerdict(messages: string[]): 'confirmed' | 'rolledBack' | null {
  if (messages.some((m) => /ROLLED BACK/i.test(m))) return 'rolledBack';
  if (messages.some((m) => /new image confirmed valid/i.test(m))) return 'confirmed';
  return null;
}
