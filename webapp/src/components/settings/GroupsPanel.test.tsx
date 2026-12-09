import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GroupsPanel, nextGroupId } from './GroupsPanel';

const mockSave = jest.fn();
const mockPatchUnit = jest.fn();
// Group 1 «Kitchen» holds two points; group 3 was deleted earlier and point 0103 still says 3.
const mockUnits = [
  { unit_id: '0101', group_id: 1, role_trunk: 1 },
  { unit_id: '0102', group_id: 1 },
  { unit_id: '0103', group_id: 3 },
  { unit_id: '0104' },
];
jest.mock('../../core', () => ({
  useCapabilities: () => ({ limits: { nameBytes: 23 } }),
  useConfigShadow: () => ({ reported: { units: mockUnits } }),
  useDeviceSession: () => ({ patchUnit: mockPatchUnit }),
}));
jest.mock('../../hooks/useDeviceGroups', () => ({
  MAX_GROUPS: 16,
  useDeviceGroups: () => ({ groups: [{ id: 1, name: 'Kitchen' }, { id: 2, name: 'Garage' }], names: new Map(), supported: true, save: mockSave }),
}));

describe('GroupsPanel: a group number is never given again while anything carries it', () => {
  beforeEach(() => { mockSave.mockReset().mockResolvedValue(undefined); mockPatchUnit.mockReset().mockResolvedValue(undefined); });

  it('nextGroupId: past every group and every point group_id; the lowest free one only past 255', () => {
    expect(nextGroupId([], [])).toBe(1);
    expect(nextGroupId([1, 2], [3])).toBe(4);
    expect(nextGroupId([1], [])).toBe(2);
    expect(nextGroupId([255], [1, 2])).toBe(3);
    expect(nextGroupId(Array.from({ length: 255 }, (_, i) => i + 1), [])).toBe(0);
  });

  it('a new group does not adopt the points of a deleted one', async () => {
    render(<GroupsPanel />);
    fireEvent.click(screen.getByRole('button', { name: /^(Add group|Добавить группу)$/ }));
    expect(screen.getByLabelText(/Group 4 name|Название группы 4/)).toBeTruthy();
  });

  it('Save takes the points of a removed group out of it first, then sends the list', async () => {
    render(<GroupsPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Kitchen/ }));
    expect(screen.getByText(/Save takes them out of the group|при сохранении они выйдут из группы/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^(Save|Сохранить)$/ }));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith([{ id: 2, name: 'Garage' }]));
    expect(mockPatchUnit.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['0101', { group_id: 0, role_trunk: 0 }],
      ['0102', { group_id: 0, role_trunk: 0 }],
    ]);
    expect(mockPatchUnit.mock.invocationCallOrder[1]).toBeLessThan(mockSave.mock.invocationCallOrder[0]);
  });
});
