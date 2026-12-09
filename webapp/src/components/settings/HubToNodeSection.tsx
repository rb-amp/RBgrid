/**
 * Role switches on the hub firmware panel (hub fw 1.3.1): the same POST /api/system/ota with `X-FW-Role`.
 *  - «Turn this hub into a node» (root switch-hub-to-node, ESP32-S3 only): `node` + the RBgrid node firmware
 *    (project rbgrid_node, the hub's chip). The board restarts as a node; pair it on the parent hub within 2 minutes,
 *    or it returns to this hub firmware by itself.
 *  - «Move this hub to ESPHome» (root switch-to-esphome-step, both chips): `esphome` + RBgrid for ESPHome 1.3.1+
 *    (`.ota.bin`, carries the layout tag). The hub keeps its data and comes back as an ESPHome device in Home Assistant.
 * In both cases this page stops answering after the upload, so nothing here waits for the hub to come back: the
 * after-screen says where it went.
 * The hub's 200 can be lost: it answers, waits 1 s and restarts, and a reply segment lost on Wi-Fi is never resent (C14,
 * 30.11: ESPHome came up 45 s after the upload, and the request was still open). So once the whole file is sent, a hub
 * that stops answering for GONE_MS while the request is still open counts as switched. A refusal (400) comes back
 * before any restart and still shows as one.
 */
