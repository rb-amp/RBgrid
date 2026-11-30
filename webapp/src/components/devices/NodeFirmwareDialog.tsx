/**
 * NodeFirmwareDialog — update a remote node's firmware (hub fw 1.3.1, Node 2 and later).
 * Three ways in: the latest release (the hub reads the release's node manifest — `ota_check` →
 * `node_latest`; `{"action":"ota","mac","latest":true}` takes that image), a link the
 * hub downloads itself (`{"action":"ota","mac","url","sha256?"}`), or a file uploaded through the hub
 * (POST /api/v1/espnow/ota?mac=, HTTP only). Progress from `node_ota`: received/size while the hub
 * downloads, sent/size while it sends; downloading → offer → sending → verifying → restarting →
 * confirmed, or failed with the hub's message. The transfer runs on the hub: closing the dialog
 * doesn't stop it, and the node card shows it too.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, TextField, Typography,
} from '@mui/material';
import { EspnowNode, EspnowActionResult, NodeLatestStatus, NodeOtaStatus } from '../../core';
import { t } from '../../i18n';
import {
  latestForNode, latestMissing, otaFinal, otaFraction, otaIsNewRun, validSha256,
} from '../../core/espnow/nodeOta';

const kb = (n: number | undefined) => Math.round((n ?? 0) / 1024);

/** The words for a transfer state. */
export function otaStateText(o: NodeOtaStatus): string {
  const known = ['downloading', 'offer', 'sending', 'verifying', 'restarting', 'confirmed', 'failed'];
  return known.includes(o.state) ? t(`nodes.ota_${o.state}`) : o.state;
}

