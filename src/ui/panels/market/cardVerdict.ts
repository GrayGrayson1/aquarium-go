/**
 * chunk 23 (lane market, item 2; ADR-0059 O2, the owner: "Show the verdict on each card") — the verdict a shop card
 * shows: the one the offer's page shows on its destination tiles (`previewAddition` for the offer's animals, the
 * whole offer as the page picks it at first), for the best of the player's tanks of the right water (the page's own
 * `suitable` list and its eager cap, TILE_PREVIEWS). So a High risk with the animals already in every tank shows before
 * the offer is opened; "Fits my tanks" keeps its meaning (water and tank size).
 *
 * The cost: a preview per card and tank is too slow to run on every render of a big shop (the panel refreshes several
 * times a second). `cardVerdicts` keeps each offer's answer while what it depends on is the same.
 *
 * What it depends on (review 1 of chunk 23, finding 1: a key of the residents, the water and the temperature alone
 * left the card on its old verdict after a lid, a decor piece, equipment or the pH changed, for as long as the game
 * was paused): the offer's own animals and, for each of ITS suitable tanks only, a fingerprint of everything
 * `previewAddition` reads of that tank. The fingerprint is built from the tank's compat context itself (`tankContext`:
 * the lid, the habitat from the decor, flow and light from the equipment, pH, salinity, maturity, pods, algae, age,
 * purpose, substrate, stinging pieces, clutches…) and its residents as compat members, rounded exactly as the compat
 * engine's own cache rounds them (`signature` in `src/sim/compat/index.ts`), plus what that cache leaves to the tank
 * size (dims, glass, space). Within the engine's rounding the page keeps its cached answer until the engine's cache is emptied, and the card
 * follows that too (`compatCacheEpoch`); so whenever the page gets a different answer, the card does. A
 * change in a tank that isn't one of an offer's suitable tanks leaves that offer alone (finding 6). Pure over the
 * state; node-safe.
 */
import type { CompatVerdict, GameState, ShopOffer, Tank } from '@/types';
import { compatCacheEpoch, previewAddition } from '@/sim/compat';
import { tankContext, tankMembers } from '@/sim/compat/context';
import { fitsEnvironment } from '@/sim/compat/salinity';
import { withResidentIndex } from '@/sim/residents';
import { findSpecies } from '@/data/species';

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

const r1 = (v: number | undefined | null) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) : 'n');
const r2 = (v: number | undefined | null) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 2) : 'n');

/**
 * What a preview reads of one tank, as a key: its compat context and its residents, rounded as the compat engine's
 * cache rounds them (so the card recomputes whenever the page could see something else), plus the context the
 * engine's cache key leaves to the tank's size and water (environment, tier, dims, glass, space).
 */
export function tankVerdictPrint(g: GameState, t: Tank): string {
  const ctx = tankContext(g, t);
  const h = ctx.habitat;
  const c = [
    t.id,
    t.tierId,
    ctx.environment,
    ctx.waterClass,
    ctx.gallons,
    `${ctx.dimsIn.l}x${ctx.dimsIn.w}x${ctx.dimsIn.h}`,
    ctx.purpose,
    ctx.substrate.kind,
    Math.round(ctx.substrate.depthCm),
    r1(h.hides),
    r1(h.cover),
    r1(h.sightBreak),
    r1(h.nitrateUptake),
    h.hasHost ? 1 : 0,
    ctx.corals,
    ctx.anemones,
    ctx.stinging ?? 0,
    ctx.flowIndex ?? 'n',
    ctx.lightLevel ?? 'n',
    r2(ctx.expectedTempC),
    ctx.salinitySG === null ? 'n' : Math.round(ctx.salinitySG * 1000),
    r1(ctx.pH),
    ctx.hasLid ? 1 : 0,
    Math.min(60, Math.floor(ctx.ageDays)),
    r1(ctx.bioMaturity),
    r1(ctx.pods),
    Math.round(ctx.algae / 5),
    Math.round(ctx.spaceCapUnits),
    Math.round(ctx.processCapUnits),
    (ctx.clutchSpecies ?? []).slice().sort().join('+'),
    ctx.glassMm ?? 0,
    ctx.material ?? '',
  ].join(':');
  const m = tankMembers(g, t.id)
    .map((x) => `${x.species.id}=${x.individuals.map((i) => `${i.id}/${i.sex[0]}/${i.adult ? 1 : 0}/${Math.round(i.sizeCm * 2)}`).join(',')}`)
    .sort()
    .join(';');
  return `${c}#${m}`;
}

/** The offer's own animals, as the preview reads them (a group partly bought by a club member is a different offer). */
function offerPrint(o: ShopOffer): string {
  return `${o.speciesId}:${o.creatures.map((c) => `${c.id}/${c.sex ?? ''}/${c.lifeStage ?? ''}/${Math.round((c.sizeCm ?? 0) * 2)}`).join(',')}`;
}

let unreadable = 0;

/** A small cache: an offer's verdict for one key. */
const cache = new Map<string, { key: string; epoch: number; v: CardVerdict | null }>();
/** How many previews ran (tests read it to see the cache work). */
export const cardVerdictStats = { runs: 0 };

/**
 * Every listed offer's verdict, by offer id: from the cache while the offer and its own suitable tanks read the same.
 * Offers no longer listed leave the cache.
 */
export function cardVerdicts(g: GameState, offers: readonly ShopOffer[]): Map<string, CardVerdict | null> {
  // (one residents index for the whole pass: each tank's context and members look its residents up several times)
  return withResidentIndex(g, () => {
    const prints = new Map<string, string>();
    const printOf = (t: Tank): string => {
      let p = prints.get(t.id);
      if (p === undefined) {
        try {
          p = tankVerdictPrint(g, t);
        } catch {
          // (a tank the context can't read: never cached, so the card asks again next time)
          p = `${t.id}:?${++unreadable}`;
        }
        prints.set(t.id, p);
      }
      return p;
    };
    const out = new Map<string, CardVerdict | null>();
    // (the confirmation review, note 1: the engine caches by rounded values, and the page asks it afresh once that
    // cache is emptied; so does the card. Note 2: the tank's name is part of what the card says.)
    const epoch = compatCacheEpoch();
    for (const o of offers) {
      const k = `${g.saveId ?? ''}|${offerPrint(o)}|${suitableTanks(g, o).map((t) => `${printOf(t)}~${t.name}`).join('|')}`;
      const hit = cache.get(o.id);
      if (hit && hit.key === k && hit.epoch === epoch) {
        out.set(o.id, hit.v);
        continue;
      }
      cardVerdictStats.runs++;
      const v = offerCardVerdict(g, o);
      cache.set(o.id, { key: k, epoch: compatCacheEpoch(), v });
      out.set(o.id, v);
    }
    if (cache.size > offers.length * 2 + 32) for (const id of [...cache.keys()]) if (!out.has(id)) cache.delete(id);
    return out;
  });
}
