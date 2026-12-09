import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ConfirmProvider } from '../common/ConfirmDialog';
import { HubToEsphomeSection, HubToNodeSection, hubOtaFailText, setGoneTimingForTests } from './HubToNodeSection';
import { esphomeImageProblem, esphomeSwitchBlocked, hasEsphomeTag, imageProblem, nodeImageProblem, nodeSwitchBlocked, parseAppImage, AppImage, ESPHOME_LAYOUT_TAG } from './hubFw';

const mockOta = jest.fn();
jest.mock('../../core', () => ({ useDeviceSession: () => ({ transport: { kind: 'direct', postOta: (...a: unknown[]) => mockOta(...a) } }) }));
const mockVersion = jest.fn();
jest.mock('../../services/api', () => ({ getApiClient: () => ({ getHubVersion: () => mockVersion() }) }));

/** A minimal ESP app image head: magic, chip id, app desc with project. */
function image(project: string, chip: number, tagAt = 0): ArrayBuffer {
  const b = new Uint8Array(tagAt ? tagAt + 64 : 512);
  const dv = new DataView(b.buffer);
  b[0] = 0xe9; dv.setUint16(12, chip, true); dv.setUint32(32, 0xabcd5432, true);
  const put = (off: number, s: string) => { for (let i = 0; i < s.length; i++) b[off + i] = s.charCodeAt(i); };
  put(48, '2.0'); put(80, project); put(112, '10:00:00'); put(128, 'Nov 28 2026'); put(144, 'v5.5.1');
  if (tagAt) put(tagAt, ESPHOME_LAYOUT_TAG);
  return b.buffer;
}
const fileOf = (buf: ArrayBuffer, name = 'rbgrid-node2-esp32s3_v2.0.bin') => {
  const f = new File([buf], name);
  Object.defineProperty(f, 'arrayBuffer', { value: async () => buf });
  return f;
};
const view = (hw = 'esp32s3-n16r8', version = '1.3.1') =>
  render(<ConfirmProvider><HubToNodeSection target={hw} version={version} busy={false} /></ConfirmProvider>);

