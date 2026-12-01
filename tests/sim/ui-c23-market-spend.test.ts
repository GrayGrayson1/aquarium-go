// @vitest-environment node
/**
 * chunk 23 (lane market, item 4; BACKLOG B-234 (d), finding C-5) — in a shared shop the Market shows what THIS member
 * can spend: the pool's own rule (`canSpend`), never more than the pool holds; no limit for a solo game, the owner or a
 * member who spends freely.
 */
import { describe, expect, it } from 'vitest';
import { newGame } from '@/sim/newGame';
import { tutorialSkip } from '@/sim/facility/progression';
import { dayIndex } from '@/sim/economy/util';
import { canSpend } from '@/sim/pool';
import { memberSpend } from '@/ui/panels/market/spendLimit';

function shop(money = 5240) {
  const g = newGame({ starterId: 'betta', starterName: 'Ember', seed: 23 });
  tutorialSkip(g);
  g.finance.money = money;
  return g;
}

describe('chunk 23 C-5: what this member can spend', () => {
  it('no limit: a solo game, the owner, a member who spends freely (no record is Spends freely)', () => {
    const g = shop();
    expect(memberSpend(g, null)).toBeNull();
    expect(memberSpend(g, { id: 'acc_owner', owner: true })).toBeNull();
    expect(memberSpend(g, { id: 'acc_ben' })).toBeNull();
    g.pool = { members: { acc_ben: { name: 'Ben', tier: 'free' } } };
    expect(memberSpend(g, { id: 'acc_ben' })).toBeNull();
  });

  it('“Asks first”: nothing of the pool, only money approved for them', () => {
    const g = shop();
    g.pool = { members: { acc_ben: { name: 'Ben', tier: 'ask' } } };
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(0);
    g.pool.members!.acc_ben.extra = 40;
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(40);
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(canSpend(g, { id: 'acc_ben' }));
  });

  it('an allowance: what is left of it today plus approved money, as the pool counts it', () => {
    const g = shop();
    g.pool = { members: { acc_ben: { name: 'Ben', tier: 'allowance', allowance: 100, left: 30, day: dayIndex(g.clock.hour), extra: 5 } } };
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(35);
    // a new game day tops the allowance up
    g.clock.hour += 24;
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(105);
  });

  it('never more than the pool holds, and nothing in debt', () => {
    const g = shop(60);
    g.pool = { members: { acc_ben: { name: 'Ben', tier: 'allowance', allowance: 100 } } };
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(60);
    g.finance.money = -20;
    expect(memberSpend(g, { id: 'acc_ben' })).toBe(0);
  });
});
