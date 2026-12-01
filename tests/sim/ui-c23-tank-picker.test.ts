// @vitest-environment node
/**
 * chunk 23 (IDEAS 6, finding B-6) — the tank picker's rows: every tank in the tank bar's order (the arrows' order),
 * with the bar's status word and the tank's size, and a search by name (or a status word from three letters on).
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, presetById } from '@/dev/scenario';
import { getTankTier } from '@/data/catalog/tanks';
import { filterRows, pickRows, PICK_SEARCH_FROM } from '@/ui/hud/tankPickRows';
import { TANK_STATUS_WORD } from '@/ui/common/tankStatus';

const scenario = (id: string): GameState => structuredClone(buildScenario(presetById(id)!.recipe, { fixtures: FIXTURES, now: 1_700_000_000_000 }).state);

describe('IDEAS 6: the tank picker', () => {
  it('lists every tank once, in the tank bar’s order, with its status word and gallons', () => {
    const g = scenario('grand-hall');
    const rows = pickRows(g);
    expect(rows.map((r) => r.id)).toEqual(g.tankOrder);
    expect(rows.length).toBeGreaterThanOrEqual(PICK_SEARCH_FROM); // the grand hall's eight: the search box shows
    for (const r of rows) {
      const t = g.tanks[r.id];
      expect(r.name).toBe(t.name);
      expect(r.status).toBe(t.cache.status);
      expect(r.word).toBe(TANK_STATUS_WORD[t.cache.status]);
      expect(r.gallons).toBe(getTankTier(t.tierId).gallons);
    }
  });

  it('a tank in Danger reads Danger (the heater-stuck preset)', () => {
    const g = scenario('heater-stuck');
    const row = pickRows(g).find((r) => r.name === 'Planted Tetras');
    expect(row?.word).toBe('Danger');
  });

  it('the search: by name, any case and anywhere in it; a status word from three letters on; nothing typed lists all', () => {
    const rows = pickRows(scenario('grand-hall'));
    expect(filterRows(rows, '').length).toBe(rows.length);
    expect(filterRows(rows, '  ').length).toBe(rows.length);
    expect(filterRows(rows, 'reef').map((r) => r.name)).toEqual(['Great Reef']);
    expect(filterRows(rows, 'GROTTO').map((r) => r.name)).toEqual(['Axolotl Grotto']);
    expect(filterRows(rows, 'zzz')).toEqual([]);
    const marked = rows.map((r, i) => (i === 2 ? { ...r, status: 'danger' as const, word: 'Danger' } : r));
    expect(filterRows(marked, 'dan').map((r) => r.id)).toEqual([rows[2].id]);
    // two letters are a name's, not a status word's
    expect(filterRows(marked, 'da').every((r) => r.name.toLowerCase().includes('da'))).toBe(true);
  });

  it('a tank with no name still has a row', () => {
    const g = scenario('staffed-store');
    g.tanks[g.tankOrder[0]].name = '';
    expect(pickRows(g)[0].name).toBe('Tank');
  });
});