describe('hub → node: checks', () => {
  const node = parseAppImage(image('rbgrid_node', 9)) as AppImage;
  it('the node firmware in the ordinary update points to the switch step', () => {
    expect(imageProblem(node, { project: 'main', target: 'esp32s3-n16r8' })).toBe('nodeImage');
    expect(imageProblem(parseAppImage(image('main', 9)) as AppImage, { project: 'main', target: 'esp32s3' })).toBeNull();
  });
  it('the switch takes only the node firmware for the hub chip', () => {
    expect(nodeImageProblem(node, 'esp32s3-n16r8')).toBeNull();
    expect(nodeImageProblem(parseAppImage(image('main', 9)) as AppImage, 'esp32s3')).toBe('notNode');
    expect(nodeImageProblem(parseAppImage(image('rbgrid_node', 0)) as AppImage, 'esp32s3')).toBe('chip');
  });
  it('only hub fw 1.3.1+ on an ESP32-S3', () => {
    expect(nodeSwitchBlocked('esp32s3-n16r8', '1.3.1')).toBeNull();
    expect(nodeSwitchBlocked('esp32s3', '1.4.0')).toBeNull();
    expect(nodeSwitchBlocked('esp32-wrover-psram', '1.3.1')).toBe('chip');
    expect(nodeSwitchBlocked('esp32s3', '1.3.0')).toBe('old');
    expect(nodeSwitchBlocked('esp32s3', undefined)).toBe('old');
  });
  it('hub refusals in words', () => {
    const e = (code: string) => ({ response: { status: 400, data: { error_code: code, message: 'x' } } });
    expect(hubOtaFailText(e('NODE_IMAGE'))).toMatch(/node firmware|прошивка удалённого узла/);
    expect(hubOtaFailText(e('NOT_NODE_IMAGE'))).toMatch(/isn't the RBgrid node|не прошивка удалённого узла/);
    expect(hubOtaFailText(e('OTHER'))).toBe('x');
  });
});

describe('hub → node: the step', () => {
  beforeEach(() => mockOta.mockReset());
  // root 03.12: the history survives only on the statistics chip; node 2.0 reuses the internal stats region.
  it.each([
    ['external', /остаётся|хранится на внешнем чипе памяти/, /будет перезаписана/],
    ['internal', /будет перезаписана/, /хранится на внешнем чипе памяти, узел его не трогает/],
    [null, /только на плате с внешним чипом памяти/, /будет перезаписана/],
  ])('the confirm says what happens to the history (stats_media %s)', async (media, says, never) => {
    const { container } = render(<ConfirmProvider><HubToNodeSection target="esp32s3-n16r8" version="1.3.1" busy={false} statsMedia={media} /></ConfirmProvider>);
    if (media === 'internal') expect(screen.getByText(/будет перезаписана/)).toBeTruthy(); // warned before any click
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [fileOf(image('rbgrid_node', 9))] } });
    fireEvent.click(await screen.findByRole('button', { name: /^(Turn into a node|Превратить в узел)$/ }));
    const dlg = await screen.findByRole('dialog');
    expect(dlg.textContent).toMatch(says);
    expect(dlg.textContent).not.toMatch(never);
    expect(dlg.textContent).toMatch(/Точки, тариф, настройки, Wi-Fi и токены/);
  });
  it('an ESP32 hub says why; an older hub shows nothing', () => {
    view('esp32-wrover-psram');
    expect(screen.getByText(/only an ESP32-S3 hub|только хаб на ESP32-S3/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /node firmware|прошивку узла/ })).toBeNull();
  });
  it('older hub firmware: no step', () => {
    const { container } = view('esp32s3', '1.3.0');
    expect(container.textContent).toBe('');
  });
  it('a hub file is refused; the node file goes with X-FW-Role node after the confirmation; the after-screen does not wait', async () => {
    mockOta.mockResolvedValue({ status: 'ok', message: '', partition: 'ota_1', role: 'node' });
    const { container } = view();
    const input = container.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [fileOf(image('main', 9), 'hub.bin')] } });
    expect(await screen.findByText(/isn't the RBgrid node firmware|не прошивка удалённого узла/)).toBeTruthy();
    fireEvent.change(input, { target: { files: [fileOf(image('rbgrid_node', 9))] } });
    fireEvent.click(await screen.findByRole('button', { name: /^(Turn into a node|Превратить в узел)$/ }));
    const dlg = await screen.findByRole('dialog');
    expect(dlg.textContent).toMatch(/2 minutes|2 минуты/);
    fireEvent.click(screen.getAllByRole('button', { name: /^(Turn into a node|Превратить в узел)$/ }).pop()!);
    await waitFor(() => expect(mockOta).toHaveBeenCalled());
    expect(mockOta.mock.calls[0][1]).toMatchObject({ role: 'node' });
    expect(await screen.findByText(/is now a node|теперь удалённый узел/)).toBeTruthy();
    expect(screen.getByText(/Pair a node|Сопрячь узел/)).toBeTruthy();
  });
});

