/**
 * «Turn this hub into a node» on the hub firmware panel (root switch-hub-to-node, hub fw 1.3.1, ESP32-S3 only).
 * The same POST /api/system/ota with `X-FW-Role: node` and the RBgrid node firmware (project rbgrid_node, the hub's
 * chip). After the upload the board restarts as a node: its Wi-Fi, this page and its own points stop, so nothing
 * here waits for it to come back — the after-screen says what to do next (pair on the parent hub within 2 minutes,
 * or the board returns to this hub firmware by itself).
 */
import React, { useRef, useState } from 'react';
import { Alert, Box, Button, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { useDeviceSession } from '../../core';
import { t } from '../../i18n';
import { useConfirm } from '../common/ConfirmDialog';
import { sha256Hex } from '../devices/moduleFw';
import { AppImage, nodeImageProblem, nodeSwitchBlocked, parseAppImage } from './hubFw';

const HUB_OTA_CODES = ['NODE_IMAGE', 'NOT_NODE_IMAGE', 'BAD_ROLE', 'OTHER_PROJECT', 'IMAGE_NOT_CONFIRMED'];

/** The words for a refused hub upload (fw 1.1.6 + 1.3.1 error codes), else the hub's own message. */
export function hubOtaFailText(e: unknown): string {
  const r = (e as { response?: { status?: number; data?: { message?: string; error_code?: string } } })?.response;
  if (r?.status === 401 || r?.status === 403) return t('common.adminTokenRequired');
  const code = r?.data?.error_code;
  if (code && HUB_OTA_CODES.includes(code)) return t(`hubFw.err_${code}`);
  return String(r?.data?.message ?? (e as Error)?.message ?? e);
}

export const HubToNodeSection: React.FC<{ hwProfile: string | null | undefined; version: string | undefined; busy: boolean }> =
  ({ hwProfile, version, busy }) => {
    const session = useDeviceSession();
    const confirm = useConfirm();
    const input = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<{ name: string; buf: ArrayBuffer; img: AppImage | null; problem: string | null } | null>(null);
    const [stage, setStage] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
    const [pct, setPct] = useState(0);
    const [err, setErr] = useState('');

    const blocked = nodeSwitchBlocked(hwProfile, version);
    if (blocked === 'old') return null;

    const pick = async (f: File | undefined) => {
      setErr(''); setStage('idle');
      if (!f) return;
      const buf = await f.arrayBuffer();
      const parsed = parseAppImage(buf);
      if (typeof parsed === 'string') { setFile({ name: f.name, buf, img: null, problem: parsed }); return; }
      setFile({ name: f.name, buf, img: parsed, problem: nodeImageProblem(parsed, hwProfile) });
    };

    const run = async () => {
      if (!file?.img || file.problem) return;
      if (!(await confirm({ title: t('hubFw.nodeConfirmTitle'), body: t('hubFw.nodeConfirmBody'), confirmLabel: t('hubFw.nodeStart'), danger: true }))) return;
      setErr(''); setPct(0); setStage('uploading');
      try {
        const sha256 = await sha256Hex(file.buf);
        await session.transport.postOta(file.buf, { role: 'node', ...(sha256 ? { sha256 } : {}), onProgress: (p) => setPct(Math.round(p * 100)) });
        setStage('done');
      } catch (e) {
        setErr(hubOtaFailText(e));
        setStage('error');
      }
    };

    const img = file?.img;
    return (
      <>
        <Divider />
        <Typography variant="subtitle2" fontWeight={700}>{t('hubFw.nodeTitle')}</Typography>
        {blocked === 'chip' ? (
          <Typography variant="body2" color="text.secondary">{t('hubFw.nodeOnlyS3')}</Typography>
        ) : stage === 'done' ? (
          <Alert severity="success">
            <Typography variant="body2" fontWeight={700}>{t('hubFw.nodeDone')}</Typography>
            <Typography variant="body2">{t('hubFw.nodeNext')}</Typography>
            <Typography variant="body2">{t('hubFw.nodeFallback')}</Typography>
            <Typography variant="body2">{t('hubFw.nodeBackToHub')}</Typography>
          </Alert>
        ) : (
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">{t('hubFw.nodeIntro')}</Typography>
            <input ref={input} type="file" accept=".bin" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
            <Box>
              <Button variant="outlined" color="warning" disabled={busy || stage === 'uploading'} onClick={() => input.current?.click()}>
                {file ? t('hubFw.otherFile') : t('hubFw.nodePick')}
              </Button>
            </Box>
            {file && (
              <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
                {file.name} · {Math.round(file.buf.byteLength / 1024)} KB
                {img ? ` · ${t('hubFw.image', { version: img.version, built: img.built, idf: img.idf })}` : ''}
              </Typography>
            )}
            {file?.problem && <Alert severity="error">{t(`hubFw.problem_${file.problem}`, { project: img?.project ?? '—' })}</Alert>}
            {img && !file?.problem && stage !== 'uploading' && (
              <Box><Button variant="contained" color="warning" disabled={busy} onClick={run}>{t('hubFw.nodeStart')}</Button></Box>
            )}
            {stage === 'uploading' && (
              <Box>
                <Typography variant="body2" sx={{ mb: 0.5 }}>{t('hubFw.stage_uploading', { pct })}</Typography>
                <LinearProgress variant="determinate" value={pct} />
              </Box>
            )}
            {stage === 'error' && <Alert severity="error">{t('hubFw.failed', { reason: err })}</Alert>}
          </Stack>
        )}
      </>
    );
  };
