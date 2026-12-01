/**
 * chunk 23 (lane market, item 2; ADR-0059 O2, the owner: "Show the verdict on each card") — the verdict a shop card
 * shows: the one the offer's page shows on its destination tiles (`previewAddition` for the offer's animals, the
 * whole offer as the page picks it at first), for the best of the player's tanks of the right water (the page's own
 * `suitable` list and its eager cap, TILE_PREVIEWS). So a High risk with the animals already in every tank shows before
 * the offer is opened; "Fits my tanks" keeps its meaning (water and tank size).
 *
 * The cost: a preview per card and tank is too slow to run on every render of a big shop (the panel refreshes several
 * times a second). `cardVerdicts` keeps each offer's answer while what it depends on is the same (the offer, the tanks
 * and who lives in them, their water class, size and temperature to the half degree, a VERDICT_HOURS stretch of
 * game time), so a shop is worked out again when a tank changes or every few game hours, not per frame. Pure over the state; node-safe.
 */
import type { CompatVerdict, GameState, ShopOffer, Tank } from '@/types';
import { previewAddition } from '@/sim/compat';
import { fitsEnvironment } from '@/sim/compat/salinity';
import { findSpecies } from '@/data/species';

/** Game hours a verdict is kept for while nothing it reads changes (what else a preview reads drifts slowly). */
export const VERDICT_HOURS = 4;

/** The page's eager tile previews (Shop.tsx TILE_PREVIEWS): the first this many suitable tanks. */
export const CARD_TANKS = 6;

const RANK: Record<CompatVerdict, number> = { excellent: 0, usually_compatible: 1, conditional: 2, high_risk: 3, incompatible: 4 };

export interface CardVerdict {
  verdict: CompatVerdict;
  /** The tank it is for (the best one). */
  tankId: string;
  tankName: string;
}

/** The tanks in the player's order (the page's `orderedTanks`), the ones the offer's water fits. */
function suitableTanks(g: GameState, offer: ShopOffer): Tank[] {
  const sp = findSpecies(offer.speciesId);
  if (!sp) return [];
  return g.tankOrder
    .map((id) => g.tanks[id])
    .filter((t): t is Tank => !!t && fitsEnvironment(sp, t.environment))
    .slice(0, CARD_TANKS);
}

/** One offer's verdict: the best of its suitable tanks (an early stop at Excellent). Null with no suitable tank. */
export function offerCardVerdict(g: GameState, offer: ShopOffer): CardVerdict | null {
  if (!offer.creatures.length) return null;
  let best: CardVerdict | null = null;
  for (const t of suitableTanks(g, offer)) {
    let v: CompatVerdict | null = null;
    try {
      v = previewAddition(g, t.id, { speciesId: offer.speciesId, creatures: offer.creatures }).verdict;
    } catch {
      v = null;
    }
    if (!v || !(v in RANK)) continue;
    if (!best || RANK[v] < RANK[best.verdict]) best = { verdict: v, tankId: t.id, tankName: t.name };
    if (v === 'excellent') break;
  }
  return best;
}

/** What a tank's verdicts depend on, as a key: its water, size, temperature (to 0.5 °C) and who lives there. */
function tankKey(g: GameState, t: Tank, residents: Map<string, string[]>): string {
  const temp = t.water?.tempC;
  return `${t.id}:${t.environment}:${t.waterClass}:${t.tierId}:${typeof temp === 'number' && Number.isFinite(temp) ? Math.round(temp * 2) : '-'}:${(residents.get(t.id) ?? []).join('.')}`;
}

/** The whole shop's key part that every offer shares: the tanks and their residents, and the stretch of game time. */
export function shopVerdictKey(g: GameState): string {
  const residents = new Map<string, string[]>();
  for (const c of Object.values(g.creatures)) {
    if (!c.tankId || (c.status !== 'alive' && c.status !== 'listed')) continue;
    const list = residents.get(c.tankId);
    // (the size class matters to who eats whom: a whole centimetre is enough)
    const tag = `${c.id}~${Math.round(c.sizeCm)}`;
    if (list) list.push(tag);
    else residents.set(c.tankId, [tag]);
  }
  for (const list of residents.values()) list.sort();
  const tanks = g.tankOrder.map((id) => g.tanks[id]).filter((t): t is Tank => !!t);
  return `${g.saveId ?? ''}|${Math.floor(g.clock.hour / VERDICT_HOURS)}|${tanks.map((t) => tankKey(g, t, residents)).join('|')}`;
}

/** A small cache: an offer's verdict for one shop key. */
const cache = new Map<string, { key: string; v: CardVerdict | null }>();
/** How many previews ran (tests read it to see the cache work). */
export const cardVerdictStats = { runs: 0 };

/**
 * Every listed offer's verdict, by offer id: from the cache when the shop's key and the offer are unchanged. Offers no
 * longer listed leave the cache.
 */
export function cardVerdicts(g: GameState, offers: readonly ShopOffer[]): Map<string, CardVerdict | null> {
  const key = shopVerdictKey(g);
  const out = new Map<string, CardVerdict | null>();
  for (const o of offers) {
    // (a group partly bought by a club member is a different offer to preview)
    const k = `${key}#${o.creatures.map((c) => c.id).join(',')}`;
    const hit = cache.get(o.id);
    if (hit && hit.key === k) {
      out.set(o.id, hit.v);
      continue;
    }
    cardVerdictStats.runs++;
    const v = offerCardVerdict(g, o);
    cache.set(o.id, { key: k, v });
    out.set(o.id, v);
  }
  if (cache.size > offers.length * 2 + 32) for (const id of [...cache.keys()]) if (!out.has(id)) cache.delete(id);
  return out;
}
