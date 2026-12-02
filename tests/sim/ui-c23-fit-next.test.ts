// @vitest-environment node
/**
 * chunk 23 (fit) — "What next?"'s guide row agrees with the guide card during a wait. The guide lane (B-234 a, C-3)
 * made a waiting step's card say `guideWait`'s line ("Finn is very hungry — time to feed it …") with the fix as its
 * button (`waitFix`: "Feed", "Buy food"…); What next's guide row still said the step's first sentence (or
 * `friendWait`'s line) and did the step's own action ("Open Tanks", the money pill). Now it says the card's line and
 * does the card's fix, as a way to money when the player can't pay for it; chunk 21's order is kept (danger first;
 * while the guide runs only rules 1 to 4), and a hungry tank's row that would do the same thing isn't listed twice.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { newGame } from '@/sim/newGame';
import { advanceWorld, refreshTankCache } from '@/sim/world';
import { tutorialAdvance, tutorialStepId } from '@/sim/facility';
import { currentCoachStep, guideWait } from '@/ui/tutorial/guideText';
import { waitFix } from '@/ui/tutorial/guideFix';
import { createTank } from '@/sim/tanks';
import { addCreature, createCreature } from '@/sim/life';
import { simRng } from '@/sim/rng';
import { firstSentence, guideShowMe, nextBestActions, type NextAction } from '@/ui/next/nextBest';

function walkTo(g: GameState, id: string): void {
  for (let guard = 0; guard < 20 && tutorialStepId(g) !== id; guard++) tutorialAdvance(g);
  expect(tutorialStepId(g)).toBe(id);
}
const starterOf = (g: GameState) => Object.values(g.creatures).find((c) => c.isStarter)!;
/** A betta on a step that waits on friends, in the daytime, settled (friends can come). */
function bettaOn(step: string, money?: number): GameState {
  const g = newGame({ starterId: 'betta', starterName: 'Finn', seed: 7 });
  advanceWorld(g, 3, { focusTankId: g.tankOrder[0] }); // 8 am → 11 am (on the first step, which waits for a name)
  walkTo(g, step);
  if (money !== undefined) g.finance.money = money;
  return g;
}
/** Make the starter this hungry and let the tank's status catch up (a few game minutes). */
function hunger(g: GameState, h: number): void {
  starterOf(g).stats.hunger = h;
  advanceWorld(g, 0.05, { focusTankId: g.tankOrder[0] });
}
const guideRow = (list: NextAction[]) => list.find((a) => a.rule === 'guide')!;
const rules = (list: NextAction[]) => list.map((a) => a.rule);

describe('chunk 23 (fit): What next’s guide row during a wait says and does what the guide card does', () => {
  it('very hungry while friends still come: the card’s line and its Feed, and the hungry row isn’t the same thing twice', () => {
    for (const step of ['first_money', 'first_goal', 'upgrade']) {
      const g = bettaOn(step);
      hunger(g, 75);
      expect(tutorialStepId(g)).toBe(step);
      const w = guideWait(g, step)!;
      expect(w.text).toMatch(/^Finn is very hungry — time to feed it .*\.$/);
      const list = nextBestActions(g);
      const row = guideRow(list);
      expect(row.why).toBe(w.text);
      expect(row.to).toEqual({ kind: 'fix', to: waitFix(g, w)!.to });
      expect(row.to).toEqual({ kind: 'fix', to: { kind: 'feed', tankId: g.tankOrder[0] } });
      expect(row.title).toBe(currentCoachStep(g, false)!.title); // still the guide's step
      // the hungry tank's own row would feed the same tank with the same line: listed once, as the guide
      expect(rules(list)).toEqual(['guide']);
    }
  });

  it('starving: rule 1 still leads (its Feed), and the guide row is the card’s “Friends won’t visit…” line with the same Feed', () => {
    const g = bettaOn('upgrade');
    hunger(g, 96);
    const w = guideWait(g, 'upgrade')!;
    expect(w.text).toMatch(/^Friends won’t visit until Finn is doing better\. Finn is starving/);
    const list = nextBestActions(g);
    expect(rules(list)).toEqual(['danger', 'guide']);
    expect(list[0].to).toEqual({ kind: 'fix', to: { kind: 'feed', tankId: g.tankOrder[0] } });
    expect(list[1].why).toBe(w.text);
    expect(list[1].to).toEqual({ kind: 'fix', to: waitFix(g, w)!.to });
  });

  it('a hungry animal in a second tank keeps its own row: only the row that does what the guide does goes', () => {
    const g = bettaOn('first_goal');
    const second = createTank(g, 'g20L', 'freshwater_tropical', { cycled: true, placement: { x: 8, z: 2, rotY: 0 }, name: 'Second' });
    const zip = addCreature(g, createCreature(g, simRng(g), 'neon_tetra', { name: 'Zip' }), second.id);
    advanceWorld(g, 0.05, { focusTankId: g.tankOrder[0] });
    starterOf(g).stats.hunger = 75;
    zip.stats.hunger = 75;
    advanceWorld(g, 0.05, { focusTankId: g.tankOrder[0] });
    refreshTankCache(g, second); // (the sim works out a tank out of view less often)
    const list = nextBestActions(g);
    expect(rules(list)).toEqual(['guide', 'hungry']);
    // the guide feeds the first tank (the card's line is about Finn); the second tank's row is still listed
    expect(list[0].to).toEqual({ kind: 'fix', to: { kind: 'feed', tankId: g.tankOrder[0] } });
    expect(list[0].why).toMatch(/^Finn is very hungry/);
    expect(list[1]).toMatchObject({ key: `hungry:${second.id}`, to: { kind: 'fix', to: { kind: 'feed', tankId: second.id } } });
  });

  it('none of its food in stock and no money for it: the row is the way to money, as the danger row’s is', () => {
    const g = bettaOn('upgrade', 0);
    g.inventory.foods = {};
    hunger(g, 96);
    const w = guideWait(g, 'upgrade')!;
    expect(waitFix(g, w)!.to.kind).toBe('panel'); // the card: buy it
    const list = nextBestActions(g);
    expect(rules(list)).toEqual(['danger', 'guide']);
    const row = list[1];
    expect(row.to).toEqual({ kind: 'route', route: { kind: 'panel', panel: 'finances' } });
    expect(row.to).toEqual(list[0].to);
    expect(row.why.startsWith(`${w.text} Not enough money`)).toBe(true);
  });

  it('nothing wrong: the step’s own words and button, as before; night alone: the night line, still the step’s button', () => {
    const g = bettaOn('upgrade');
    expect(guideWait(g, 'upgrade')).toBeNull();
    const cur = currentCoachStep(g, false)!;
    const row = guideRow(nextBestActions(g));
    expect(row.why).toBe(firstSentence(cur.body));
    expect(row.to).toEqual({ kind: 'guide', action: guideShowMe(cur.step) });
    g.clock.hour = 22;
    const night = guideRow(nextBestActions(g));
    expect(night.why).toBe('Friends visit between 9:00 AM and 9:00 PM.');
    expect(night.to).toEqual({ kind: 'guide', action: guideShowMe(cur.step) });
  });

  it('a step that doesn’t wait keeps its own button even with a hungry animal (the feed step’s rule is unchanged)', () => {
    const g = newGame({ starterId: 'betta', starterName: 'Finn', seed: 7 });
    walkTo(g, 'feed');
    hunger(g, 80);
    const list = nextBestActions(g);
    expect(rules(list)).toEqual(['guide']);
    expect(list[0].to).toEqual({ kind: 'guide', action: 'tool-feed' });
  });
});
