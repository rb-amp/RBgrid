/**
 * NodeModulesDialog — the measuring modules on a remote node's bus (hub fw 1.3.1, Node 2 and later):
 * «Scan» (`{"action":"module","op":"scan"}`), the list from `node_module.devices`, and «Change address»
 * per module (`op:"address", from, to`). The picker offers the free addresses in 0x50–0x57: the node takes
 * its modules there when it starts. The node keeps each module's inputs by its UID, so a moved module
 * keeps its points and history; a change in 0x50–0x57 restarts the node (offline for a few seconds).
 */
import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { EspnowNode, EspnowActionResult, NodeModuleDevice, NodeModuleStatus } from '../../core';
import { t } from '../../i18n';
import { freeModuleAddresses, hexAddr } from '../../core/espnow/nodeOta';

export function moduleKindText(d: NodeModuleDevice): string {
  if (d.kind === 'rbamp_basic') return t('nodes.modBasic');
  if (d.kind === 'rbamp_std') return t('nodes.modStd');
  return t('nodes.modOther');
}

export const NodeModulesDialog: React.FC<{
  node: EspnowNode | null;
  status: NodeModuleStatus | undefined;
  onClose: () => void;
  onScan: (mac: string) => Promise<EspnowActionResult | null>;
  onAddress: (mac: string, from: number, to: number) => Promise<EspnowActionResult | null>;
  onWatch: (on: boolean) => void;
}> = ({ node, status, onClose, onScan, onAddress, onWatch }) => {
  const mac = node?.mac ?? '';
  const [before, setBefore] = useState<string | null | undefined>(undefined);
  const [moving, setMoving] = useState<number | null>(null);
  const [to, setTo] = useState<number | ''>('');
  const [err, setErr] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);
  // The list survives the next scan: the last good devices of this node.
  const [devices, setDevices] = useState<NodeModuleDevice[] | null>(null);
  const [lastMove, setLastMove] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => { setBefore(undefined); setMoving(null); setTo(''); setErr(null); setRestarting(false); setDevices(null); setLastMove(null); }, [node?.mac]);

  const mine = !!status && status.mac.toUpperCase() === mac.toUpperCase();
  const fresh = before !== undefined && mine && JSON.stringify(status) !== before;
  const waiting = before !== undefined && (!fresh || status?.state === 'waiting');
  useEffect(() => { onWatch(waiting); }, [waiting, onWatch]);
  useEffect(() => {
    if (!fresh || status?.state !== 'done') return;
    if (status.op === 'scan' && status.devices) setDevices(status.devices);
    // A moved module: the list follows without a new scan.
    if (status.op === 'address' && status.ok && lastMove) {
      setDevices((prev) => prev?.map((d) => (d.addr === lastMove.from ? { ...d, ...(status.devices?.[0] ?? {}), addr: lastMove.to, addr_hex: hexAddr(lastMove.to) } : d)) ?? prev);
      setLastMove(null);
    }
  }, [fresh, status, lastMove]);

  if (!node) return null;

  const start = async (go: () => Promise<EspnowActionResult | null>) => {
    setErr(null); setRestarting(false);
    const snap = status ? JSON.stringify(status) : null;
    const res = await go();
    if (res?.ok) { setBefore(snap); setRestarting(!!res.node_restarting); }
    else setErr(res?.message ?? t('nodes.actionFailedHint'));
  };
  const scan = () => start(() => onScan(mac));
  const move = async (from: number) => {
    if (to === '') return;
    setLastMove({ from, to });
    await start(() => onAddress(mac, from, to));
    setMoving(null); setTo('');
  };

  const list = devices ?? (mine && status?.op === 'scan' && status.state === 'done' ? status.devices ?? null : null);
  const free = freeModuleAddresses(list ?? undefined);
  const result = fresh && status && status.state !== 'waiting' ? status : null;
  const addrDone = result?.op === 'address';

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('nodes.modTitle', { mac })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Button variant="outlined" disabled={waiting || !node.online} onClick={() => { void scan(); }}>{t('nodes.modScan')}</Button>
            {waiting && <CircularProgress size={18} aria-label={t('common.loading')} />}
            {!node.online && <Typography variant="body2" color="text.secondary">{t('nodes.modOffline')}</Typography>}
          </Stack>

          {err && <Alert severity="error">{err}</Alert>}
          {result?.state === 'no answer' && <Alert severity="warning">{t('nodes.modNoAnswer')}</Alert>}
          {result && result.state === 'done' && result.ok === false && <Alert severity="error">{t('nodes.errHub', { message: result.message ?? '—' })}</Alert>}
          {addrDone && result?.ok && (
            <Alert severity="success">
              {t('nodes.modMoved', { addr: result.devices?.[0]?.addr_hex ?? '' })}
              {restarting ? ` ${t('nodes.modRestarting')}` : ''}
            </Alert>
          )}

          {list && list.length === 0 && <Typography variant="body2" color="text.secondary">{t('nodes.modNone')}</Typography>}
          {list && list.length > 0 && (
            <Stack spacing={1}>
              {list.map((d) => (
                <Box key={d.addr} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.25 }}>
                  <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="body2" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums', minWidth: 48 }}>{d.addr_hex}</Typography>
                    <Typography variant="body2">{moduleKindText(d)}</Typography>
                    {d.inputs != null && <Typography variant="body2" color="text.secondary">{t('nodes.modInputs', { n: d.inputs })}</Typography>}
                    {d.kind !== 'other' && moving !== d.addr && (
                      <Button size="small" sx={{ ml: 'auto' }} disabled={waiting || !node.online || free.length === 0} onClick={() => { setMoving(d.addr); setTo(free[0] ?? ''); }}>
                        {t('nodes.modChange')}
                      </Button>
                    )}
                  </Stack>
                  {moving === d.addr && (
                    <Stack direction="row" spacing={1} alignItems="center" mt={1} flexWrap="wrap" useFlexGap>
                      <TextField select size="small" label={t('nodes.modNewAddr')} value={to} onChange={(e) => setTo(Number(e.target.value))} sx={{ minWidth: 140 }}>
                        {free.map((a) => <MenuItem key={a} value={a}>{hexAddr(a)}</MenuItem>)}
                      </TextField>
                      <Button variant="contained" size="small" disabled={to === '' || waiting} onClick={() => { void move(d.addr); }}>{t('nodes.modApply')}</Button>
                      <Button size="small" onClick={() => setMoving(null)}>{t('common.cancel')}</Button>
                    </Stack>
                  )}
                </Box>
              ))}
            </Stack>
          )}
          {list && list.length > 0 && free.length === 0 && <Typography variant="body2" color="text.secondary">{t('nodes.modNoFree')}</Typography>}
          <Typography variant="body2" color="text.secondary">{t('nodes.modNote')}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};
