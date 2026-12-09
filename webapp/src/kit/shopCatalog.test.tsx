import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { fetchCatalog, parseCatalog } from './shopCatalog';
import { KitConfiguratorPage } from './KitConfiguratorPage';
import sample from './catalog-sample-20261125.json';

const rpc = (result: unknown) => ({ jsonrpc: '2.0', id: null, result });
const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);

describe('the shop catalog (live prices, operator 02.12)', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; window.location.hash = ''; });

  it('reads result.items; an "error" member (HTTP 200), no items or a broken item is not a catalog', () => {
    expect(parseCatalog(rpc(sample))?.items.std_ui1_60.price.value).toBe(19.9);
    expect(parseCatalog({ jsonrpc: '2.0', error: { code: 200, message: 'Odoo Server Error' } })).toBeNull();
    expect(parseCatalog(rpc({ items: {} }))).toBeNull();
    expect(parseCatalog(rpc({ items: { x: { product_id: 1, name: 'x', price: { value: 0, text: '$0' } } } }))).toBeNull();
    expect(parseCatalog(null)).toBeNull();
  });

  it('asks with a JSON-RPC POST and no credentials; a failed or broken answer gives null', async () => {
    const f = jest.fn(() => ok(rpc(sample)));
    global.fetch = f as never;
    expect((await fetchCatalog('https://shop.test/c'))?.items.std_ui1_60).toBeTruthy();
    const [url, init] = (f.mock.calls[0] as unknown) as [string, RequestInit];
    expect(url).toBe('https://shop.test/c');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(JSON.parse(String(init.body))).toEqual({ jsonrpc: '2.0', method: 'call', params: {}, id: null });
    global.fetch = jest.fn(() => Promise.reject(new TypeError('CORS'))) as never;
    expect(await fetchCatalog()).toBeNull();
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) } as Response)) as never;
    expect(await fetchCatalog()).toBeNull();
  });

  it('the page: live prices with their source line; a product the shop left out is «not in the shop», not in the subtotal', async () => {
    const live = JSON.parse(JSON.stringify(sample));
    live.items.std_ui1_60.price = { value: 25, text: '$25.00' };
    const keys = Object.keys(live.items);
    global.fetch = jest.fn(() => ok(rpc(live))) as never;
    window.location.hash = '#/kit';
    const { unmount } = render(<KitConfiguratorPage />);
    expect(screen.getByTestId('kit-price-source').textContent).toMatch(/Получаем актуальные цены/);
    expect(screen.getAllByTestId('kit-price-loading').length).toBeGreaterThan(0);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByTestId('kit-price-source').textContent).toMatch(/^Цены в долларах США, с shop\.rbamp\.com.*обычно выше/);
    expect(screen.queryAllByTestId('kit-price-loading').length).toBe(0);
    expect(screen.queryAllByText('сейчас нет в магазине').length).toBe(0);
    unmount();

    // Every key gone but one: the lines whose product is missing say so and the note counts them.
    const one = rpc({ items: { [keys[keys.length - 1]]: live.items[keys[keys.length - 1]] } });
    global.fetch = jest.fn(() => ok(one)) as never;
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getAllByText('сейчас нет в магазине').length).toBeGreaterThan(0);
    expect(screen.getByText(/Строки, которых сейчас нет в магазине \(\d+\), не входят в сумму и в корзину\./)).toBeTruthy();
  });

  it('the page: the shop does not answer → the snapshot, with its date', async () => {
    global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch'))) as never;
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const src = screen.getByTestId('kit-price-source').textContent ?? '';
    expect(src).toMatch(/^Цены на 25 нояб\.? 2026( г\.)?, в долларах США; актуальные — на shop\.rbamp\.com/);
    expect(screen.queryAllByText('сейчас нет в магазине').length).toBe(0);
  });

  // The invariant the operator's check broke (02.12, kit-total): the shown total is the sum of the shown line prices,
  // in whole cents. The default house is the operator's set: hub, BASIC 5 ch, 4× clamp 20 A, 1× clamp 100 A.
  const centsOf = (txt: string | null) => { const m = /^\$(\d+)\.(\d\d)$/.exec((txt ?? '').trim()); if (!m) throw new Error(`not a price: ${txt}`); return Number(m[1]) * 100 + Number(m[2]); };
  const shownLines = () => screen.getAllByTestId('kit-line-price').map((e) => centsOf(e.textContent));
  const shownTotal = () => centsOf(screen.getByTestId('kit-total').textContent);
  const withHub = () => {
    const c = JSON.parse(JSON.stringify(sample));
    c.items.hub_mini = { product_id: 221, template_id: 90, name: 'RBgrid Mini Hub', url: '/shop/rbgrid-mini-hub-90', price: { value: 4.99, text: '$4.99' } };
    return c;
  };

  it('total ≡ the sum of the shown line prices, the hub included: the operator\'s set gives $36.93', async () => {
    global.fetch = jest.fn(() => ok(rpc(withHub()))) as never;
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(shownLines()).toEqual([499, 1399, 1436, 359]);
    expect(shownTotal()).toBe(3693);
    expect(shownTotal()).toBe(shownLines().reduce((a, b) => a + b, 0));
    expect(screen.getByText('Итого, ориентировочно')).toBeTruthy();
    expect(screen.queryByTestId('kit-total-no-hub')).toBeNull();
    expect(screen.getByRole('link', { name: '$4.99' }).getAttribute('href')).toMatch(/^https:\/\/shop\.rbamp\.com\/shop\/rbgrid-mini-hub-90\?/);
    expect(screen.getByTestId('kit-hub-note').textContent).toBe('−$1 в корзине: один раз на заказ, в котором есть модуль rbAmp, отдельной строкой. Итог показывает корзина.');
    expect(screen.queryByText(/Хаб и всё, что магазин добавит|Mini Hub — он добавляется в магазине/)).toBeNull();
    expect(screen.getByText('Доставка и скидки на заказ добавляются в магазине.')).toBeTruthy();
  });

  it('the invariant holds on every quick-start household', async () => {
    global.fetch = jest.fn(() => ok(rpc(withHub()))) as never;
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const chips = screen.getAllByRole('button').filter((b) => b.classList.contains('MuiChip-root'));
    expect(chips.length).toBeGreaterThan(3);
    for (const c of chips) {
      fireEvent.click(c);
      expect(shownTotal()).toBe(shownLines().reduce((a, b) => a + b, 0));
    }
  });

  it('the shop does not answer: the total is the sum WITHOUT the hub, and says so', async () => {
    global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch'))) as never;
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(shownLines()).toEqual([1399, 1436, 359]);
    expect(shownTotal()).toBe(3194);
    expect(screen.getByTestId('kit-total-no-hub').textContent).toBe('Без Mini Hub: цена не загружена.');
    expect(screen.queryByTestId('kit-hub-note')).toBeNull();
  });
});
