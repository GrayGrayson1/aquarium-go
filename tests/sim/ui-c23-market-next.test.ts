// @vitest-environment node
/**
 * chunk 23 (lane market, item 1; ADR-0059 O1, the owner: "Dying young first") — "What next?" puts young dying now
 * (eggs or fry being eaten, hungry fry) in the first group ("something that won't wait"), above bids, a show and a
 * rare offer; young that only need room later stay in "ready"; unclaimed rewards stay in "ready" as one line with
 * their count, however many.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, type ScenarioRecipe } from '@/dev/scenario';
import { RECIPE_FORMAT, RECIPE_VERSION } from '@/dev/scenario/recipe';
import { clutchStatus } from '@/sim/life/breeding/status';
import { NEXT_RULES, nextBestActions, type NextAction } from '@/ui/next/nextBest';
import { QUEST_BY_ID } from '@/data/quests';

/** The sheet's first lines (NextSheet's NEXT_SHOWN; that module is a React one). */
const NEXT_SHOWN = 4;

const build = (recipe: Omit<ScenarioRecipe, 'format' | 'version'>): GameState =>
  buildScenario({ format: RECIPE_FORMAT, version: RECIPE_VERSION, ...recipe }, { fixtures: FIXTURES, now: 1_700_000_000_000 }).state;

/** Guppy fry in their parents' tank (the parents eat them), a listing with bids, and quests to claim. */
function eatenWithBids(): GameState {
  const g = build({
    name: 'c23 young',
    shop: { money: 50_000, facility: 'specialty_shop', inventory: { foods: 'plenty' } },
    tanks: [
      { name: 'Sellers', size: 'g29', water: 'freshwater_tropical', animals: [{ species: 'neon_tetra', count: 6, names: ['Nia', 'Neo', 'Nell', 'Nox', 'Nim', 'Nat'] }] },
      { name: 'Guppy Parents', size: 'g29', water: 'freshwater_tropical', animals: [{ species: 'fancy_guppy', count: 6, sex: 'mixed' }], young: [{ species: 'fancy_guppy', stage: 'fry', count: 20 }] },
    ],
    market: { listings: [{ animals: ['Nia'], bids: 2 }] },
  });
  return g;
}
const ranks = (list: NextAction[]) => list.map((a) => NEXT_RULES.indexOf(a.rule));

describe('chunk 23 O1: young dying now are something that won’t wait', () => {
  it('fry being eaten lead the first group, above the bids', () => {
    const g = eatenWithBids();
    const cl = Object.values(g.clutches).find((c) => g.tanks[c.tankId]?.name === 'Guppy Parents')!;
    const st = clutchStatus(g, cl.id)!;
    expect(st.safe).toBe(false); // (the parents eat them: the clutch card says so)
    const list = nextBestActions(g);
    expect(ranks(list)).toEqual([...ranks(list)].sort((a, b) => a - b));
    const young = list.find((a) => a.key === `expiring:young:${cl.id}`);
    expect(young).toMatchObject({ rule: 'expiring', where: 'Guppy Parents', title: 'Look after the young', to: { kind: 'route', route: { kind: 'panel', panel: 'livestock', tab: 'young' } } });
    expect(young!.why).toMatch(/eat the young here|eats the young here/);
    const keys = list.map((a) => a.key);
    expect(keys.indexOf(young!.key)).toBeLessThan(keys.indexOf('expiring:bids'));
    // not twice: not also in "ready"
    expect(keys).not.toContain(`ready:young:${cl.id}`);
    // and on the sheet's first lines, whatever else waits
    expect(list.slice(0, NEXT_SHOWN).map((a) => a.key)).toContain(young!.key);
  });

  it('hungry fry are something that won’t wait too', () => {
    const g = build({
      name: 'c23 hungry fry',
      shop: { money: 5_000 },
      tanks: [{ name: 'Fry Nursery', size: 'g20L', water: 'freshwater_tropical', purpose: 'nursery', young: [{ species: 'fancy_guppy', stage: 'fry', count: 30 }] }],
    });
    const cl = Object.values(g.clutches)[0];
    cl.fed = 0.1;
    g.tanks[cl.tankId].feedLog = [];
    const st = clutchStatus(g, cl.id)!;
    expect(st.warnings[0]).toMatch(/^Hungry/);
    const a = nextBestActions(g).find((x) => x.key.endsWith(`young:${cl.id}`));
    expect(a).toMatchObject({ rule: 'expiring', key: `expiring:young:${cl.id}` });
    expect(a!.why).toMatch(/^Hungry/);
  });

  it('young that only need room later stay in “ready”', () => {
    const g = build({
      name: 'c23 room',
      shop: { money: 5_000, inventory: { foods: 'plenty' } },
      tanks: [{ name: 'Small Nursery', size: 'g10', water: 'freshwater_tropical', purpose: 'nursery', animals: [{ species: 'mystery_snail', count: 4 }], young: [{ species: 'fancy_guppy', stage: 'fry', count: 60 }] }],
    });
    const cl = Object.values(g.clutches)[0];
    cl.fed = 1; // (fed: not hungry)
    const st = clutchStatus(g, cl.id)!;
    expect(st.warnings.length).toBeGreaterThan(0);
    expect(st.safe).toBe(true);
    expect(st.warnings.every((w) => /^(No room in|Room for only)/.test(w))).toBe(true);
    const a = nextBestActions(g).find((x) => x.key.endsWith(`young:${cl.id}`));
    expect(a).toMatchObject({ rule: 'ready', key: `ready:young:${cl.id}` });
  });

  it('nine rewards to claim are one line with their count, in “ready”, under the dying young', () => {
    const g = eatenWithBids();
    const ids = Object.keys(QUEST_BY_ID).filter((id) => id !== 'tutorial').slice(0, 9);
    expect(ids.length).toBe(9);
    g.progress.quests = g.progress.quests.filter((q) => !ids.includes(q.id));
    for (const id of ids) g.progress.quests.push({ id, status: 'complete', progress: 1, startedHour: g.clock.hour });
    const list = nextBestActions(g);
    const claims = list.filter((a) => a.where === 'Research › Quests' && a.rule === 'ready');
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ key: 'ready:quests', title: 'Claim 9 rewards', why: '9 quests are complete.' });
    const keys = list.map((a) => a.key);
    expect(keys.findIndex((k) => k.startsWith('expiring:young:'))).toBeLessThan(keys.indexOf('ready:quests'));
  });
});
