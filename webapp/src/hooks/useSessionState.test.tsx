import { renderHook, act } from '@testing-library/react';
import { useSessionState } from './useLocalStorage';

/** 30.11: a resize across the phone / desktop layouts re-mounts a page; its choice must come back. */
describe('useSessionState', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('a re-mounted page gets the choice back', () => {
    const first = renderHook(() => useSessionState<string | null>('k.point', null));
    act(() => first.result.current[1]('EV2'));
    first.unmount();
    const again = renderHook(() => useSessionState<string | null>('k.point', null));
    expect(again.result.current[0]).toBe('EV2');
  });

  it('functional updates see the latest value', () => {
    const { result } = renderHook(() => useSessionState<string[]>('k.list', []));
    act(() => { result.current[1]((p) => [...p, 'A']); result.current[1]((p) => [...p, 'B']); });
    expect(result.current[0]).toEqual(['A', 'B']);
    expect(JSON.parse(window.sessionStorage.getItem('k.list') as string)).toEqual(['A', 'B']);
  });
});
