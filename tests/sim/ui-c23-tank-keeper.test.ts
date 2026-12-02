// @vitest-environment node
/**
 * chunk 23 (B-234 i, finding B-22) — a tank with no keeper says so on its card, with the way to one: the "Change
 * tanks" of an aquarist with room for it, else of the first aquarist; with no aquarist and room on the team, an
 * aquarist applying (or the Hiring section). Nothing before staff can be hired, nothing for a kept tank, and nothing
 * when the team is full with no aquarist on it.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, presetById } from '@/dev/scenario';
import { newGame } from '@/sim/newGame';
import { keeperOf, staffCapacity, staffLoad, tankLoad } from '@/sim/staff';
import { noKeeperWay } from '@/ui/cards/keeper';
import { spendsFreely, tierRefusal } from '@/sim/pool';
import type { Actor, Command } from '@/sim/commands';

const scenario = (id: string): GameState => structuredClone(buildScenario(presetById(id)!.recipe, { fixtures: FIXTURES, now: 1_700_000_000_000 }).state);
const tankNamed = (g: GameState, name: string) => Object.values(g.tanks).find((t) => t.name === name)!;
const unassign = (g: GameState, tankId: string) => {
  for (const m of g.staff!.roster) m.tankIds = m.tankIds.filter((id) => id !== tankId);
};

describe('B-22: the keeper line, and a tank with no keeper', () => {
  it('a kept tank has no "No keeper" line (the keeper line is its own)', () => {
    const g = scenario('staffed-store');
    const kept = g.tankOrder.find((id) => keeperOf(g, id));
    expect(kept).toBeDefined();
    expect(noKeeperWay(g, g.tanks[kept!])).toBeNull();
  });

  it('a tank no aquarist looks after: "Assign one", at the Change tanks of an aquarist with room for it', () => {
    const g = scenario('staffed-store');
    const tank = tankNamed(g, 'Bettas');
    unassign(g, tank.id);
    expect(keeperOf(g, tank.id)).toBeNull();
    const way = noKeeperWay(g, tank);
    expect(way?.label).toBe('Assign one');
    const id = /staff-edit-([^"]+)"/.exec(way!.selector)?.[1];
    const who = g.staff!.roster.find((m) => m.id === id);
    expect(who?.role).toBe('aquarist');
    const l = staffLoad(g, who!);
    expect(l.used + tankLoad(tank, who!)).toBeLessThanOrEqual(l.capacity + 1e-9);
  });

  it('with every aquarist full, the first aquarist still (Change tanks is where the tank is given)', () => {
    const g = scenario('staffed-store');
    const tank = tankNamed(g, 'Bettas');
    unassign(g, tank.id);
    for (const m of g.staff!.roster) if (m.role === 'aquarist') m.tankIds = g.tankOrder.filter((t) => t !== tank.id); // over their capacity
    const first = g.staff!.roster.find((m) => m.role === 'aquarist')!;
    expect(noKeeperWay(g, tank)?.selector).toBe(`[data-testid="staff-edit-${first.id}"]`);
  });

  it('no aquarist on the team and room to hire: "Hire one", at an aquarist applying, or the Hiring section', () => {
    const g = scenario('staffed-store');
    g.staff!.roster = g.staff!.roster.filter((m) => m.role !== 'aquarist');
    expect(g.staff!.roster.length).toBeLessThan(staffCapacity(g));
    const tank = tankNamed(g, 'Reef');
    const applying = g.staff!.candidates.find((c) => c.role === 'aquarist');
    const way = noKeeperWay(g, tank);
    expect(way?.label).toBe('Hire one');
    expect(way?.selector).toBe(applying ? `[data-testid="staff-candidate-${applying.id}"]` : '[data-testid="staff-hiring"]');
    g.staff!.candidates = g.staff!.candidates.filter((c) => c.role !== 'aquarist');
    expect(noKeeperWay(g, tank)?.selector).toBe('[data-testid="staff-hiring"]');
  });

  it('nothing when the team is full with no aquarist on it, and nothing before staff can be hired', () => {
    const g = scenario('staffed-store');
    const others = g.staff!.roster.filter((m) => m.role !== 'aquarist');
    g.staff!.roster = others;
    const cap = staffCapacity(g);
    while (g.staff!.roster.length < cap) g.staff!.roster.push({ ...structuredClone(others[others.length - 1]), id: `filler_${g.staff!.roster.length}`, role: 'docent', tankIds: [] });
    expect(noKeeperWay(g, tankNamed(g, 'Reef'))).toBeNull();
    const fresh = newGame({ starterId: 'betta', starterName: 'Ember', seed: 71 });
    expect(noKeeperWay(fresh, fresh.tanks[fresh.tankOrder[0]])).toBeNull();
  });

  it('a shared shop: a member who doesn’t spend freely isn’t offered "Hire one" (the pool refuses them hiring); "Assign one" still', () => {
    const g = scenario('staffed-store');
    g.pool = { ...(g.pool ?? {}), members: { m_asks: { name: 'Asks', tier: 'ask' }, m_free: { name: 'Free', tier: 'free' } } } as GameState['pool'];
    const asks = { id: 'm_asks' };
    expect(spendsFreely(g, asks)).toBe(false);
    expect(tierRefusal(g, { k: 'hireStaff' } as Command, { id: 'm_asks' } as Actor)?.ok).toBe(false);
    // an aquarist on the team: assigning isn't a running cost, so "Assign one" stays
    const tank = tankNamed(g, 'Bettas');
    unassign(g, tank.id);
    expect(noKeeperWay(g, tank, asks)?.label).toBe('Assign one');
    // no aquarist: no "Hire one" for them, but for the owner, a free spender and a solo game
    g.staff!.roster = g.staff!.roster.filter((m) => m.role !== 'aquarist');
    const reef = tankNamed(g, 'Reef');
    expect(noKeeperWay(g, reef, asks)).toBeNull();
    expect(noKeeperWay(g, reef, { id: 'm_asks', owner: true })?.label).toBe('Hire one');
    expect(noKeeperWay(g, reef, { id: 'm_free' })?.label).toBe('Hire one');
    expect(noKeeperWay(g, reef, null)?.label).toBe('Hire one');
    expect(noKeeperWay(g, reef)?.label).toBe('Hire one');
  });
});