describe('hub → ESPHome', () => {
  const esp = image('rbgrid-hub', 9, 300_000);
  const espImg = parseAppImage(esp) as AppImage;
  const hub = { project: 'main', target: 'esp32s3-n16r8' };
  beforeEach(() => mockOta.mockReset());

  it('the 1.3.1 layout tag is found anywhere in the image', () => {
    expect(hasEsphomeTag(esp)).toBe(true);
    expect(hasEsphomeTag(image('rbgrid-hub', 9))).toBe(false);
    const almost = new Uint8Array(image('rbgrid-hub', 9, 1000));
    almost[1000 + ESPHOME_LAYOUT_TAG.length - 1] = 0x30;
    expect(hasEsphomeTag(almost.buffer)).toBe(false);
  });
  it('the switch takes another project with the tag for the hub chip, as the hub does', () => {
    expect(esphomeImageProblem(espImg, true, hub)).toBeNull();
    expect(esphomeImageProblem(espImg, false, hub)).toBe('esphomeOld');
    expect(esphomeImageProblem(parseAppImage(image('main', 9)) as AppImage, true, hub)).toBe('notEsphome');
    expect(esphomeImageProblem(parseAppImage(image('rbgrid_node', 9)) as AppImage, true, hub)).toBe('notEsphome');
    expect(esphomeImageProblem(parseAppImage(image('rbgrid-hub', 0)) as AppImage, true, hub)).toBe('chip');
    expect(esphomeImageProblem(parseAppImage(image('rbgrid-hub', 0)) as AppImage, true, { project: 'main', target: 'esp32-wrover-psram' })).toBeNull();
  });
  it('an ESPHome file in the ordinary update points to the step', () => {
    expect(imageProblem(espImg, hub, true)).toBe('esphomeImage');
    expect(imageProblem(espImg, hub, false)).toBe('project');
  });
  it('hub fw 1.3.1+, both chips', () => {
    expect(esphomeSwitchBlocked('1.3.1')).toBeNull();
    expect(esphomeSwitchBlocked('1.3.0')).toBe('old');
    expect(esphomeSwitchBlocked(undefined)).toBe('old');
    expect(render(<ConfirmProvider><HubToEsphomeSection target="esp32s3" version="1.3.0" busy={false} /></ConfirmProvider>).container.textContent).toBe('');
  });
  it('refusals in words', () => {
    const e = (code: string) => ({ response: { status: 400, data: { error_code: code, message: 'x' } } });
    expect(hubOtaFailText(e('NOT_ESPHOME_IMAGE'))).toMatch(/isn't RBgrid for ESPHome|не RBgrid для ESPHome/);
    expect(hubOtaFailText(e('ESPHOME_TOO_OLD'))).toMatch(/older than 1\.3\.1|старше 1\.3\.1/);
    expect(hubOtaFailText(e('OTHER_PROJECT'))).toMatch(/Move this hub to ESPHome|Перевести хаб на ESPHome/);
  });
  it('an older ESPHome file is stopped before sending; 1.3.1 goes with X-FW-Role esphome; the after-screen does not wait', async () => {
    mockOta.mockResolvedValue({ status: 'ok', message: 'flashed, rebooting', partition: 'ota_1', role: 'esphome' });
    const { container } = render(<ConfirmProvider><HubToEsphomeSection target="esp32-wrover-psram" version="1.3.1" project="main" busy={false} /></ConfirmProvider>);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [fileOf(image('rbgrid-hub', 0), 'old.ota.bin')] } });
    expect(await screen.findByText(/1\.3\.1 or later\. Earlier|1\.3\.1 или новее\. Ранние/)).toBeTruthy();
    fireEvent.change(input, { target: { files: [fileOf(image('rbgrid-hub', 0, 4000), 'rbgrid-esphome-esp32-v1.3.1.ota.bin')] } });
    fireEvent.click(await screen.findByRole('button', { name: /^(Move to ESPHome|Перевести на ESPHome)$/ }));
    const dlg = await screen.findByRole('dialog');
    expect(dlg.textContent).toMatch(/won't answer|не ответит/);
    fireEvent.click(screen.getAllByRole('button', { name: /^(Move to ESPHome|Перевести на ESPHome)$/ }).pop()!);
    await waitFor(() => expect(mockOta).toHaveBeenCalled());
    expect(mockOta.mock.calls[0][1]).toMatchObject({ role: 'esphome' });
    expect(await screen.findByText(/restarting as an ESPHome device|перезапускается устройством ESPHome/)).toBeTruthy();
    expect(screen.getByText(/rbgrid-hub-xxxxxx/)).toBeTruthy();
  });
});

