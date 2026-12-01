/**
 * chunk 23 (IDEAS 6, finding B-6) — the tank picker's rows: every tank in the tank bar's order (the arrows' order, so
 * "3/8" is the third row), with its status and size, and the search that narrows them. Pure (node-safe;
 * tests/sim/ui-c23-tank-picker.test.ts); only the picker's own chunk loads it. OWNER: lane "tank" (chunk 23).
 */
import type { GameState, StatusLevel } from '@/types';
import { getTankTier } from '@/data/catalog/tanks';
import { TANK_STATUS_WORD } from '../common/tankStatus';

export interface PickRow {
  id: string;
  name: string;
  status: StatusLevel;
  /** "Healthy", "Watch", "Danger": the tank bar's words. */
  word: string;
  gallons: number;
}

/** From this many tanks the picker has a search box. */
export const PICK_SEARCH_FROM = 8;

export function pickRows(g: GameState): PickRow[] {
  const rows: PickRow[] = [];
  for (const id of g.tankOrder ?? []) {
    const t = g.tanks[id];
    if (!t) continue;
    const status: StatusLevel = t.cache?.status === 'danger' || t.cache?.status === 'watch' ? t.cache.status : 'good';
    let gallons = 0;
    try {
      gallons = getTankTier(t.tierId)?.gallons ?? 0;
    } catch {
      gallons = 0;
    }
    rows.push({ id, name: t.name || 'Tank', status, word: TANK_STATUS_WORD[status], gallons });
  }
  return rows;
}

/** The rows whose name (or status word: "danger" lists the tanks in Danger) holds what was typed. */
export function filterRows(rows: readonly PickRow[], query: string): PickRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...rows];
  // (the status word from three letters on: "wa" is still a name's start, "wat" the tanks to watch)
  return rows.filter((r) => r.name.toLowerCase().includes(q) || (q.length >= 3 && r.word.toLowerCase().startsWith(q)));
}
