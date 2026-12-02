/**
 * chunk 23 (B-234 i, finding B-22) — the tank card's keeper line lands on the keeper, and a tank with no keeper says so.
 *
 * "Cared for by Maya" opened Visitors › Staff at its top (the keeper's card could be a few screens down); it now
 * scrolls to that keeper's card and makes it glow (`openStaffAt`). A tank no aquarist looks after showed no line at
 * all: once staff can be hired, a quiet line says no one is assigned and goes to where one is — the "Change tanks"
 * button of an aquarist with room for this tank (or the first aquarist), or, with no aquarist on the team and room to
 * hire, an aquarist applying (or the Hiring section). Nothing changes what Staff does. OWNER: lane "tank" (chunk 23).
 */
import { UserPlus } from 'lucide-react';
import type { GameState, Tank } from '@/types';
import { useUI } from '@/state/ui';
import { sfx } from '@/audio/sfx';
import { keeperOf, staffCapacity, staffLoad, staffUnlocked, tankLoad } from '@/sim/staff';
import { spendsFreely } from '@/sim/pool';
import { useSharedMode } from '@/state/sharedMode';
import { useShared } from '@/ui/shared/store';
import { glow } from '../common/glow';
import { safe } from '../common/safe';

/**
 * Open Visitors › Staff and bring `selector` (inside the panel) into view with a glow: a card or a section at the top,
 * a button in the middle (so the card it belongs to, and whose it is, shows above it).
 */
export function openStaffAt(selector: string, block: ScrollLogicalPosition = 'start'): void {
  useUI.getState().set({ panel: 'visitors', panelTarget: 'tab:staff' });
  glow(`[data-testid="panel-visitors"] ${selector}`, { block });
}

export interface KeeperWay {
  /** The link's words. */
  label: string;
  /** What to glow in Visitors › Staff. */
  selector: string;
  /** Where it lands on screen. */
  block: ScrollLogicalPosition;
}

/**
 * Where a tank with no keeper gets one, or null (it has a keeper, staff isn't open yet, or the team is full with no
 * aquarist on it). `you`: in a shared shop, this player; a member who doesn't spend freely may assign an aquarist but
 * not hire one (the pool refuses `hireStaff` for them: RUNNING_COST_KINDS, `spendsFreely`), so "Hire one" isn't
 * offered to them (chunk 23 review 1, finding 11). Pure (tests/sim/ui-c23-tank-keeper.test.ts).
 */
export function noKeeperWay(g: GameState, tank: Tank, you?: { id: string; owner?: boolean } | null): KeeperWay | null {
  if (!staffUnlocked(g) || keeperOf(g, tank.id)) return null;
  const roster = g.staff?.roster ?? [];
  const aquarists = roster.filter((m) => m.role === 'aquarist');
  if (aquarists.length) {
    const room = aquarists.find((m) => {
      const l = staffLoad(g, m);
      return l.used + tankLoad(tank, m) <= l.capacity + 1e-9;
    });
    const who = room ?? aquarists[0];
    return { label: 'Assign one', selector: `[data-testid="staff-edit-${who.id}"]`, block: 'center' };
  }
  if (roster.length >= staffCapacity(g)) return null;
  if (you && !spendsFreely(g, { id: you.id, owner: !!you.owner })) return null;
  const applying = (g.staff?.candidates ?? []).find((c) => c.role === 'aquarist');
  return { label: 'Hire one', selector: applying ? `[data-testid="staff-candidate-${applying.id}"]` : '[data-testid="staff-hiring"]', block: 'start' };
}

/** The quiet line on the tank card when no keeper looks after this tank (nothing when there is one). */
export function NoKeeperLine({ game, tank }: { game: GameState; tank: Tank }) {
  const shared = useSharedMode((s) => s.club !== null);
  const you = useShared((s) => s.you);
  const way = safe('noKeeperWay', () => noKeeperWay(game, tank, shared ? you : null), null);
  if (!way) return null;
  return (
    <button
      type="button"
      className="ag-nokeeper"
      data-testid="tank-card-no-keeper"
      title="No aquarist looks after this tank: you feed it and change its water. Open Staff"
      onClick={() => {
        sfx('open');
        openStaffAt(way.selector, way.block);
      }}
    >
      <UserPlus size={14} aria-hidden />
      <span>
        No keeper for this tank · <b>{way.label}</b>
      </span>
    </button>
  );
}
