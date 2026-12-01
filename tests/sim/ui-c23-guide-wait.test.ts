// @vitest-environment node
/**
 * Chunk 23 (ADR-0059), lane "guide" — B-234 (a), finding C-3, with B-232 (a)'s ×3: a guide step that waits on friends
 * says what is wrong ("Friends won’t visit until Finn is doing better. Finn is starving — feed it … right away.") and
 * its button now does that (`waitFix`: the tank card's own fix links), where it used to say "Open Tanks"; an animal
 * very hungry while friends still come is named too, and every such line is one ×3 doesn't help (`time: false`: the
 * coach drops its speed-up for it). B-234 (m): "A visitor!" counts a tip a friend left during an earlier step.
 * B-232 (a): with the starter gone, "Follow {name}" follows the animal it names.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/types';
import { newGame } from '@/sim/newGame';
import { advanceWorld } from '@/sim/world';
import { stepProgression, tutorialAdvance, tutorialStepId } from '@/sim/facility';
import { makeContext } from '@/sim/context';
import { tutorialChain } from '@/data/quests';
import { currentCoachStep, friendWait, guideAnimal, guideWait } from '@/ui/tutorial/guideText';
import { waitFix } from '@/ui/tutorial/guideFix';
import { objectiveLabel, showMe } from '@/ui/tutorial/TutorialCoach';
import { createTank } from '@/sim/tanks';
import { addCreature, createCreature } from '@/sim/life';
import { simRng } from '@/sim/rng';
import { useUI } from '@/state/ui';

function walkTo(g: GameState, id: string): void {
  for (let guard = 0; guard < 20 && tutorialStepId(g) !== id; guard++) tutorialAdvance(g);
  expect(tutorialStepId(g)).toBe(id);
}
const starterOf = (g: GameState) => Object.values(g.creatures).find((c) => c.isStarter)!;
/** A betta on the nursery step in the daytime, settled (friends can come). */
function bettaOnUpgrade(): GameState {
  const g = newGame({ starterId: 'betta', starterName: 'Finn', seed: 7 });
  walkTo(g, 'upgrade');
  advanceWorld(g, 3, { focusTankId: g.tankOrder[0] }); // 8 am → 11 am
  return g;
}
/** Make the starter this hungry and let the tank's status catch up (a few game minutes). */
function hunger(g: GameState, h: number): void {
  starterOf(g).stats.hunger = h;
  advanceWorld(g, 0.05, { focusTankId: g.tankOrder[0] });
}

describe('B-234 (a), C-3: a waiting step whose line names a fix has a button that does it', () => {
  it('a healthy starter in the daytime: nothing to say, no fix (the step’s own button, "Open Tanks", stays)', () => {
    const g = bettaOnUpgrade();
    expect(guideWait(g, 'upgrade')).toBeNull();
    expect(waitFix(g, guideWait(g, 'upgrade'))).toBeNull();
  });

  it('the starter starving: friends won’t come, the line is the tank’s, and the button feeds (not "Open Tanks")', () => {
    const g = bettaOnUpgrade();
    hunger(g, 96);
    const tank = g.tanks[g.tankOrder[0]];
    expect(tank.cache.animalStatus).toBe('danger');
    const w = guideWait(g, 'upgrade')!;
    expect(w.time).toBe(false); // ×3 doesn't help: the coach drops it
    expect(w.tankId).toBe(tank.id);
    expect(w.text).toMatch(/^Friends won’t visit until Finn is doing better\. Finn is starving — feed it .* right away\.$/);
    // the old shape is kept for its callers (no tank, no reason)
    expect(friendWait(g, 'upgrade')).toEqual({ text: w.text, time: false });
    const fix = waitFix(g, w)!;
    expect(fix.label).toBe('Feed');
    expect(fix.to).toEqual({ kind: 'feed', tankId: tank.id });
  });

  it('very hungry while friends still come: named on the waiting steps, never as a wait time helps, and fed', () => {
    const g = bettaOnUpgrade();
    hunger(g, 75);
    expect(friendWait(g, 'upgrade')).toBeNull(); // friends still come…
    for (const step of ['first_money', 'first_goal', 'upgrade']) {
      const w = guideWait(g, step)!;
      expect(w.text).toMatch(/^Finn is very hungry — time to feed it .*\.$/);
      expect(w.time).toBe(false); // …but ×3 would starve him
      expect(waitFix(g, w)?.to).toEqual({ kind: 'feed', tankId: g.tankOrder[0] });
    }
    expect(guideWait(g, 'feed')).toBeNull(); // only the steps that wait
    expect(guideWait(g, 'water')).toBeNull();
  });

  it('at night a hungry animal still comes first (time helps the visit, not the animal); night alone is a wait time helps', () => {
    const g = bettaOnUpgrade();
    g.clock.hour = 22;
    expect(guideWait(g, 'upgrade')).toEqual({ text: 'Friends visit between 9:00 AM and 9:00 PM.', time: true });
    starterOf(g).stats.hunger = 75;
    expect(guideWait(g, 'upgrade')).toMatchObject({ time: false, tankId: g.tankOrder[0] });
  });

  it('none of its food in stock: the button buys it', () => {
    const g = bettaOnUpgrade();
    g.inventory.foods = {};
    hunger(g, 96);
    const fix = waitFix(g, guideWait(g, 'upgrade'))!;
    expect(fix.label).toMatch(/^(Buy food|Open Supplies)$/);
    expect(fix.to.kind).toBe('panel');
  });

  it('a seahorse (target-fed) starving: its own card, whose Feed row target-feeds, as the tank card does', () => {
    const g = newGame({ starterId: 'lined_seahorse', starterName: 'Atlas', seed: 7 });
    walkTo(g, 'upgrade');
    advanceWorld(g, 3, { focusTankId: g.tankOrder[0] });
    hunger(g, 96);
    const fix = waitFix(g, guideWait(g, 'upgrade'))!;
    expect(fix.label).toBe('Feed Atlas');
    expect(fix.to).toMatchObject({ kind: 'creature', creatureId: starterOf(g).id });
  });

  it('no line to quote: "Open the tank card", as the words say; no animal at all keeps its Market button', () => {
    const g = bettaOnUpgrade();
    const tank = g.tanks[g.tankOrder[0]];
    const w = { text: 'Friends won’t visit until Finn is doing better. Open the tank card to see what’s wrong.', time: false, tankId: tank.id, reason: null };
    expect(waitFix(g, w)).toEqual({ label: 'Open the tank card', to: { kind: 'card', tankId: tank.id, tab: 'life', fix: 'residents' } });
    expect(waitFix(g, { text: 'x', action: 'market', time: false })).toBeNull();
    expect(waitFix(g, null)).toBeNull();
  });
});

