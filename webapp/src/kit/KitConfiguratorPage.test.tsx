import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { KitConfiguratorPage, projectFromAnswers, exampleFrame, setOption, setExport, presetProject } from './KitConfiguratorPage';
import { decodeProject, encodeProject } from './project';


// No network in tests: the shop's live catalog never answers (prices stay «loading»); a test that needs the prices
// makes it fail and waits for the snapshot (shopCatalog.ts).
const realFetch = global.fetch;
beforeEach(() => { global.fetch = jest.fn(() => new Promise(() => undefined)) as never; });
afterAll(() => { global.fetch = realFetch; });

describe('KitConfiguratorPage (prototype, demo build)', () => {
  it('answers place the first nodes', () => {
    const p = projectFromAnswers(3, ['solar', 'ev', 'heatpump']);
    expect(p.phases).toBe(3);
    expect(p.sources.map((s) => s.role)).toEqual(['MAIN_SUPPLY', 'RENEWABLE_SOURCE']);
    expect(p.sources[0].exports).toBe(true);
    expect(p.circuits.find((c) => c.role === 'HEATING_COOLING')?.poles).toBe(3);
    expect(decodeProject(encodeProject(p))?.circuits.length).toBe(p.circuits.length);
  });

  it('opens on a house, options switch elements on and off, presets rebuild, both views', () => {
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    expect(screen.getByText(/^(Your kit|Комплект)$/)).toBeTruthy();
    expect(screen.getAllByText(/BASIC/).length).toBeGreaterThan(0);
    const solar = screen.getByRole('checkbox', { name: /Solar panels|Солнечные панели/ });
    expect((solar as HTMLInputElement).checked).toBe(false);
    fireEvent.click(solar);
    expect(screen.queryAllByText(/STD-UI1( meter with| с датчиком)/).length).toBe(0); // solar alone: no STD (operator 25.11)
    fireEvent.click(screen.getByRole('checkbox', { name: /Export to the grid is counted|Учитывать отдачу/ }));
    expect(screen.getAllByText(/STD-UI1( meter with| с датчиком)/).length).toBe(2); // input + solar line
    fireEvent.click(screen.getByRole('button', { name: /3-phase house|Трёхфазный дом/ }));
    expect(screen.getByText(/a BASIC channel per phase|канал BASIC на каждой фазе/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /all three phases|всем трём фазам/ }));
    expect(screen.getAllByText(/STD-U3I3/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /^(Panel|Щит)$/ }));
    expect(screen.getByText(/One rail holds|На одной рейке/)).toBeTruthy();
  });

  it('the flow frame: direction only when the input counts both ways', () => {
    const plain = exampleFrame(projectFromAnswers(1, ['heatpump']));
    expect(plain.gridHasDirection).toBe(false);
    expect(plain.solar).toBeNull();
    expect(plain.loads.some((l) => l.synthetic)).toBe(true);
    const sun = exampleFrame(setOption(projectFromAnswers(1, []), 'solar', true));
    expect(sun.gridHasDirection).toBe(false); // solar without counted export: BASIC input
    expect(sun.solar).toBeGreaterThan(0);
    expect(exampleFrame(setExport(projectFromAnswers(1, ['solar']), true)).gridHasDirection).toBe(true);
    expect(projectFromAnswers(1, ['solar']).sources.every((s) => s.exports)).toBe(true); // the solar preset counts export
  });

  it('a group is a block you can fill: add a group, add a point into it, the flow folds it', () => {
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    fireEvent.click(screen.getByRole('button', { name: /^(Add a group|Добавить группу)$/ }));
    expect(screen.getByRole('textbox', { name: /Group name|Название группы/ })).toBeTruthy();
    expect(screen.getByText(/No points yet|Точек пока нет/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Add a point to this group|Добавить точку в эту группу/ }));
    fireEvent.click(screen.getByRole('button', { name: /^(Done|Готово)$/ }));
    expect(screen.queryByText(/No points yet|Точек пока нет/)).toBeNull();
    const p = projectFromAnswers(1, ['heatpump']);
    const g = { id: 'g1', name: 'Garage' };
    const f = exampleFrame({ ...p, groups: [g], circuits: p.circuits.map((c, i) => (i === 0 ? { ...c, group: 'g1' } : c)) });
    expect(f.groups?.[0]).toMatchObject({ id: 'g1', name: 'Garage' });
    expect(f.groups?.[0].ids.length).toBe(1);
    // with its own feeder point the group card reads the feeder, members don't add on top
    const fed = exampleFrame({ ...p, groups: [{ ...g, feeder: { amps: 32, poles: 1, phase: 1 } }], circuits: p.circuits.map((c, i) => (i === 0 ? { ...c, group: 'g1' } : c)) });
    expect(fed.groups?.[0].trunk).toBe('feeder-g1');
    expect(fed.house).toBeCloseTo(f.house + 0.25, 2);
  });

  it('AliExpress: the kit as a list to add by hand, with where each piece goes', () => {
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    fireEvent.click(screen.getByRole('button', { name: /Buy on AliExpress|Купить на AliExpress/ }));
    const dlg = screen.getByRole('dialog');
    expect(dlg.textContent).toMatch(/BASIC/);
    expect(dlg.textContent).toMatch(/SCT-013/);
    expect(dlg.textContent).toMatch(/Input|Ввод/);
  });

  it('the site\'s households open by name: ?preset=<name> (site names too)', () => {
    expect(presetProject('heatpump-ev')!.phases).toBe(3);
    expect(presetProject('workshop')).toMatchObject({ phases: 3, billing: true });
    expect(presetProject('carpark')!.circuits.filter((c) => c.role === 'EV_CHARGING').length).toBe(3);
    expect(presetProject('nope')).toBeNull();
  });
});