describe('the hub restarts before its reply gets out', () => {
  const esp = () => fileOf(image('rbgrid-hub', 0, 4000), 'rbgrid-esphome-esp32-v1.3.1.ota.bin');
  beforeEach(() => { mockOta.mockReset(); mockVersion.mockReset(); setGoneTimingForTests(300, 50); });
  afterAll(() => setGoneTimingForTests(30_000, 3_000));
  const start = async () => {
    const { container } = render(<ConfirmProvider><HubToEsphomeSection target="esp32-wrover-psram" version="1.3.1" project="main" busy={false} /></ConfirmProvider>);
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [esp()] } });
    fireEvent.click(await screen.findByRole('button', { name: /^(Move to ESPHome|Перевести на ESPHome)$/ }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getAllByRole('button', { name: /^(Move to ESPHome|Перевести на ESPHome)$/ }).pop()!);
  };
  it('the whole file went, no reply, the hub stays silent: switched', async () => {
    mockOta.mockImplementation((_b: unknown, o: { onProgress: (p: number) => void }) => { o.onProgress(1); return new Promise(() => undefined); });
    mockVersion.mockRejectedValue(new Error('Network Error'));
    await start();
    expect(await screen.findByText(/File sent\. The hub is writing it|Файл отправлен\. Хаб записывает/)).toBeTruthy();
    expect(await screen.findByText(/restarting as an ESPHome device|перезапускается устройством ESPHome/, undefined, { timeout: 3000 })).toBeTruthy();
  });
  it('no reply but the hub still answers: keeps waiting, then the refusal shows', async () => {
    let refuse: (e: unknown) => void = () => undefined;
    mockOta.mockImplementation((_b: unknown, o: { onProgress: (p: number) => void }) => { o.onProgress(1); return new Promise((_r, j) => { refuse = j; }); });
    mockVersion.mockResolvedValue({ version: '1.3.1' });
    await start();
    await new Promise((r) => setTimeout(r, 700));
    expect(screen.queryByText(/restarting as an ESPHome device|перезапускается устройством ESPHome/)).toBeNull();
    refuse({ response: { status: 400, data: { error_code: 'ESPHOME_TOO_OLD', message: 'x' } } });
    expect(await screen.findByText(/older than 1\.3\.1|старше 1\.3\.1/)).toBeTruthy();
  });
  it('the request breaks after the whole file and the hub is gone: switched; the hub still there: the error', async () => {
    mockOta.mockImplementation((_b: unknown, o: { onProgress: (p: number) => void }) => { o.onProgress(1); return Promise.reject(new Error('Network Error')); });
    mockVersion.mockRejectedValue(new Error('Network Error'));
    await start();
    expect(await screen.findByText(/restarting as an ESPHome device|перезапускается устройством ESPHome/)).toBeTruthy();
  });
  it('the request breaks before the whole file went: the error, even with the hub silent', async () => {
    mockOta.mockImplementation((_b: unknown, o: { onProgress: (p: number) => void }) => { o.onProgress(0.4); return Promise.reject(new Error('Network Error')); });
    mockVersion.mockRejectedValue(new Error('Network Error'));
    await start();
    expect(await screen.findByText(/(Failed|Не удалось): Network Error/)).toBeTruthy();
  });
});

/** 30.11, .167: an S3 hub on fw 1.3.1 reported hw_profile «esp32-wrover-psram»; the app refused its S3 files. */
describe('a hub that does not say its chip', () => {
  beforeEach(() => mockOta.mockReset());
  it('no chip check in the app: the hub decides', () => {
    const hub = { project: 'main', target: null };
    expect(imageProblem(parseAppImage(image('main', 9)) as AppImage, hub)).toBeNull();
    expect(nodeImageProblem(parseAppImage(image('rbgrid_node', 9)) as AppImage, null)).toBeNull();
    expect(esphomeImageProblem(parseAppImage(image('rbgrid-hub', 9)) as AppImage, true, hub)).toBeNull();
  });
  it('the node step shows on 1.3.1; «only ESP32-S3» only for a hub known to be ESP32', () => {
    expect(nodeSwitchBlocked(null, '1.3.1')).toBeNull();
    expect(nodeSwitchBlocked('esp32', '1.3.1')).toBe('chip');
    expect(nodeSwitchBlocked('esp32s3', '1.3.1')).toBeNull();
    expect(nodeSwitchBlocked(null, '1.3.0')).toBe('old');
  });
  it('an S3 ESPHome file is offered to move', async () => {
    const { container } = render(<ConfirmProvider><HubToEsphomeSection target={null} version="1.3.1" project="main" busy={false} /></ConfirmProvider>);
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [fileOf(image('rbgrid-hub', 9, 4000), 'rbgrid-esphome-esp32s3-v1.3.1.ota.bin')] } });
    expect(await screen.findByRole('button', { name: /^(Move to ESPHome|Перевести на ESPHome)$/ })).toBeTruthy();
    expect(screen.queryByText(/another chip|другого чипа/)).toBeNull();
  });
  it("the hub's own file refusals read in the app's words", () => {
    const e = (code: string) => ({ response: { status: 400, data: { error_code: code, message: 'raw' } } });
    expect(hubOtaFailText(e('WRONG_CHIP'))).toMatch(/another chip|другого чипа/);
    expect(hubOtaFailText(e('NOT_OTA_IMAGE'))).toMatch(/no firmware description|нет описания прошивки/);
  });
});
