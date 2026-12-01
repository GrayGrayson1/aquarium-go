/**
 * chunk 23 (ADR-0059, B-234 a, finding C-3) — the button of a guide step that waits on friends, when its words name a
 * fix. The step said "Friends won’t visit until Finn is doing better. Finn is starving — feed him micro pellets right
 * away." above its own button, "Open Tanks". The button now does what the line says, as the tank card's and the
 * bell's lines do (`fixForAttention`: "Feed", "Target feed", "Buy food", "Water change", "Repair"…), and with no line
 * to go on it opens the tank card, as the words then say. Also the rule that tells a swipe from a tap (B-234 o).
 * Pure but for the fix links' own reads (tests/sim/ui-c23-guide-wait.test.ts). OWNER: lane "guide".
 */
import type { GameState } from '@/types';
import { getWaterReport } from '@/sim/water';
import { fixForAttention, type FixLink } from '../common/fixLinks';
import { safe } from '../common/safe';
import type { GuideWait } from './guideText';

/** What the button says and does when the line names nothing it can do: the tank card, on its animals. */
const OPEN_CARD = 'Open the tank card';

/** A wait's fix, worked out at most once a second (the coach re-renders with every tick; the link reads the water report). */
const FIX_EVERY_MS = 1000;
let fixCache: { key: string; at: number; link: FixLink | null } | null = null;

/**
 * The fix for a wait about a tank (null: the wait isn't about a tank, or has its own button, the Market). The tank's
 * line is a water one or an animal one, as the tank says (`statusSource`); a line the guide found itself (an animal
 * very hungry, `guideWait`) is the animals'.
 */
export function waitFix(g: GameState, w: GuideWait | null, nowMs = 0): FixLink | null {
  if (!w || w.action || !w.tankId) return null;
  const tank = g.tanks[w.tankId];
  if (!tank) return null;
  const fallback: FixLink = { label: OPEN_CARD, to: { kind: 'card', tankId: tank.id, tab: 'life', fix: 'residents' } };
  if (!w.reason) return fallback;
  const source = w.reason === tank.cache?.statusReason ? tank.cache.statusSource ?? 'animals' : 'animals';
  const key = `${g.saveId}|${tank.id}|${source}|${w.reason}`;
  if (nowMs && fixCache && fixCache.key === key && nowMs - fixCache.at < FIX_EVERY_MS) return fixCache.link ?? fallback;
  const report = source === 'water' || source === 'animals' ? safe('getWaterReport', () => getWaterReport(g, tank.id), null) : null;
  const link = safe('fixForAttention', () => fixForAttention(g, tank, { source, text: w.reason! }, report), null);
  if (nowMs) fixCache = { key, at: nowMs, link };
  return link ?? fallback;
}

/** A touch that moves this far (CSS px) from where it went down is a swipe (scrolling the card), not a tap. */
export const SWIPE_PX = 10;

export function isSwipe(dx: number, dy: number): boolean {
  return dx * dx + dy * dy > SWIPE_PX * SWIPE_PX;
}
