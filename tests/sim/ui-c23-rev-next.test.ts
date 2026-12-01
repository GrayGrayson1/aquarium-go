// @vitest-environment node
/**
 * chunk 23 review 1 (finding 7) — "What next?" looks at each clutch once per refresh: the young's rows for rule 6
 * (dying now) and rule 7 (no room later) come from one pass over the clutches, not one pass each.
 */
import { describe, expect, it, vi } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, type ScenarioRecipe } from '@/dev/scenario';
import { RECIPE_FORMAT, RECIPE_VERSION } from '@/dev/scenario/recipe';
import * as status from '@/sim/life/breeding/status';
import { nextBestActions } from '@/ui/next/nextBest';

vi.mock('@/sim/life/breeding/status', async (load) => {
  const m = await load<typeof import('@/sim/life/breeding/status')>();
  return { ...m, clutchStatus: vi.fn(m.clutchStatus) };
});

const build = (recipe: Omit<ScenarioRecipe, 'format' | 'version'>): GameState =>
  buildScenario({ format: RECIPE_FORMAT, version: RECIPE_VERSION, ...recipe }, { fixtures: FIXTURES, now: 1_700_000_000_000 }).state;

describe('chunk 23 review 1: What next? looks at each clutch once', () => {
  it('two clutches: each looked at once, and the young still have their row', () => {
    const g = build({
      name: 'c23 rev young',
      shop: { money: 50_000, facility: 'specialty_shop', inventory: { foods: 'plenty' } },
      tanks: [
        { name: 'Guppy Parents', size: 'g29', water: 'freshwater_tropical', animals: [{ species: 'fancy_guppy', count: 6, sex: 'mixed' }], young: [{ species: 'fancy_guppy', stage: 'fry', count: 20 }] },
        { name: 'More Guppies', size: 'g29', water: 'freshwater_tropical', animals: [{ species: 'fancy_guppy', count: 2, sex: 'pair' }], young: [{ species: 'fancy_guppy', stage: 'fry', count: 30 }] },
      ],
    });
    const fertile = Object.values(g.clutches).filter((c) => !c.infertile).length;
    expect(fertile).toBeGreaterThan(0);
    const spy = vi.mocked(status.clutchStatus);
    spy.mockClear();
    const list = nextBestActions(g);
    expect(list.some((a) => a.key.includes(':young:'))).toBe(true);
    expect(spy).toHaveBeenCalledTimes(fertile);
  });
});