import React, { useRef, useState } from 'react';
import { Alert, Box, Button, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { useDeviceSession } from '../../core';
import { getApiClient } from '../../services/api';
import { t } from '../../i18n';
import { useConfirm } from '../common/ConfirmDialog';
import { sha256Hex } from '../devices/moduleFw';
import { AppImage, ImageProblem, esphomeImageProblem, esphomeSwitchBlocked, hasEsphomeTag, nodeImageProblem, nodeSwitchBlocked, parseAppImage } from './hubFw';

const HUB_FILE_CODES: Record<string, string> = { WRONG_CHIP: 'hubFw.problem_chip', NOT_OTA_IMAGE: 'hubFw.problem_noDesc' };
const HUB_OTA_CODES = ['NODE_IMAGE', 'NOT_NODE_IMAGE', 'NOT_ESPHOME_IMAGE', 'ESPHOME_TOO_OLD', 'BAD_ROLE', 'OTHER_PROJECT', 'IMAGE_NOT_CONFIRMED'];

/** The words for a refused hub upload (fw 1.1.6 + 1.3.1 error codes), else the hub's own message. */
export function hubOtaFailText(e: unknown): string {
  const r = (e as { response?: { status?: number; data?: { message?: string; error_code?: string } } })?.response;
  if (r?.status === 401 || r?.status === 403) return t('common.adminTokenRequired');
  const code = r?.data?.error_code;
  if (code && HUB_OTA_CODES.includes(code)) return t(`hubFw.err_${code}`);
  // Firmware 1.3.1's own file checks, in the words the app uses when it catches the same file itself.
  if (code && HUB_FILE_CODES[code]) return t(HUB_FILE_CODES[code]);
  return String(r?.data?.message ?? (e as Error)?.message ?? e);
}

let GONE_MS = 30_000;
let POLL_MS = 3_000;
/** Tests only: shorter waits. */
export function setGoneTimingForTests(gone: number, poll: number): void { GONE_MS = gone; POLL_MS = poll; }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hubAnswers = () => getApiClient().getHubVersion({ timeout: 2500 } as never).then(() => true, () => false);

/** Resolves once the hub has not answered for GONE_MS after the file was sent; never while `open()` is false. */
async function hubGoneAfterSend(sent: () => boolean, open: () => boolean): Promise<void> {
  while (open() && !sent()) await sleep(500);
  let since = Date.now();
  while (open()) {
    await sleep(POLL_MS);
    if (!open()) break;
    if (await hubAnswers()) since = Date.now();
    else if (Date.now() - since >= GONE_MS) return;
  }
  return new Promise(() => undefined);   // the upload settled first: its result decides
}

type Role = 'node' | 'esphome';
interface RoleSpec {
  /** i18n key prefix: hubFw.<p>Title / Intro / Pick / Start / ConfirmTitle / ConfirmBody / Done, plus `after` lines. */
  p: Role;
  /** Lines of the after-screen below «<p>Done». */
  after: string[];
  blocked: (hw: string | null | undefined, version: string | undefined) => 'old' | 'chip' | null;
  problem: (img: AppImage, buf: ArrayBuffer, hub: { project?: string; target?: string | null }) => ImageProblem | null;
}
const SPECS: Record<Role, RoleSpec> = {
  node: {
    p: 'node',
    after: ['nodeNext', 'nodeFallback', 'nodeBackToHub'],
    blocked: nodeSwitchBlocked,
    problem: (img, _buf, hub) => nodeImageProblem(img, hub.target),
  },
  esphome: {
    p: 'esphome',
    after: ['esphomeNext', 'esphomeFallback', 'esphomeBack'],
    blocked: (_hw, version) => esphomeSwitchBlocked(version),
    problem: (img, buf, hub) => esphomeImageProblem(img, hasEsphomeTag(buf), hub),
  },
};

interface Props {
  target: string | null | undefined; version: string | undefined; project?: string; busy: boolean;
  /** Where the hub keeps its history (`stats_media`): 'external' = the statistics chip, 'internal' = the board's own
   *  flash, which node 2.0 reuses for its unsent periods (root 03.12: the history there is overwritten). */
  statsMedia?: string | null;
}
/** The sentence about the hub's history in the hub → node confirm: kept on the chip, overwritten without it. */
const nodeHistoryKey = (media: string | null | undefined): string =>
  media === 'external' ? 'hubFw.nodeHistoryChip' : media === 'internal' ? 'hubFw.nodeHistoryInternal' : 'hubFw.nodeHistoryUnknown';

const HubRoleSection: React.FC<Props & { role: Role }> = ({ role, target, version, project, busy, statsMedia }) => {
  const spec = SPECS[role];
  const k = (s: string) => `hubFw.${spec.p}${s}`;
  const session = useDeviceSession();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; buf: ArrayBuffer; img: AppImage | null; problem: string | null } | null>(null);
  const [stage, setStage] = useState<'idle' | 'uploading' | 'writing' | 'done' | 'error'>('idle');
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');

  const blocked = spec.blocked(target, version);
  if (blocked === 'old') return null;

  const pick = async (f: File | undefined) => {
    setErr(''); setStage('idle');
    if (!f) return;
    const buf = await f.arrayBuffer();
    const parsed = parseAppImage(buf);
    if (typeof parsed === 'string') { setFile({ name: f.name, buf, img: null, problem: parsed }); return; }
    setFile({ name: f.name, buf, img: parsed, problem: spec.problem(parsed, buf, { project, target }) });
  };

  const run = async () => {
    if (!file?.img || file.problem) return;
    const body = role === 'node' ? `${t(k('ConfirmBody'))} ${t(nodeHistoryKey(statsMedia))}` : t(k('ConfirmBody'));
    if (!(await confirm({ title: t(k('ConfirmTitle')), body, confirmLabel: t(k('Start')), danger: true }))) return;
    setErr(''); setPct(0); setStage('uploading');
    let sent = false;
    let open = true;
    try {
      const sha256 = await sha256Hex(file.buf);
      const ota = session.transport.postOta(file.buf, {
        role, ...(sha256 ? { sha256 } : {}),
        onProgress: (p) => { setPct(Math.round(p * 100)); if (p >= 1) { sent = true; setStage('writing'); } },
      });
      ota.catch(() => undefined).finally(() => { open = false; });
      await Promise.race([ota, hubGoneAfterSend(() => sent, () => open)]);
      setStage('done');
    } catch (e) {
      // No answer at all after the whole file went: the hub may have restarted before its reply got out.
      const noReply = sent && !(e as { response?: unknown })?.response;
      if (noReply && !(await hubAnswers())) { setStage('done'); return; }
      setErr(hubOtaFailText(e));
      setStage('error');
    } finally {
      open = false;
    }
  };

  const img = file?.img;
  return (
    <>
      <Divider />
      <Typography variant="subtitle2" fontWeight={700}>{t(k('Title'))}</Typography>
      {blocked === 'chip' ? (
        <Typography variant="body2" color="text.secondary">{t(k('OnlyS3'))}</Typography>
      ) : stage === 'done' ? (
        <Alert severity="success">
          <Typography variant="body2" fontWeight={700}>{t(k('Done'))}</Typography>
          {spec.after.map((line) => <Typography key={line} variant="body2">{t(`hubFw.${line}`)}</Typography>)}
        </Alert>
      ) : (
        <Stack spacing={1.5}>
          <Typography variant="body2" color="text.secondary">{t(k('Intro'))}</Typography>
          {role === 'node' && statsMedia === 'internal' && <Alert severity="warning">{t('hubFw.nodeHistoryInternal')}</Alert>}
          <input ref={input} type="file" accept=".bin" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          <Box>
            <Button variant="outlined" color="warning" disabled={busy || stage === 'uploading' || stage === 'writing'} onClick={() => input.current?.click()}>
              {file ? t('hubFw.otherFile') : t(k('Pick'))}
            </Button>
          </Box>
          {file && (
            <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
              {file.name} · {Math.round(file.buf.byteLength / 1024)} KB
              {img ? ` · ${t('hubFw.image', { version: img.version, built: img.built || '—', idf: img.idf })}` : ''}
            </Typography>
          )}
          {file?.problem && <Alert severity="error">{t(`hubFw.problem_${file.problem}`, { project: img?.project ?? '—' })}</Alert>}
          {img && !file?.problem && stage !== 'uploading' && stage !== 'writing' && (
            <Box><Button variant="contained" color="warning" disabled={busy} onClick={run}>{t(k('Start'))}</Button></Box>
          )}
          {(stage === 'uploading' || stage === 'writing') && (
            <Box>
              <Typography variant="body2" sx={{ mb: 0.5 }}>{stage === 'writing' ? t('hubFw.stage_writing') : t('hubFw.stage_uploading', { pct })}</Typography>
              <LinearProgress variant={stage === 'writing' ? 'indeterminate' : 'determinate'} value={pct} />
            </Box>
          )}
          {stage === 'error' && <Alert severity="error">{t('hubFw.failed', { reason: err })}</Alert>}
        </Stack>
      )}
    </>
  );
};

export const HubToNodeSection: React.FC<Props> = (p) => <HubRoleSection role="node" {...p} />;
export const HubToEsphomeSection: React.FC<Props> = (p) => <HubRoleSection role="esphome" {...p} />;
