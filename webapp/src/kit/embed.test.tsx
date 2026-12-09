import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { shareBase, shareUrl } from './embed';
import { KitConfiguratorPage } from './KitConfiguratorPage';


// No network in tests: the shop's live catalog never answers (prices stay «loading»); a test that needs the prices
// makes it fail and waits for the snapshot (shopCatalog.ts).
const realFetch = global.fetch;
beforeEach(() => { global.fetch = jest.fn(() => new Promise(() => undefined)) as never; });
afterAll(() => { global.fetch = realFetch; });

describe('configurator inside the site page', () => {
  it('takes only rbgrid.io (or localhost) as the page to share', () => {
    expect(shareBase('https://www.rbgrid.io/ru/kit?x=1#a')).toBe('https://www.rbgrid.io/ru/kit');
    expect(shareBase('https://rbgrid.io/kit')).toBe('https://rbgrid.io/kit');
    expect(shareBase('http://localhost:4321/kit')).toBe('http://localhost:4321/kit');
    expect(shareBase('https://evil.example/kit')).toBeNull();
    expect(shareBase('http://www.rbgrid.io/kit')).toBeNull();
    expect(shareBase('javascript:alert(1)')).toBeNull();
    expect(shareBase(null)).toBeNull();
  });

  it('copy link gives the site page when the frame was given share=', () => {
    window.location.hash = '#/kit?share=' + encodeURIComponent('https://www.rbgrid.io/kit');
    expect(shareUrl('ABC')).toBe('https://www.rbgrid.io/kit?p=ABC');
    window.location.hash = '#/kit';
    expect(shareUrl('ABC')).toMatch(/#\/kit\?p=ABC$/);
  });

  it('until the shop cart opens, the main button goes to the tagged catalog', () => {
    window.location.hash = '#/kit?ft=google';
    render(<KitConfiguratorPage />);
    const a = screen.getByRole('link', { name: /catalog at shop\.rbamp\.com|Каталог на shop\.rbamp\.com/ });
    const href = a.getAttribute('href') ?? '';
    expect(href).toMatch(/^https:\/\/shop\.rbamp\.com\/shop\?/);
    expect(href).toContain('utm_source=google');
    expect(href).toContain('utm_campaign=cross-site-rbgrid');
    expect(screen.queryByRole('link', { name: /Add to cart|В корзину/ })).toBeNull();
  });

  it('built with REACT_APP_KIT_CART_LIVE=true: the cart button carries the kit (hub 221x1 + catalog keys), tagged', async () => {
    process.env.REACT_APP_KIT_CART_LIVE = 'true';
    global.fetch = jest.fn(() => Promise.reject(new TypeError('no network in tests'))) as never;
    window.location.hash = '#/kit?ft=google';
    try {
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.queryByRole('link', { name: /catalog at shop\.rbamp\.com|Каталог на shop\.rbamp\.com/ })).toBeNull();
    const cart = screen.getAllByRole('link').find((x) => (x.getAttribute('href') ?? '').startsWith('https://shop.rbamp.com/kit?'));
    const u = new URL(cart?.getAttribute('href') ?? '');
    expect(u.searchParams.get('i')).toMatch(/^221x1(,[a-z0-9_]+x\d+)+$/);
    expect(u.searchParams.get('src')).toBe('rbgrid.io');
    expect(u.searchParams.get('utm_source')).toBe('google');
    } finally { delete process.env.REACT_APP_KIT_CART_LIVE; }
  });
});

describe('on the public /kit page', () => {
  it('no «prototype» chip anywhere; in the frame no second title, standalone keeps the title', () => {
    window.location.hash = '#/kit';
    const { unmount } = render(<KitConfiguratorPage />);
    expect(screen.queryByText(/^(prototype|прототип)$/i)).toBeNull();
    expect(screen.getByRole('heading', { name: /Build your kit|Соберите свой комплект/ })).toBeTruthy();
    unmount();
    const parent = Object.getOwnPropertyDescriptor(window, 'parent');
    Object.defineProperty(window, 'parent', { configurable: true, value: { postMessage: jest.fn() } });
    try {
      render(<KitConfiguratorPage />);
      expect(screen.queryByText(/^(prototype|прототип)$/i)).toBeNull();
      expect(screen.queryByRole('heading', { name: /Build your kit|Соберите свой комплект/ })).toBeNull();
    } finally {
      if (parent) Object.defineProperty(window, 'parent', parent);
    }
  });

  it('the AliExpress store link carries aff_platform=rbgrid and data-ali-dest', () => {
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    fireEvent.click(screen.getByRole('button', { name: /AliExpress/ }));
    const a = within(screen.getByRole('dialog')).getByRole('link', { name: /AliExpress/ });
    const u = new URL(a.getAttribute('href') ?? '');
    expect(u.hostname).toBe('www.aliexpress.com');
    expect(u.pathname).toContain('/store/1950989/');
    expect(u.searchParams.get('aff_platform')).toBe('rbgrid');
    expect(a.getAttribute('data-ali-dest')).toBe('store-kit-builder');
  });
});

describe('price form ratified by commerce 29.11', () => {
  it('an indicative total, never a bare «Total»; priced lines link to the tagged product card; no ribbon line', async () => {
    window.location.hash = '#/kit?ft=google';
    global.fetch = jest.fn(() => Promise.reject(new TypeError('no network in tests'))) as never;
    render(<KitConfiguratorPage />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText(/^(Subtotal, indicative|Итого, ориентировочно)$/)).toBeTruthy();
    expect(screen.queryByText(/^(Total|Итого)$/)).toBeNull();
    expect(screen.getByTestId('kit-price-source').textContent).toMatch(/^(Prices as of|Цены на) 25/);
    const price = screen.getAllByRole('link', { name: /^\$\d+\.\d\d$/ })[0];
    const u = new URL(price.getAttribute('href') ?? '');
    expect(u.origin).toBe('https://shop.rbamp.com');
    expect(u.pathname).toMatch(/^\/shop\//);
    expect(u.searchParams.get('utm_source')).toBe('google');
    expect(screen.queryByText(/Ribbon|шлейф/i)).toBeNull();
  });

  it('cables come with the modules: the third basis note, not a kit line and no price (operator 30.11)', () => {
    window.location.hash = '#/kit';
    render(<KitConfiguratorPage />);
    const note = screen.getByText(/The cables that connect the modules come with the modules\.|Кабели для подключения модулей идут вместе с модулями\./);
    const notes = Array.from(note.parentElement?.children ?? []).slice(1).map((e) => e.textContent ?? '');
    expect(notes).toHaveLength(3);
    expect(notes[2]).toContain(note.textContent ?? '');
    expect(screen.getAllByText(/cable|кабел/i)).toHaveLength(1);
  });
});

describe('the five households by name in ?p=', () => {
  it('opens /kit?p=carpark as the car park', () => {
    window.location.hash = '#/kit?p=carpark';
    render(<KitConfiguratorPage />);
    expect((screen.getByRole('textbox', { name: /Project name|Название проекта/ }) as HTMLInputElement).value).toMatch(/car park|стоянк/i);
  });
});
