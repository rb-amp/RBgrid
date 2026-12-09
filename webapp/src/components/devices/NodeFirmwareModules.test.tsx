import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { NodesPanel } from './NodesPanel';
import { ConfirmProvider } from '../common/ConfirmDialog';
import type { EspnowStatus } from '../../core/espnow/types';
import { freeModuleAddresses, otaFraction, parseAddr, latestForNode, latestMissing, nodeUpdatable } from '../../core/espnow/nodeOta';

let mockData: EspnowStatus | null = null;
const mockReload = jest.fn(async () => {});
const mockAction = jest.fn();
const mockUpload = jest.fn();
const mockSession = {
  transport: { kind: 'direct', espnowAction: (...a: unknown[]) => mockAction(...a), postNodeOta: (...a: unknown[]) => mockUpload(...a) },
  jobs: { start: jest.fn(() => ({ id: 'j' })), resolve: jest.fn(), fail: jest.fn(), awaitReboot: jest.fn() },
  loadDomain: jest.fn(async () => {}),
};
jest.mock('../../core', () => ({
  ...jest.requireActual('../../core/espnow/types'),
  useEspnow: () => ({ data: mockData, loading: false, reloadNow: mockReload }),
  useDeviceSession: () => mockSession,
  useCapabilities: () => ({ ctModels: {} }),
}));
jest.mock('../../hooks/useUnitsConfig', () => ({ useUnitsConfig: () => ({ historyCount: 1, forKey: () => undefined }) }));
jest.mock('../common/RebootNowButton', () => ({ RebootNowButton: () => null }));

const MAC = 'D8:13:2A:03:8F:A4';
const hub = (over: Partial<EspnowStatus> = {}, node: Record<string, unknown> = { version: '2.0-dev.11', chip: 'esp32s3' }): EspnowStatus => ({
  running: true, enabled: 'on', keys: true, max_nodes: 6, max_channels_per_node: 4, channel: 10,
  pairing_open: false, pairing_left_s: 0, paired_count: 0, beacons_sent: 1, rt_recv: 1, stats_recv: 1,
  nodes: [{ mac: MAC, online: true, disabled: false, last_seen_s: 0, channels: [], ...node }],
  ...over,
});
const view = () => render(<MemoryRouter><ConfirmProvider><NodesPanel /></ConfirmProvider></MemoryRouter>);

describe('node helpers', () => {
  it('only a node with a version updates; Node 1.5 (fw only) does not', () => {
    expect(nodeUpdatable({ mac: MAC, online: true, disabled: false, version: '2.0' })).toBe(true);
    expect(nodeUpdatable({ mac: MAC, online: true, disabled: false, fw: '1.5' })).toBe(false);
  });
  it('progress: received while downloading, sent while sending', () => {
    expect(otaFraction({ mac: MAC, state: 'downloading', size: 1000, received: 250, sent: 0 })).toBe(0.25);
    expect(otaFraction({ mac: MAC, state: 'sending', size: 1000, received: 1000, sent: 500 })).toBe(0.5);
    expect(otaFraction({ mac: MAC, state: 'failed', size: 1000 })).toBeNull();
  });
  it('addresses: 0x08–0x77; the free ones in 0x50–0x57', () => {
    expect(parseAddr('0x54')).toBe(0x54);
    expect(parseAddr('0x78')).toBeNull();
    expect(freeModuleAddresses([{ addr: 0x51, addr_hex: '0x51', kind: 'rbamp_basic' }, { addr: 0x53, addr_hex: '0x53', kind: 'rbamp_std' }]))
      .toEqual([0x50, 0x52, 0x54, 0x55, 0x56, 0x57]);
  });
  it('node_latest: the image for the chip when ok; a 404 is «no release information», not an error', () => {
    const l = { state: 'ok', images: [{ chip: 'esp32s3', version: '2.0' }] };
    expect(latestForNode(l, 'esp32s3')?.version).toBe('2.0');
    expect(latestForNode(l, 'esp32')).toBeNull();
    expect(latestForNode({ state: 'checking' }, 'esp32s3')).toBeNull();
    expect(latestMissing({ state: 'failed', message: 'the server answered HTTP 404' })).toBe(true);
    expect(latestMissing({ state: 'failed', message: 'tls handshake failed' })).toBe(false);
  });
});