describe('B-234 (m): "A visitor!" counts a friend who tipped during an earlier step', () => {
  const tick = (g: GameState, h = 0.1) => {
    stepProgression(g, h, makeContext(g, h));
    g.clock.hour += h;
  };

  it('friends who came during the water step: "A visitor!" is done as it begins, with its line and its food', () => {
    const g = newGame({ starterId: 'axolotl', starterName: 'Mochi', seed: 4 });
    walkTo(g, 'water');
    // the water step (16 h to its fallback) in the daytime: friends drop by and tip, as they do at any step
    advanceWorld(g, 8, { focusTankId: g.tankOrder[0] });
    expect(tutorialStepId(g)).toBe('water');
    expect(g.progress.counters.tips_total ?? 0).toBeGreaterThanOrEqual(1);
    const food = { ...g.inventory.foods };
    walkTo(g, 'observe');
    tutorialAdvance(g, 'observed:gill_flick');
    advanceWorld(g, 1.1, { focusTankId: g.tankOrder[0] }); // the observe step's minimum
    tick(g);
    // past "A visitor!" at once (the next step waits on the Market being opened)
    expect(tutorialStepId(g)).toBe('market');
    expect(g.log.some((e) => e.toast && e.text === 'Your first money from the hobby!')).toBe(true);
    expect(g.inventory.foods.earthworm ?? 0).toBeGreaterThan(food.earthworm ?? 0); // its reward
  });

  it('no tip yet: the step waits for a friend during it, as before; the next friend step still counts only its own visits', () => {
    const g = newGame({ starterId: 'axolotl', starterName: 'Mochi', seed: 4 });
    walkTo(g, 'first_money');
    expect(g.progress.counters.tips_total ?? 0).toBe(0);
    tick(g);
    expect(tutorialStepId(g)).toBe('first_money');
    g.progress.counters.friend_visits = (g.progress.counters.friend_visits ?? 0) + 1;
    g.progress.counters.tips_total = 6;
    tick(g);
    expect(tutorialStepId(g)).toBe('market');
    tutorialAdvance(g, 'opened_market');
    tick(g);
    expect(tutorialStepId(g)).toBe('first_goal');
    tick(g, 2);
    expect(tutorialStepId(g)).toBe('first_goal'); // the earlier visit and tip don't count here
  });

  it('the bar under "A visitor!" still reads "friend visit or sale"', () => {
    const step = tutorialChain('betta').find((s) => s.id === 'first_money')!;
    expect(objectiveLabel(step.objective, 1)).toBe('friend visit or sale');
  });
});

describe('B-232 (a): with the starter gone, “Follow {name}” follows the animal it names', () => {
  it('another tank focused: the button and the words name Zip, and Zip is the one followed (it was the focused tank’s)', () => {
    const g = newGame({ starterId: 'betta', starterName: 'Finn', seed: 3 });
    const second = createTank(g, 'g20L', 'freshwater_tropical', { cycled: true, placement: { x: 8, z: 2, rotY: 0 }, name: 'Second' });
    const zip = addCreature(g, createCreature(g, simRng(g), 'neon_tetra', { name: 'Zip' }), g.tankOrder[0]);
    addCreature(g, createCreature(g, simRng(g), 'neon_tetra', { name: 'Dot' }), second.id);
    starterOf(g).status = 'dead';
    walkTo(g, 'observe');
    useUI.getState().set({ focusedTankId: second.id });
    expect(guideAnimal(g)!.id).toBe(zip.id); // the coach's "Follow Zip"
    expect(currentCoachStep(g)!.name).toBe('Zip'); // and its words
    showMe('follow-starter', g);
    expect(useUI.getState().followCreatureId).toBe(zip.id);
    expect(useUI.getState().focusedTankId).toBe(g.tankOrder[0]);
  });
});
