// @vitest-environment node
/**
 * chunk 23 (lane market, item 2; ADR-0059 O2, the owner: "Show the verdict on each card") — a shop card's verdict is
 * the offer page's own (`previewAddition`) for the best of the player's tanks of its water, and it is worked out once
 * per shop state, not on every render. Review 1 (finding 1): it follows the page at once after a change to a tank that
 * the preview reads (the lid, the pH, a stinging piece), with no game time passing; (finding 6) a change in a tank that
 * isn't one of an offer's own tanks leaves that offer's answer alone.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, type ScenarioRecipe } from '@/dev/scenario';
import { RECIPE_FORMAT, RECIPE_VERSION } from '@/dev/scenario/recipe';
import { clearCompatCache, previewAddition } from '@/sim/compat';
import { getEquipmentDef } from '@/data/catalog/equipment';
import { cardVerdicts, cardVerdictStats, offerCardVerdict } from '@/ui/panels/market/cardVerdict';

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

  it('is worked out once per shop state: not again for the same state, again when a tank’s animals change or its age does', () => {
    const g = bettaShop();
    const stock = g.market.stock;
    const first = cardVerdicts(g, stock);
    const runs = cardVerdictStats.runs;
    // (the panel refreshes with a fresh copy of the same world several times a second)
    for (let i = 0; i < 5; i++) expect(cardVerdicts(structuredClone(g), stock)).toEqual(first);
    expect(cardVerdictStats.runs).toBe(runs);
    // the betta leaves its tank: worked out again for the offers of its water (the clownfish has no tank of its own)
    const ember = Object.values(g.creatures).find((c) => c.name === 'Ember')!;
    ember.status = 'sold';
    const after = cardVerdicts(g, stock);
    expect(cardVerdictStats.runs).toBe(runs + 2);
    expect(['excellent', 'usually_compatible']).toContain(after.get(offerOf(g, 'betta').id)?.verdict);
    // a day later (the tank's age, which the preview reads): again
    g.clock.hour += 24;
    cardVerdicts(g, stock);
    expect(cardVerdictStats.runs).toBe(runs + 4);
  });
});

describe('chunk 23 review 1: the card follows the page at once after a tank change, with no time passing', () => {
  const pageOf = (g: GameState, tankId: string, speciesId: string) => {
    const o = offerOf(g, speciesId);
    return previewAddition(g, tankId, { speciesId: o.speciesId, creatures: o.creatures }).verdict;
  };
  const cardOf = (g: GameState, speciesId: string) => cardVerdicts(g, g.market.stock).get(offerOf(g, speciesId).id)?.verdict;

  /** One empty 10-gallon tank, and a female betta in the shop (a jumper: she needs a lid). */
  const lidShop = () =>
    build({
      name: 'c23 verdict lid',
      shop: { money: 5_000 },
      tanks: [{ name: 'Spare', size: 'g10', water: 'freshwater_tropical' }],
      market: { clearStock: true, offers: [{ species: 'betta', sex: 'female' }] },
    });

  it('the lid taken off: the card says what the page says', () => {
    const g = lidShop();
    const tank = tankNamed(g, 'Spare');
    const before = cardOf(g, 'betta');
    expect(before).toBe(pageOf(g, tank.id, 'betta'));
    const lid = tank.equipment.find((e) => getEquipmentDef(e.defId)?.kind === 'lid');
    expect(lid).toBeTruthy();
    tank.equipment = tank.equipment.filter((e) => e !== lid);
    const page = pageOf(g, tank.id, 'betta');
    expect(page).not.toBe(before); // (the page sees the missing lid)
    expect(cardOf(g, 'betta')).toBe(page);
    // and put back: the card follows again
    tank.equipment = [...tank.equipment, lid!];
    expect(cardOf(g, 'betta')).toBe(pageOf(g, tank.id, 'betta'));
    expect(cardOf(g, 'betta')).toBe(before);
  });

  it('the pH changed: the card says what the page says', () => {
    const g = lidShop();
    const tank = tankNamed(g, 'Spare');
    const before = cardOf(g, 'betta');
    tank.water.pH = 4.6; // (a pH a betta can't take)
    const page = pageOf(g, tank.id, 'betta');
    expect(page).not.toBe(before);
    expect(page).toBe('high_risk');
    expect(cardOf(g, 'betta')).toBe(page);
  });

  it('a stinging decor piece added: the card says what the page says', () => {
    const g = build({
      name: 'c23 verdict sting',
      shop: { money: 5_000 },
      tanks: [{ name: 'Reef', size: 'g40B', water: 'reef' }],
      market: { clearStock: true, offers: [{ species: 'lined_seahorse', sex: 'female' }] },
    });
    const tank = tankNamed(g, 'Reef');
    const before = cardOf(g, 'lined_seahorse');
    expect(before).toBe(pageOf(g, tank.id, 'lined_seahorse'));
    tank.decor = [...tank.decor, { id: 'decor-c23-anemone', defId: 'bubble_tip_anemone', x: 0, y: 0, z: 0, rotY: 0, scale: 1, seed: 1 }];
    const page = pageOf(g, tank.id, 'lined_seahorse');
    expect(page).toBe('incompatible');
    expect(page).not.toBe(before);
    expect(cardOf(g, 'lined_seahorse')).toBe(page);
  });

  it('a change in a tank that isn’t one of an offer’s own tanks doesn’t work that offer out again', () => {
    const g = build({
      name: 'c23 verdict two waters',
      shop: { money: 5_000 },
      tanks: [
        { name: 'Fresh', size: 'g10', water: 'freshwater_tropical' },
        { name: 'Reef', size: 'g40B', water: 'reef' },
      ],
      market: { clearStock: true, offers: [{ species: 'betta', sex: 'female' }, { species: 'lined_seahorse', sex: 'female' }] },
    });
    const stock = g.market.stock;
    cardVerdicts(g, stock);
    const runs = cardVerdictStats.runs;
    // the reef tank changes: only the seahorse (its one offer of that water) is worked out again
    tankNamed(g, 'Reef').decor.push({ id: 'decor-c23-anemone', defId: 'bubble_tip_anemone', x: 0, y: 0, z: 0, rotY: 0, scale: 1, seed: 1 });
    cardVerdicts(g, stock);
    expect(cardVerdictStats.runs).toBe(runs + 1);
    // the fresh tank's pH: only the betta
    tankNamed(g, 'Fresh').water.pH = 4.6;
    cardVerdicts(g, stock);
    expect(cardVerdictStats.runs).toBe(runs + 2);
    // nothing changes: neither
    cardVerdicts(structuredClone(g), stock);
    expect(cardVerdictStats.runs).toBe(runs + 2);
  });

  it('the confirmation review, note 1: a value moved inside the engine’s rounding; once the engine asks afresh, so does the card', () => {
    const g = lidShop();
    const tank = tankNamed(g, 'Spare');
    tank.water.pH = 7.96;
    clearCompatCache();
    const before = cardOf(g, 'betta');
    expect(before).toBe(pageOf(g, tank.id, 'betta'));
    tank.water.pH = 8.04; // (the same tenth: the engine's cache answers as before, for the page and the card)
    expect(cardOf(g, 'betta')).toBe(pageOf(g, tank.id, 'betta'));
    clearCompatCache(); // (as the world does after a command)
    const page = pageOf(g, tank.id, 'betta');
    expect(page).not.toBe(before);
    expect(cardOf(g, 'betta')).toBe(page);
  });

  it('the confirmation review, note 2: a renamed tank is named on the card', () => {
    const g = lidShop();
    const tank = tankNamed(g, 'Spare');
    cardVerdicts(g, g.market.stock);
    tank.name = 'Betta Loft';
    const names = [...cardVerdicts(g, g.market.stock).values()].map((v) => v?.tankName).filter(Boolean);
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain('Spare');
  });
});