describe('NodesPanel: firmware and modules (hub fw 1.3.1)', () => {
  beforeEach(() => { mockAction.mockReset(); mockUpload.mockReset(); });

  it('a Node 1.5 (fw only) gets neither button; a Node 2 shows version · chip and both', () => {
    mockData = hub({}, { fw: '1.5' });
    const { unmount } = view();
    expect(screen.queryByRole('button', { name: /Update firmware|Обновить прошивку/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Modules$|^Модули$/ })).toBeNull();
    unmount();
    mockData = hub();
    view();
    expect(screen.getByText('2.0-dev.11 · esp32s3')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Modules$|^Модули$/ })).toBeTruthy();
  });

  it('update from a link: sends ota with url and sha256, then shows the transfer and the end', async () => {
    mockData = hub();
    mockAction.mockResolvedValue({ ok: true, state: 'downloading' });
    const { rerender } = view();
    fireEvent.click(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ }));
    const d = await screen.findByRole('dialog');
    fireEvent.change(within(d).getByLabelText(/Link to the .bin file|Ссылка на файл/), { target: { value: 'https://example.org/node.bin' } });
    fireEvent.change(within(d).getByLabelText(/SHA-256/), { target: { value: 'a'.repeat(64) } });
    fireEvent.click(within(d).getByRole('button', { name: /Update from the link|Обновить по ссылке/ }));
    await waitFor(() => expect(mockAction).toHaveBeenCalledWith('ota', { mac: MAC, url: 'https://example.org/node.bin', sha256: 'a'.repeat(64) }));
    mockData = hub({ node_ota: { mac: MAC, state: 'sending', size: 819200, received: 819200, sent: 409600 } });
    rerender(<MemoryRouter><ConfirmProvider><NodesPanel /></ConfirmProvider></MemoryRouter>);
    expect(await screen.findByText(/400 of 800 KB|400 из 800 КБ/)).toBeTruthy();
    mockData = hub({ node_ota: { mac: MAC, state: 'confirmed', size: 819200, sent: 819200, node_version: '2.0' } });
    rerender(<MemoryRouter><ConfirmProvider><NodesPanel /></ConfirmProvider></MemoryRouter>);
    expect(await screen.findByText(/the node runs 2.0|на узле 2.0/)).toBeTruthy();
  });

  it('back to a hub: only on an S3 node, sends ota with role hub, url and sha256', async () => {
    mockData = hub();
    mockAction.mockResolvedValue({ ok: true, state: 'downloading' });
    view();
    fireEvent.click(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ }));
    const d = await screen.findByRole('dialog');
    fireEvent.click(within(d).getByRole('button', { name: /Make it a hub again|Снова сделать хабом/ }));
    fireEvent.change(within(d).getByLabelText(/Hub firmware link|Ссылка на прошивку хаба/), { target: { value: 'https://example.org/hub.bin' } });
    fireEvent.change(within(d).getAllByLabelText(/SHA-256/)[1], { target: { value: 'b'.repeat(64) } });
    fireEvent.click(within(d).getByRole('button', { name: /^(Make it a hub|Сделать хабом)$/ }));
    await waitFor(() => expect(mockAction).toHaveBeenCalledWith('ota', { mac: MAC, url: 'https://example.org/hub.bin', role: 'hub', sha256: 'b'.repeat(64) }));
  });

  it('back to a hub is not offered on a classic ESP32 node', async () => {
    mockData = hub({}, { version: '2.0', chip: 'esp32' });
    view();
    fireEvent.click(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ }));
    const d = await screen.findByRole('dialog');
    expect(within(d).queryByRole('button', { name: /Make it a hub again|Снова сделать хабом/ })).toBeNull();
  });

  it('asks the hub for the latest release once; «Update to» sends latest:true; the card says an update is out', async () => {
    mockData = hub({ node_latest: { state: 'ok', checked: 1, images: [{ chip: 'esp32s3', version: '2.0', summary: 'Stable node 2.0' }] } });
    mockAction.mockResolvedValue({ ok: true, state: 'downloading' });
    view();
    await waitFor(() => expect(mockAction).toHaveBeenCalledWith('ota_check'));
    expect(screen.getByText(/update 2.0|обновление 2.0/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ }));
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText('Stable node 2.0')).toBeTruthy();
    fireEvent.click(within(d).getByRole('button', { name: /Update to 2.0|Обновить до 2.0/ }));
    await waitFor(() => expect(mockAction).toHaveBeenCalledWith('ota', { mac: MAC, latest: true }));
    expect(mockAction.mock.calls.filter((c) => c[0] === 'ota_check')).toHaveLength(1);
  });

  it('the release has no manifest yet (404): said plainly, the link and file stay', async () => {
    mockData = hub({ node_latest: { state: 'failed', message: 'the server answered HTTP 404' } });
    mockAction.mockResolvedValue({ ok: true });
    view();
    fireEvent.click(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ }));
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText(/No release information yet|Сведений о релизе пока нет/)).toBeTruthy();
    expect(within(d).getByRole('button', { name: /Update from the link|Обновить по ссылке/ })).toBeTruthy();
  });

  it('a BUSY refusal reads in words; a bad sha256 keeps the button off', async () => {
    mockData = hub();
    mockAction.mockResolvedValue({ ok: false, error: 'BUSY', message: 'node update running' });
    view();
    fireEvent.click(screen.getByRole('button', { name: /Update firmware|Обновить прошивку/ }));
    const d = await screen.findByRole('dialog');
    fireEvent.change(within(d).getByLabelText(/Link to the .bin file|Ссылка на файл/), { target: { value: 'https://example.org/node.bin' } });
    fireEvent.change(within(d).getByLabelText(/SHA-256/), { target: { value: 'xyz' } });
    expect((within(d).getByRole('button', { name: /Update from the link|Обновить по ссылке/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(d).getByLabelText(/SHA-256/), { target: { value: '' } });
    fireEvent.click(within(d).getByRole('button', { name: /Update from the link|Обновить по ссылке/ }));
    expect(await within(d).findByText(/Busy|Занято/)).toBeTruthy();
  });

  it('modules: scan lists the bus; change address offers free 0x50–0x57 and sends from → to', async () => {
    mockData = hub();
    mockAction.mockResolvedValue({ ok: true, state: 'sent' });
    const { rerender } = view();
    const again = () => rerender(<MemoryRouter><ConfirmProvider><NodesPanel /></ConfirmProvider></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /^Modules$|^Модули$/ }));
    const d = await screen.findByRole('dialog');
    fireEvent.click(within(d).getByRole('button', { name: /Scan the bus|Сканировать шину/ }));
    await waitFor(() => expect(mockAction).toHaveBeenCalledWith('module', { mac: MAC, op: 'scan' }));
    mockData = hub({ node_module: { mac: MAC, op: 'scan', state: 'done', ok: true, devices: [
      { addr: 0x51, addr_hex: '0x51', kind: 'rbamp_basic', inputs: 1 },
      { addr: 0x53, addr_hex: '0x53', kind: 'rbamp_std', inputs: 3 },
    ] } });
    again();
    expect(await screen.findByText('0x53')).toBeTruthy();
    expect(screen.getByText(/STD module|модуль STD/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Change address|Сменить адрес/ })[1]);
    mockAction.mockResolvedValue({ ok: true, state: 'sent', node_restarting: true });
    fireEvent.click(screen.getByRole('button', { name: /^Change$|^Сменить$/ }));
    await waitFor(() => expect(mockAction).toHaveBeenCalledWith('module', { mac: MAC, op: 'address', from: 0x53, to: 0x50 }));
    mockData = hub({ node_module: { mac: MAC, op: 'address', state: 'done', ok: true, devices: [{ addr: 0x50, addr_hex: '0x50', kind: 'rbamp_std', inputs: 3 }] } });
    again();
    expect(await screen.findByText(/now at 0x50|теперь на адресе 0x50/)).toBeTruthy();
    expect(screen.getByText(/offline for a few seconds|несколько секунд не на связи/)).toBeTruthy();
  });

  it('modules: «no answer» after 15 s reads as such', async () => {
    mockData = hub();
    mockAction.mockResolvedValue({ ok: true, state: 'sent' });
    const { rerender } = view();
    fireEvent.click(screen.getByRole('button', { name: /^Modules$|^Модули$/ }));
    const d = await screen.findByRole('dialog');
    fireEvent.click(within(d).getByRole('button', { name: /Scan the bus|Сканировать шину/ }));
    await waitFor(() => expect(mockAction).toHaveBeenCalled());
    mockData = hub({ node_module: { mac: MAC, op: 'scan', state: 'no answer' } });
    rerender(<MemoryRouter><ConfirmProvider><NodesPanel /></ConfirmProvider></MemoryRouter>);
    expect(await screen.findByText(/didn't answer within 15 s|не ответил за 15 с/)).toBeTruthy();
  });
});
