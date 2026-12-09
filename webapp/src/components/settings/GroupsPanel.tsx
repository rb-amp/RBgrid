/**
 * GroupsPanel — consumer-group names on the device (root e139ab5e: system-config `groups[]`).
 * Add / rename / remove; Save sends the WHOLE list (the hub replaces it), live, persisted.
 * Membership is set per point (UnitParamsPanel «Группа»); the count of points per group comes
 * from units-config. A group number is never given again while anything carries it: a new group
 * takes 1 + the highest id among the groups and every point's group_id, and Save takes the points
 * of a removed group out of it first (group_id 0) — else a later group would silently adopt them
 * (08.12: numbers are never reused).
 * Shown only when the hub reports `groups` (older firmware has no names).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, IconButton, Stack, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { PanelCard } from '@rbgrid/design-system';
import { useCapabilities, useConfigShadow, useDeviceSession } from '../../core';
import type { JsonObject } from '../../core';
import { useDeviceGroups, DeviceGroup, MAX_GROUPS } from '../../hooks/useDeviceGroups';
import { hexKey } from '../../entities/siteModel';

const MAX_GROUP_ID = 255;

/** The id for a new group: past every id a group or a point has carried here; when that runs out
 *  (> 255), the lowest id nothing carries; 0 = none left. */
export function nextGroupId(groupIds: number[], pointGroupIds: number[]): number {
  const used = new Set([...groupIds, ...pointGroupIds].filter((i) => i > 0));
  const top = used.size ? Math.max(...Array.from(used)) : 0;
  if (top < MAX_GROUP_ID) return top + 1;
  for (let i = 1; i <= MAX_GROUP_ID; i++) if (!used.has(i)) return i;
  return 0;
}
import { utf8Len } from '../common/utf8';
import { useSectionForm } from '../../app/sectionForms';
import { t } from '../../i18n';
import { useUnsavedChanges } from '../../app/unsavedGuard';
import { savedText } from '../../services/savedText';

export const GroupsPanel: React.FC = () => {
  const caps = useCapabilities();
  const { groups, supported, save } = useDeviceGroups();
  const units = useConfigShadow('units');
  const session = useDeviceSession();
  const [draft, setDraft] = useState<DeviceGroup[]>(groups);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ sev: 'success' | 'error'; text: string } | null>(null);
  const key = JSON.stringify(groups);
  useEffect(() => { setDraft(groups); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const unitList = useMemo(() => (Array.isArray(units.reported.units) ? (units.reported.units as JsonObject[]) : []), [units.reported]);
  const members = useMemo(() => {
    const m = new Map<number, number>();
    unitList.forEach((u) => { if (typeof u.group_id === 'number' && u.group_id > 0) m.set(u.group_id, (m.get(u.group_id) ?? 0) + 1); });
    return m;
  }, [unitList]);

  useUnsavedChanges('groups', supported && JSON.stringify(draft.map((g) => ({ ...g, name: g.name.trim() }))) !== key);

  const maxBytes = caps.limits.nameBytes;
  const tooLong = (g: DeviceGroup) => utf8Len(g.name.trim()) > maxBytes;
  const invalid = draft.some((g) => !g.name.trim() || tooLong(g));
  const dirty = supported && JSON.stringify(draft.map((g) => ({ ...g, name: g.name.trim() }))) !== key;
  // One «Save» for the section (SPEC §5.3) — this panel's own buttons only outside a section.
  const inSection = useSectionForm({ id: 'groups', label: t('groups.title'), dirty, invalid, save: () => onSave(), reset: () => { setDraft(groups); setMsg(null); } });
  if (!supported) return null;
  const orphaned = groups.filter((g) => !draft.some((d) => d.id === g.id) && (members.get(g.id) ?? 0) > 0);
  const newId = nextGroupId([...groups, ...draft].map((g) => g.id), Array.from(members.keys()));

  /** Points still in a group that is going away: out of it (and not its trunk), one patch each. */
  async function releasePoints(): Promise<void> {
    const gone = new Set(groups.filter((g) => !draft.some((d) => d.id === g.id)).map((g) => g.id));
    let list = unitList;
    for (const u of unitList) {
      if (typeof u.group_id !== 'number' || !gone.has(u.group_id)) continue;
      const patch: JsonObject = { group_id: 0, role_trunk: 0 };
      list = list.map((x) => (x.unit_id === u.unit_id ? { ...x, ...patch } : x));
      const id = hexKey(u.unit_id);
      if (id) await session.patchUnit(id, patch, list);
    }
  }

  async function onSave(): Promise<boolean> {
    setBusy(true); setMsg(null);
    try {
      await releasePoints();
      await save(draft.map((g) => ({ id: g.id, name: g.name.trim() })));
      setMsg({ sev: 'success', text: savedText('groups.saved') });
      return true;
    } catch (e) {
      const err = e as { status?: number };
      setMsg({ sev: 'error', text: err.status === 401 || err.status === 403 ? t('common.adminTokenRequired') : t('common.deviceRejected') });
      return false;
    } finally { setBusy(false); }
  }

  return (
    <Box id="groups" sx={{ scrollMarginTop: 16 }}>
      <PanelCard title={t('groups.title')}>
        <Stack spacing={1.5}>
          <Typography variant="body2" color="text.secondary">{t('groups.intro')}</Typography>
          {draft.length === 0 && <Typography variant="body2" color="text.secondary">{t('groups.empty')}</Typography>}
          {draft.map((g, i) => (
            <Stack key={g.id} direction="row" spacing={1} alignItems="flex-start">
              <TextField
                size="small" fullWidth label={t('groups.name', { id: g.id })} value={g.name}
                onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                error={!g.name.trim() || tooLong(g)}
                helperText={`${t('groups.points', { count: members.get(g.id) ?? 0 })} · ${t('unitParams.bytesUsed', { used: utf8Len(g.name.trim()), max: maxBytes })}`}
              />
              <IconButton aria-label={t('groups.remove', { name: g.name || g.id })} onClick={() => setDraft(draft.filter((_, j) => j !== i))} sx={{ mt: 0.25 }}>
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}
          {orphaned.length > 0 && <Alert severity="warning">{t('groups.leaveOnSave', { names: orphaned.map((g) => g.name).join(', ') })}</Alert>}
          {msg && <Alert severity={msg.sev}>{msg.text}</Alert>}
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button disabled={draft.length >= MAX_GROUPS || busy || newId === 0} onClick={() => setDraft([...draft, { id: newId, name: '' }])}>
              {t('groups.add')}
            </Button>
            <Box sx={{ flex: 1 }} />
            {!inSection && (
              <Stack direction="row" spacing={1}>
                <Button variant="contained" disabled={!dirty || invalid || busy} onClick={() => void onSave()}>{busy ? t('common.saving') : t('common.save')}</Button>
                <Button disabled={!dirty || busy} onClick={() => { setDraft(groups); setMsg(null); }}>{t('common.cancel')}</Button>
              </Stack>
            )}
          </Stack>
        </Stack>
      </PanelCard>
    </Box>
  );
};
