import { firstTouch, tagAli, tagShop, NO_CAPTURE } from './outbound';

describe('configurator outbound tags (site canon)', () => {
  it('first touch from ?ft= (search or hash), cleaned; never rbgrid.io; else the sentinel', () => {
    expect(firstTouch({ search: '?ft=Google', hash: '#/kit' })).toBe('google');
    expect(firstTouch({ search: '', hash: '#/kit?p=x&ft=forum.example' })).toBe('forum.example');
    expect(firstTouch({ search: '?ft=rbgrid.io', hash: '' })).toBe(NO_CAPTURE);
    expect(firstTouch({ search: '', hash: '#/kit' })).toBe(NO_CAPTURE);
  });
  it('shop links get source / medium / campaign, the kit list stays', () => {
    const u = new URL(tagShop('https://shop.rbamp.com/kit?i=221x1,basic_sct_ui3x1&src=rbgrid.io', 'google'));
    expect(u.searchParams.get('i')).toBe('221x1,basic_sct_ui3x1');
    expect(u.searchParams.get('utm_source')).toBe('google');
    expect(u.searchParams.get('utm_medium')).toBe('referral');
    expect(u.searchParams.get('utm_campaign')).toBe('cross-site-rbgrid');
  });
  it('AliExpress links get aff_platform', () => {
    expect(new URL(tagAli('https://www.aliexpress.com/item/1.html')).searchParams.get('aff_platform')).toBe('rbgrid');
  });
});
