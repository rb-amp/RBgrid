import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ConfirmProvider } from '../common/ConfirmDialog';
import { HubToNodeSection, hubOtaFailText } from './HubToNodeSection';
import { imageProblem, nodeImageProblem, nodeSwitchBlocked, parseAppImage, AppImage } from './hubFw';

const mockOta = jest.fn();
jest.mock('../../core', () => ({ useDeviceSession: () => ({ transport: { kind: 'direct', postOta: (...a: unknown[]) => mockOta(...a) } }) }));

/** A minimal ESP app image head: magic, chip id, app desc with project. */
function image(project: string, chip: number): ArrayBuffer {
  const b = new Uint8Array(512);
  const dv = new DataView(b.buffer);
  b[0] = 0xe9; dv.setUint16(12, chip, true); dv.setUint32(32, 0xabcd5432, true);
  const put = (off: number, s: string) => { for (let i = 0; i < s.length; i++) b[off + i] = s.charCodeAt(i); };
  put(48, '2.0'); put(80, project); put(112, '10:00:00'); put(128, 'Nov 28 2026'); put(144, 'v5.5.1');
  return b.buffer;
}
const fileOf = (buf: ArrayBuffer, name = 'rbgrid-node2-esp32s3_v2.0.bin') => {
  const f = new File([buf], name);
  Object.defineProperty(f, 'arrayBuffer', { value: async () => buf });
  return f;
};
const view = (hw = 'esp32s3-n16r8', version = '1.3.1') =>
  render(<ConfirmProvider><HubToNodeSection hwProfile={hw} version={version} busy={false} /></ConfirmProvider>);

describe('hub → node: checks', () => {
  const node = parseAppImage(image('rbgrid_node', 9)) as AppImage;
  it('the node firmware in the ordinary update points to the switch step', () => {
    expect(imageProblem(node, { project: 'main', hwProfile: 'esp32s3-n16r8' })).toBe('nodeImage');
    expect(imageProblem(parseAppImage(image('main', 9)) as AppImage, { project: 'main', hwProfile: 'esp32s3' })).toBeNull();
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
