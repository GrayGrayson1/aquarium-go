/**
 * chunk 23 (B-234 h, finding B-21) — over an open phone sheet the toast stack shows one toast at a time (two covered
 * the last 110 px of the sheet's list); the one the normal stack would have shown beside it waits without going
 * stale, so nothing is lost that the two-toast stack would have shown.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { heldBack, isStale, maxToasts, pickShown, STALE_MS } from '@/ui/hud/toastQueue';

type K = 'info' | 'market' | 'warning' | 'danger';
const e = (key: string, kind: K, born: number) => ({ key, kind, born, texts: [key] });

describe('B-21: one toast at a time over a phone sheet', () => {
  it('the most on screen: 1 over a phone sheet, else 2 on a phone and 3 on a computer (one less beside the stale banner)', () => {
    expect(maxToasts({ phone: true, oneAtATime: true, staleBanner: false })).toBe(1);
    expect(maxToasts({ phone: true, oneAtATime: true, staleBanner: true })).toBe(1);
    expect(maxToasts({ phone: true, oneAtATime: false, staleBanner: false })).toBe(2);
    expect(maxToasts({ phone: true, oneAtATime: false, staleBanner: true })).toBe(1);
    expect(maxToasts({ phone: false, oneAtATime: false, staleBanner: false })).toBe(3);
    expect(maxToasts({ phone: false, oneAtATime: false, staleBanner: true })).toBe(2);
  });

  it('holds back the toast the two-toast stack would have shown, and only that one', () => {
    const list = [e('a', 'info', 0), e('b', 'market', 10), e('c', 'info', 20)];
    const shown = pickShown(list, new Set(), 1);
    expect(shown.map((x) => x.key)).toEqual(['b']); // (market outranks info)
    expect(heldBack(list, shown, { phone: true, staleBanner: false })).toEqual(['a']);
    // beside the stale banner a phone shows one anyway: nothing is held
    expect(heldBack(list, shown, { phone: true, staleBanner: true })).toEqual([]);
    // the slot frees: the held one goes up, and the next in line is held
    const next = pickShown([list[0], list[2]], new Set(), 1);
    expect(next.map((x) => x.key)).toEqual(['a']);
    expect(heldBack([list[0], list[2]], next, { phone: true, staleBanner: false })).toEqual(['c']);
  });

  it('routine news held back does not go stale; once let go it has the usual wait again', () => {
    const t = e('tip', 'info', 0);
    const none = new Set<string>();
    expect(isStale(t, STALE_MS + 1, none)).toBe(true); // the old rule: never shown within 9 s
    expect(isStale(t, STALE_MS + 1, none, STALE_MS + 1)).toBe(false); // held until now
    expect(isStale(t, 20_000, none, 12_000)).toBe(false);
    expect(isStale(t, 12_000 + STALE_MS + 1, none, 12_000)).toBe(true);
    // shown once, or a warning: never stale
    expect(isStale(t, 60_000, new Set(['tip']))).toBe(false);
    expect(isStale(e('w', 'warning', 0), 60_000, none)).toBe(false);
  });

  it('Toasts.tsx uses the rules: one at a time over any phone sheet, the held ones fresh', () => {
    const s = readFileSync(new URL('../../src/ui/hud/Toasts.tsx', import.meta.url), 'utf8');
    expect(s).toMatch(/const oneAtATime = headerOnly \|\| \(phone && screen === 'game' && sheetUp\);/);
    expect(s).toMatch(/const max = maxToasts\(\{ phone, oneAtATime, staleBanner: stale \}\);/);
    expect(s).toMatch(/const holding = oneAtATime \? heldBack\(eligible, shown, \{ phone, staleBanner: stale \}\) : \[\];/);
    expect(s.match(/isStale\(e, now, shownAt\.current, heldAt\(e\.key, now\)\)/g)?.length).toBe(2);
  });
});
