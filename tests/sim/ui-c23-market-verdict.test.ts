// @vitest-environment node
/**
 * chunk 23 (lane market, item 2; ADR-0059 O2, the owner: "Show the verdict on each card") — a shop card's verdict is
 * the offer page's own (`previewAddition`) for the best of the player's tanks of its water, and it is worked out once
 * per shop state, not on every render.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, type ScenarioRecipe } from '@/dev/scenario';
import { RECIPE_FORMAT, RECIPE_VERSION } from '@/dev/scenario/recipe';
import { previewAddition } from '@/sim/compat';
import { cardVerdicts, cardVerdictStats, offerCardVerdict, VERDICT_HOURS } from '@/ui/panels/market/cardVerdict';

const build = (recipe: Omit<ScenarioRecipe, 'format' | 'version'>): GameState =>
  buildScenario({ format: RECIPE_FORMAT, version: RECIPE_VERSION, ...recipe }, { fixtures: FIXTURES, now: 1_700_000_000_000 }).state;

/** One tank with a male betta; the shop has a male betta, and neon tetras. */
function bettaShop(extraTank = false): GameState {
  return build({
    name: 'c23 verdicts',
    shop: { money: 5_000 },
    tanks: [
      { name: 'Betta Home', size: 'g10', water: 'freshwater_tropical', animals: [{ species: 'betta', sex: 'male', names: ['Ember'] }] },
      ...(extraTank ? [{ name: 'Spare', size: 'g20L', water: 'freshwater_tropical' as const }] : []),
    ],
    market: {
      clearStock: true,
      offers: [
        { species: 'betta', sex: 'male' },
        { species: 'neon_tetra', count: 6 },
        { species: 'ocellaris_clownfish' },
      ],
    },
  });
}
const offerOf = (g: GameState, species: string) => g.market.stock.find((o) => o.speciesId === species)!;
const tankNamed = (g: GameState, name: string) => Object.values(g.tanks).find((t) => t.name === name)!;

describe('chunk 23 O2: each shop card shows the offer page’s verdict', () => {
  it('a second male betta is the page’s verdict for the only tank: a danger one', () => {
    const g = bettaShop();
    const o = offerOf(g, 'betta');
    const page = previewAddition(g, tankNamed(g, 'Betta Home').id, { speciesId: o.speciesId, creatures: o.creatures }).verdict;
    expect(['high_risk', 'incompatible']).toContain(page);
    expect(offerCardVerdict(g, o)).toEqual({ verdict: page, tankId: tankNamed(g, 'Betta Home').id, tankName: 'Betta Home' });
  });

  it('with an empty tank of the same water too, the card shows the best of them', () => {
    const g = bettaShop(true);
    const o = offerOf(g, 'betta');
    const spare = tankNamed(g, 'Spare');
    const there = previewAddition(g, spare.id, { speciesId: o.speciesId, creatures: o.creatures }).verdict;
    const v = offerCardVerdict(g, o)!;
    expect(v.verdict).toBe(there);
    expect(v.tankName).toBe('Spare');
  });

  it('no tank of its water: no verdict (the card says what tank it needs)', () => {
    const g = bettaShop();
    expect(offerCardVerdict(g, offerOf(g, 'ocellaris_clownfish'))).toBeNull();
  });

  it('is worked out once per shop state: not again for the same state, again when a tank’s animals change or time passes', () => {
    const g = bettaShop();
    const stock = g.market.stock;
    const first = cardVerdicts(g, stock);
    const runs = cardVerdictStats.runs;
    // (the panel refreshes with a fresh copy of the same world several times a second)
    for (let i = 0; i < 5; i++) expect(cardVerdicts(structuredClone(g), stock)).toEqual(first);
    expect(cardVerdictStats.runs).toBe(runs);
    // the betta leaves its tank: worked out again, and now a good fit
    const ember = Object.values(g.creatures).find((c) => c.name === 'Ember')!;
    ember.status = 'sold';
    const after = cardVerdicts(g, stock);
    expect(cardVerdictStats.runs).toBe(runs + stock.length);
    expect(['excellent', 'usually_compatible']).toContain(after.get(offerOf(g, 'betta').id)?.verdict);
    // a few game hours later: again
    g.clock.hour += VERDICT_HOURS;
    cardVerdicts(g, stock);
    expect(cardVerdictStats.runs).toBe(runs + 2 * stock.length);
  });
});
