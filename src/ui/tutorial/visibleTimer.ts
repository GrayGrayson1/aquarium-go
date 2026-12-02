/**
 * chunk 23 (B-234 o) — a timeout that counts only the time the page is on screen. The guide's timers (the put-away of
 * a card its button opened, the water step's reading, a done line) ran on in a hidden tab, so a player who came back
 * found the card gone, the reading counted and the line over, none of it seen. Hidden, the time left is kept; visible
 * again, it runs on from there. `doc` and `now` are for tests (tests/sim/ui-c23-guide-timers.test.ts). OWNER: lane "guide".
 */
export interface VisibilitySource {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
}

/** Run `fn` once the page has been visible for `ms` in all. Returns the way to call it off. */
export function visibleTimeout(
  fn: () => void,
  ms: number,
  doc: VisibilitySource | null = typeof document === 'undefined' ? null : document,
  now: () => number = () => performance.now(),
): () => void {
  let left = ms;
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let over = false;
  const start = () => {
    since = now();
    timer = setTimeout(() => {
      timer = null;
      stop();
      fn();
    }, Math.max(0, left));
  };
  const pause = () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    left -= now() - since;
  };
  const onChange = () => {
    if (over) return;
    if (doc?.visibilityState === 'hidden') pause();
    else if (timer === null) start();
  };
  function stop() {
    if (over) return;
    over = true;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    doc?.removeEventListener('visibilitychange', onChange);
  }
  doc?.addEventListener('visibilitychange', onChange);
  if (doc?.visibilityState !== 'hidden') start();
  return stop;
}
