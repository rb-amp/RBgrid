import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { parseDynPrice, parseRules, parsePriceLog, parseSignal, DynPriceError, ruleWire } from '../../core/dynprice/api';
import { makeDeviceClock } from '../../core/deviceTime';
import { liveRate } from '../../economics/costRate';
import { dynPricePatch, zonesFor, DynPriceForm } from './DynPriceForm';
import { ruleProblem, NEW_RULE_ID, PriceRulesPanel } from './PriceRulesPanel';
import { ConfirmProvider } from '../common/ConfirmDialog';
import { buildPriceLogCsv, provText } from './PriceLogCard';
import { priceTicks } from './PriceChart';
import { priceStateSev, shownProviders, PriceStatus } from './PriceStatus';
import dynprice from '../../core/dynprice/fixtures/dynprice.json';
import rules from '../../core/dynprice/fixtures/rules.json';
import signal from '../../core/dynprice/fixtures/signal.json';

const doc = parseDynPrice(dynprice);
const utc = makeDeviceClock('UTC0');

describe('dynamic prices UI rules (fw 1.2.0, root dynprice-webapp)', () => {
  it('sends only what changed; a token only when typed', () => {
    const d = { ...doc.settings, token: '', backup_token: '' };
    expect(dynPricePatch(doc.settings, d)).toEqual({});
    expect(dynPricePatch(doc.settings, { ...d, markup: 0.02, floor_buy: 0 })).toEqual({ markup: 0.02, floor_buy: 0 });
    expect(dynPricePatch(doc.settings, { ...d, token: 'x' })).toEqual({ token: 'x' });
  });

  it('zones: the network provider\'s; with two, only those both serve; none for HA alone', () => {
    expect(zonesFor(doc.providers, 'energy_charts', 'ha').map((z) => z.id)).toContain('NL');
    const both = zonesFor(doc.providers, 'nordpool', 'elprisetjustnu').map((z) => z.id);
    expect(both).toEqual(['SE1', 'SE2', 'SE3', 'SE4']);
    expect(zonesFor(doc.providers, 'ha', 'none')).toEqual([]);
  });

  it('a zone in another currency than the plan is said, and blocks saving', () => {
    const se = { ...doc, settings: { ...doc.settings, source: 'nordpool', backup_source: 'none', zone: 'SE3' } };
    render(<DynPriceForm doc={se} canWrite onSave={jest.fn()} />);
    expect(screen.getByText(/priced in SEK, the plan in EUR|в SEK, а план в EUR/)).toBeTruthy();
  });

  it('a hub refusal names the field', async () => {
    const onSave = jest.fn().mockRejectedValue(new DynPriceError('zone currency differs', 400, 'zone'));
    render(<DynPriceForm doc={doc} canWrite onSave={onSave} />);
    fireEvent.click(screen.getByLabelText(/Bill at the hourly mean|Считать по среднему за час/));
    fireEvent.click(screen.getByRole('button', { name: /^(Save|Сохранить)$/ }));
    expect(await screen.findByText(/refused «Price zone»|не принял «Ценовая зона»/)).toBeTruthy();
    expect(onSave).toHaveBeenCalledWith({ hourly_mean: true });
  });

  it('rules: name, levels and periods are checked before the hub sees them', () => {
    const r = parseRules(rules).rules;
    expect(r.map(ruleProblem)).toEqual([null, null, null]);
    expect(ruleProblem({ ...r[1], off_above: 0.1 })).toMatch(/off|выключения/);
    expect(ruleProblem({ ...r[0], periods: 97 })).toMatch(/96/);
    expect(ruleProblem({ ...r[0], name: ' ' })).toBeTruthy();
    // A new rule goes out without id: the hub numbers it (core 1.3.2, never a freed id).
    expect(ruleWire({ ...r[0], id: NEW_RULE_ID })).not.toHaveProperty('id');
    expect(ruleWire(r[0])).toHaveProperty('id', r[0].id);
  });

  it('price log CSV: hub time, numbers as numbers, provenance in words', () => {
    const csv = buildPriceLogCsv(parsePriceLog({ currency: 'EUR', cols: ['from', 'buy', 'sell', 'prov'], rows: [[1794273300, -0.0123, null, 'backup+hourly_mean']] }), utc);
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^2026-11-10 01:15[;,]-0[.,]0123[;,][;,]/);
    expect(provText('backup+hourly_mean')).toMatch(/backup|запасн/);
  });

  it('axis ticks cover negative prices and include zero', () => {
    const tk = priceTicks(-0.05, 0.71);
    expect(tk[0]).toBeLessThanOrEqual(-0.05);
    expect(tk[tk.length - 1]).toBeGreaterThanOrEqual(0.71);
    expect(tk).toContain(0);
  });

  it('a negative dynamic price is a price, not «no plan»', () => {
    const r = liveRate({ dynamic: true, price_state: 'ok', buy_rate: -0.02, buy_rate_all_in: -0.01, sell_rate: -0.03, currency: 'EUR' });
    expect(r).toMatchObject({ buy: -0.01, sell: -0.03, gross: true });
    expect(liveRate({ buy_rate: 0, sell_rate: 0 }).buy).toBeNull();
  });

  it('status: state in words, provider, attribution verbatim', () => {
    expect(priceStateSev('plan_fallback')).toBe('error');
    expect(shownProviders(doc).map((p) => p.id)).toEqual(['energy_charts', 'ha']);
    render(<PriceStatus doc={doc} signal={parseSignal(signal)} clock={utc} fmtRate={(v) => v.toFixed(4)} />);
    expect(screen.getByText(/Price from the primary provider|Цена от основного поставщика/)).toBeTruthy();
    expect(screen.getByText('Bundesnetzagentur | SMARD.de / Energy-Charts (CC BY 4.0)').closest('a')?.getAttribute('href')).toBe('https://api.energy-charts.info/');
  });

  it('a re-read with the same settings keeps the user\'s edits (price_gen moves, rules poll)', () => {
    const { rerender } = render(<DynPriceForm doc={doc} canWrite onSave={jest.fn()} />);
    fireEvent.click(screen.getByLabelText(/Bill at the hourly mean|Считать по среднему за час/));
    rerender(<DynPriceForm doc={parseDynPrice(dynprice)} canWrite onSave={jest.fn()} />);
    expect((screen.getByLabelText(/Bill at the hourly mean|Считать по среднему за час/) as HTMLInputElement).checked).toBe(true);
    const rd = parseRules(rules);
    const view = (d: typeof rd) => <ConfirmProvider><PriceRulesPanel doc={d} clock={utc} fmtRate={String} canWrite onSaveRules={jest.fn()} onSaveSignal={jest.fn()} /></ConfirmProvider>;
    const r2 = render(view(rd));
    fireEvent.click(r2.getAllByLabelText(/«Cheap now» below|«Сейчас дёшево» ниже/)[0]);
    r2.rerender(view(parseRules(rules)));
    expect((r2.getAllByLabelText(/«Cheap now» below|«Сейчас дёшево» ниже/)[0] as HTMLInputElement).checked).toBe(false);
  });

  it('rule ids are the hub\'s: a new rule is numbered by the hub, a freed id is never given again (core 1.3.2)', () => {
    const { demoPrices } = require('../../mock/demoPrices');
    const ids = () => (demoPrices.rules().rules as { id: number }[]).map((x) => x.id);
    const cur = parseRules(demoPrices.rules()).rules;
    const last = cur[cur.length - 1];
    demoPrices.setRules({ rules: cur.slice(0, -1).map(ruleWire) });          // the last rule deleted
    const back = parseRules(demoPrices.rules()).rules;
    demoPrices.setRules({ rules: [...back.map(ruleWire), ruleWire({ ...last, id: NEW_RULE_ID, name: 'New' })] });
    expect(ids().slice(-1)[0]).toBeGreaterThan(last.id);
    demoPrices.setRules({ rules: parseRules(demoPrices.rules()).rules.map(ruleWire) });  // an edit keeps the ids
    expect(ids().slice(-1)[0]).toBeGreaterThan(last.id);
  });

  it('a new rule from the panel goes out with no id of its own', async () => {
    const onSaveRules = jest.fn().mockResolvedValue(undefined);
    const rd = parseRules(rules);
    render(<ConfirmProvider><PriceRulesPanel doc={rd} clock={utc} fmtRate={String} canWrite onSaveRules={onSaveRules} onSaveSignal={jest.fn()} /></ConfirmProvider>);
    fireEvent.click(screen.getByRole('button', { name: /^(Add a window|Add rule|Добавить)/ }));
    fireEvent.change(screen.getByRole('textbox', { name: /Name|Название|Имя/ }), { target: { value: 'Pump' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^(Save|Сохранить)$/ }).slice(-1)[0]);
    await waitFor(() => expect(onSaveRules).toHaveBeenCalled());
    const sent = onSaveRules.mock.calls[0][0] as { id: number; name: string }[];
    expect(sent).toHaveLength(rd.rules.length + 1);
    expect(ruleWire(sent[sent.length - 1] as never)).not.toHaveProperty('id');
  });

  it('a rule name is limited in bytes, as the hub stores it', () => {
    const r = parseRules(rules).rules[0];
    expect(ruleProblem({ ...r, name: 'Бойлер ночью' })).toBeNull(); // 23 bytes
    expect(ruleProblem({ ...r, name: 'Бойлер ночью!' })).toMatch(/23/);
  });
});
