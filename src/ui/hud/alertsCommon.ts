/**
 * The bell's parts the rest of the HUD needs at once: its count, and the move to a tank its rows (and the toasts) make.
 * chunk 23 (fit) — moved out of ./AlertsPopover.tsx, which re-exports them, so the drawer itself can be its own chunk
 * (./TopBar.tsx). OWNER: lane "ui-shell" (lane:notify).
 */
import type { GameState } from '@/types';
import { useGameSelector } from '@/state/game';
import { useUI } from '@/state/ui';
import { useShell } from '../common/shellStore';
import { useTankCardTab } from '../cards/TankCard';
import { attentionSummary } from '../common/notify'; // lane:notify
import { guardLeave } from '../panels/common/leaveGuard'; // audit B6 review
// The production styles stay in the main stylesheet, at the place they always had: they reached it through the drawer
// (its "Add quarantine tank" dialog is Production's). In the drawer's chunk they would load late and change the cascade.
import '../panels/livestock/production.css';

export function useAlertCount() {
  // lane:notify — one rule for every dot (common/notify.ts): the sim's status (water, animal welfare, out of food), food
  // running low, failed equipment (its log line scrolls away in a big facility — G2-06) and gear that can't help
  const key = useGameSelector((g) => {
    const a = attentionSummary(g);
    return `${a.watch}:${a.danger}`;
  }, '0:0');
  const [watch, danger] = key.split(':').map(Number);
  return { watch, danger, total: watch + danger };
}

/** audit B8: an event's animal, if it is still here (alive or listed): a dead or sold one's card would only flash. */
export const liveAnimal = (g: GameState, id: string | undefined): boolean => !!id && (g.creatures[id]?.status === 'alive' || g.creatures[id]?.status === 'listed');

/**
 * The tank view on `tankId`, with its card (on `tab` when given). Audit B6 review: it closes the open panel, so a
 * listing with typed prices asks first, and Leave finishes the whole move (Keep editing changes nothing).
 */
export function focusTank(tankId: string, openCard = true, tab?: 'gear') {
  guardLeave(() => {
    if (tab) useTankCardTab.setState({ want: tab });
    useUI.getState().set({ focusedTankId: tankId, view: 'tank', panel: null });
    if (openCard) useShell.getState().set({ tankCardOpen: true });
  });
}
