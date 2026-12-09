/**
 * Demo: the language chosen in «Settings → Interface» stays. The switch remounts the tree (I18nProvider keys it by
 * language), DeviceLanguage with it — it must not re-apply «the browser's» language in the demo (live demo 1.3.7:
 * Deutsch flashed for 30 ms, then English again).
 */
import React from 'react';
import { render, act } from '@testing-library/react';

jest.mock('../services/connection', () => ({ isDemo: () => true, getBaseUrl: () => '', deviceSameOrigin: () => false }));
jest.mock('../core', () => ({
  useConfigShadow: () => ({ reported: { language: 'EN' }, load: () => Promise.resolve() }),
  useCapabilities: () => ({ endpoints: [], languageEnum: [] }),
}));
jest.mock('../core/auth/authWiring', () => ({ tokenStore: { authHeader: () => ({}) } }));

/* eslint-disable import/first */
import { DeviceLanguage } from './DeviceLanguage';
import { I18nProvider } from './I18nProvider';
import { chooseDemoLang, getLang, registerCatalog, setLang } from './i18n';
/* eslint-enable import/first */

describe('DeviceLanguage in the demo', () => {
  afterEach(async () => { await act(async () => { await setLang('en'); }); localStorage.clear(); });

  it('keeps the reader\'s choice through the remount and remembers it for the next visit', async () => {
    registerCatalog({ code: 'de', label: 'Deutsch', intl: 'de-DE', phrases: { 'ui.title': 'Oberfläche' } });
    render(<I18nProvider><DeviceLanguage /></I18nProvider>);
    await act(async () => { await chooseDemoLang('de'); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(getLang()).toBe('de');
    expect(localStorage.getItem('rbgrid.hubLang')).toBe('de');
  });
});