export const NodeFirmwareDialog: React.FC<{
  node: EspnowNode | null;
  ota: NodeOtaStatus | undefined;
  /** The hub's reading of the release manifest (`node_latest`). */
  latest: NodeLatestStatus | undefined;
  canUpload: boolean;
  onClose: () => void;
  onFromUrl: (mac: string, url: string, sha256?: string) => Promise<EspnowActionResult | null>;
  onLatest: (mac: string) => Promise<EspnowActionResult | null>;
  /** Make this node a hub again: the hub image from a link, `role:"hub"` (only S3 boards — a hub turned node). */
  onToHub?: (mac: string, url: string, sha256?: string) => Promise<EspnowActionResult | null>;
  onUpload: (mac: string, file: File, onProgress: (f: number) => void) => Promise<EspnowActionResult | null>;
  /** Faster polling while a transfer the user started here runs. */
  onWatch: (on: boolean) => void;
}> = ({ node, ota, latest: nodeLatest, canUpload, onClose, onFromUrl, onLatest, onToHub, onUpload, onWatch }) => {
  const [url, setUrl] = useState('');
  const [sha, setSha] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [hubOpen, setHubOpen] = useState(false);
  const [hubUrl, setHubUrl] = useState('');
  const [hubSha, setHubSha] = useState('');
  const [toHub, setToHub] = useState(false);
  const [upPct, setUpPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  // The record as it was when the user started: a changed record (or a non-final one) is this run.
  const [before, setBefore] = useState<string | null | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const mac = node?.mac ?? '';

  useEffect(() => {
    setUrl(''); setSha(''); setFile(null); setUpPct(null); setErr(null); setBefore(undefined);
    setHubOpen(false); setHubUrl(''); setHubSha(''); setToHub(false);
    // A poll brings a new node object every few seconds: reset only for another node.
  }, [mac]);

  const mine = !!ota && ota.mac.toUpperCase() === mac.toUpperCase();
  const started = before !== undefined;
  const thisRun = started && otaIsNewRun(ota, mac, before ?? null);
  // A transfer already running for this node when the dialog opened is shown too.
  const running = mine && !otaFinal(ota);
  const show = mine && (running || thisRun);
  useEffect(() => { onWatch(started && (!thisRun || !otaFinal(ota))); }, [started, thisRun, ota, onWatch]);

  if (!node) return null;

  const begin = async (go: () => Promise<EspnowActionResult | null>) => {
    setErr(null);
    setStarting(true);
    const snap = ota ? JSON.stringify(ota) : null;
    const res = await go();
    setStarting(false);
    setUpPct(null);
    if (res?.ok) setBefore(snap);
    else setErr(res?.message ?? t('nodes.actionFailedHint'));
  };
  const linkOk = /^https?:\/\/\S+$/.test(url.trim()) && validSha256(sha.trim());
  const hubLinkOk = /^https?:\/\/\S+$/.test(hubUrl.trim()) && validSha256(hubSha.trim());
  const canToHub = !!onToHub && (node.chip ?? '').toLowerCase().replace(/-/g, '') === 'esp32s3';
  const busy = starting || running;
  const latest = latestForNode(nodeLatest, node.chip);
  const sameAsLatest = !!latest && latest.version === node.version;
  const frac = otaFraction(ota);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('nodes.otaTitle', { mac })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2">{t('nodes.otaNow', { version: node.version ?? '—', chip: node.chip ?? '—' })}</Typography>

          {latest && (
            <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
              <Typography variant="subtitle2" fontWeight={700}>{t('nodes.otaLatest', { version: latest.version })}</Typography>
              {latest.summary && <Typography variant="body2" color="text.secondary">{latest.summary}</Typography>}
              {sameAsLatest
                ? <Typography variant="body2" mt={1}>{t('nodes.otaUpToDate')}</Typography>
                : (
                  <Button variant="contained" sx={{ mt: 1 }} disabled={busy}
                    onClick={() => { void begin(() => onLatest(mac)); }}>
                    {t('nodes.otaToLatest', { version: latest.version })}
                  </Button>
                )}
            </Box>
          )}

          {!latest && nodeLatest?.state === 'checking' && <Typography variant="body2" color="text.secondary">{t('nodes.otaChecking')}</Typography>}
          {!latest && latestMissing(nodeLatest) && <Typography variant="body2" color="text.secondary">{t('nodes.otaNoInfo')}</Typography>}
          {!latest && nodeLatest?.state === 'failed' && !latestMissing(nodeLatest) && (
            <Typography variant="body2" color="text.secondary">{t('nodes.otaCheckFailed', { message: nodeLatest.message ?? '—' })}</Typography>
          )}
          {!latest && nodeLatest?.state === 'ok' && <Typography variant="body2" color="text.secondary">{t('nodes.otaNoImage', { chip: node.chip ?? '—' })}</Typography>}

          <Box>
            <Typography variant="subtitle2" fontWeight={700}>{t('nodes.otaFromLink')}</Typography>
            <Typography variant="body2" color="text.secondary" mb={1}>{t('nodes.otaFromLinkHint')}</Typography>
            <Stack spacing={1}>
              <TextField size="small" label={t('nodes.otaLink')} placeholder="https://…/node.bin" value={url} onChange={(e) => setUrl(e.target.value)} fullWidth />
              <TextField size="small" label={t('nodes.otaSha')} value={sha} onChange={(e) => setSha(e.target.value)} fullWidth
                error={!validSha256(sha.trim())} helperText={!validSha256(sha.trim()) ? t('nodes.otaShaBad') : t('nodes.otaShaHint')} />
              <Box>
                <Button variant="outlined" disabled={busy || !linkOk}
                  onClick={() => { void begin(() => onFromUrl(mac, url.trim(), sha.trim() || undefined)); }}>
                  {t('nodes.otaStartLink')}
                </Button>
              </Box>
            </Stack>
          </Box>

          {canUpload && (
            <Box>
              <Typography variant="subtitle2" fontWeight={700}>{t('nodes.otaFromFile')}</Typography>
              <input ref={input} type="file" accept=".bin" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mt={0.5}>
                <Button variant="outlined" disabled={busy} onClick={() => input.current?.click()}>{file ? t('nodes.otaOtherFile') : t('nodes.otaPick')}</Button>
                {file && <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{file.name} · {kb(file.size)} KB</Typography>}
                {file && (
                  <Button variant="contained" disabled={busy}
                    onClick={() => { void begin(() => onUpload(mac, file, setUpPct)); }}>
                    {t('nodes.otaStartFile')}
                  </Button>
                )}
              </Stack>
              {upPct != null && (
                <Box mt={1}>
                  <Typography variant="body2">{t('nodes.otaUploading', { pct: Math.round(upPct * 100) })}</Typography>
                  <LinearProgress variant="determinate" value={upPct * 100} />
                </Box>
              )}
            </Box>
          )}

          {canToHub && (
            <Box>
              {!hubOpen ? (
                <Button size="small" color="warning" disabled={busy} onClick={() => setHubOpen(true)}>{t('nodes.toHubOpen')}</Button>
              ) : (
                <Box sx={{ border: 1, borderColor: 'warning.main', borderRadius: 2, p: 1.5 }}>
                  <Typography variant="subtitle2" fontWeight={700}>{t('nodes.toHubTitle')}</Typography>
                  <Typography variant="body2" color="text.secondary" mb={1}>{t('nodes.toHubHint')}</Typography>
                  <Stack spacing={1}>
                    <TextField size="small" label={t('nodes.toHubLink')} placeholder="https://…/rbgrid-v1.3.1-esp32s3.bin" value={hubUrl} onChange={(e) => setHubUrl(e.target.value)} fullWidth />
                    <TextField size="small" label={t('nodes.otaSha')} value={hubSha} onChange={(e) => setHubSha(e.target.value)} fullWidth
                      error={!validSha256(hubSha.trim())} helperText={!validSha256(hubSha.trim()) ? t('nodes.otaShaBad') : t('nodes.otaShaHint')} />
                    <Box>
                      <Button variant="contained" color="warning" disabled={busy || !hubLinkOk}
                        onClick={() => { setToHub(true); void begin(() => onToHub!(mac, hubUrl.trim(), hubSha.trim() || undefined)); }}>
                        {t('nodes.toHubStart')}
                      </Button>
                    </Box>
                  </Stack>
                </Box>
              )}
            </Box>
          )}

          {err && <Alert severity="error">{err}</Alert>}
          {started && !show && !err && <Typography variant="body2" color="text.secondary">{t('nodes.otaWaiting')}</Typography>}
          {show && ota && (
            ota.state === 'confirmed'
              ? <Alert severity="success">{t('nodes.otaDone', { version: ota.node_version ?? '—' })}{ota.message ? ` ${ota.message}` : ''}</Alert>
              : ota.state === 'failed'
                ? <Alert severity="error">{t('nodes.otaFailed', { message: ota.message ?? '—' })}</Alert>
                : (
                  <Box>
                    <Typography variant="body2" sx={{ mb: 0.5, fontVariantNumeric: 'tabular-nums' }}>
                      {otaStateText(ota)}
                      {(ota.state === 'downloading' || ota.state === 'sending') && ota.size
                        ? ` · ${t('nodes.otaOf', { done: kb(ota.state === 'downloading' ? ota.received : ota.sent), size: kb(ota.size) })}` : ''}
                    </Typography>
                    <LinearProgress variant={frac == null ? 'indeterminate' : 'determinate'} value={(frac ?? 0) * 100} />
                  </Box>
                )
          )}
          {toHub && show && ota && (ota.state === 'restarting' || ota.state === 'confirmed') && <Alert severity="info">{t('nodes.toHubAfter')}</Alert>}
          <Typography variant="body2" color="text.secondary">{t('nodes.otaNote')}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};
