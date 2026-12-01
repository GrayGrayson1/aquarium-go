// @vitest-environment node
/**
 * Chunk 23 (ADR-0059), lane "guide" — B-234 (o): the guide's timers count only the time the page is on screen
 * (`visibleTimeout`), and a touch on a reading that moves is a swipe, not the water step's tap (`isSwipe`). B-234 (a):
 * a waiting step's fix is pointed at without dimming (`fixAim`). B-232 (a): the water step's spotlight finds the
 * card's Water tab when the card is on another tab.
 */
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { visibleTimeout, type VisibilitySource } from '@/ui/tutorial/visibleTimer';
import { isSwipe, SWIPE_PX } from '@/ui/tutorial/guideFix';
import { fixAim, guideAim, SHOW_ME, type GuideScreen } from '@/ui/tutorial/guideTargets';

/** A page whose visibility the test sets. */
function page(state: 'visible' | 'hidden' = 'visible') {
  const fns = new Set<() => void>();
  const doc: VisibilitySource & { set(s: 'visible' | 'hidden'): void; listeners(): number } = {
    visibilityState: state,
    addEventListener: (_t, fn) => void fns.add(fn),
    removeEventListener: (_t, fn) => void fns.delete(fn),
    set(s) {
      (this as { visibilityState: string }).visibilityState = s;
      for (const f of [...fns]) f();
    },
    listeners: () => fns.size,
  };
  return doc;
}

describe('B-234 (o): the guide’s timers pause in a hidden tab', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const now = () => Date.now();

  it('on screen throughout: runs at its time, once, and lets go of the page', () => {
    const doc = page();
    const fn = vi.fn();
    visibleTimeout(fn, 3500, doc, now);
    vi.advanceTimersByTime(3499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(doc.listeners()).toBe(0);
  });

  it('hidden part-way: the time hidden doesn’t count, and it runs on from where it was', () => {
    const doc = page();
    const fn = vi.fn();
    visibleTimeout(fn, 3500, doc, now);
    vi.advanceTimersByTime(1000);
    doc.set('hidden');
    vi.advanceTimersByTime(60_000); // a minute in another tab
    expect(fn).not.toHaveBeenCalled();
    doc.set('visible');
    vi.advanceTimersByTime(2499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('started in a hidden tab: waits for the page to show; a visible event twice doesn’t run it twice', () => {
    const doc = page('hidden');
    const fn = vi.fn();
    visibleTimeout(fn, 2500, doc, now);
    vi.advanceTimersByTime(10_000);
    expect(fn).not.toHaveBeenCalled();
    doc.set('visible');
    doc.set('visible');
    vi.advanceTimersByTime(2500);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('called off: never runs, hidden or not', () => {
    const doc = page();
    const fn = vi.fn();
    const stop = visibleTimeout(fn, 1000, doc, now);
    doc.set('hidden');
    stop();
    doc.set('visible');
    vi.advanceTimersByTime(5000);
    expect(fn).not.toHaveBeenCalled();
    expect(doc.listeners()).toBe(0);
  });

  it('with no page to watch (a node test), a plain timeout', () => {
    const fn = vi.fn();
    visibleTimeout(fn, 100, null, now);
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('B-234 (o): a swipe on a reading is not the water step’s tap', () => {
  it('a touch that stays put is a tap; one that moves past SWIPE_PX is a swipe', () => {
    expect(SWIPE_PX).toBe(10);
    expect(isSwipe(0, 0)).toBe(false);
    expect(isSwipe(6, 6)).toBe(false); // a finger's wobble
    expect(isSwipe(0, -11)).toBe(true); // scrolling the readings
    expect(isSwipe(8, 8)).toBe(true);
  });
});

const screen = (p: Partial<GuideScreen> = {}): GuideScreen => ({ panel: null, popover: null, tool: 'none', tankCardOpen: false, mobile: false, ...p });

describe('B-234 (a): the fix the guide offers is what its spotlight points at', () => {
  it('its own button, never dimmed (the step is still a wait)', () => {
    expect(fixAim('card', screen())).toEqual({ candidates: [SHOW_ME], dim: false, hand: true });
    expect(fixAim('panel', screen({ panel: 'tanks' }))).toEqual({ candidates: [SHOW_ME], dim: false, hand: true });
    expect(fixAim('feed', screen())).toEqual({ candidates: [SHOW_ME], dim: false, hand: true });
  });

  it('a feed fix: the food to pick once the picker is open, then the tool’s instructions', () => {
    expect(fixAim('feed', screen({ popover: 'food' })).candidates[0]).toMatch(/\.ag-foodlist \.ag-food/);
    expect(fixAim('feed', screen({ popover: 'target_food' })).dim).toBe(false);
    expect(fixAim('feed', screen({ tool: 'feed' }))).toEqual({ candidates: ['.ag-toolhint'], dim: false, hand: false });
  });
});

describe('B-232 (a): the water step on another of the card’s tabs', () => {
  it('points at the reading, else any reading, else the card’s Water tab', () => {
    const a = guideAim('water', 'tank-card-toggle', 'betta', screen({ tankCardOpen: true }))!;
    expect(a.candidates).toEqual(['[data-testid="tank-card"] [data-param="temp"]', '[data-testid="tank-card"] [data-param]', '[data-testid="tank-card"] [role="tab"][data-tab="water"]']);
  });
});
