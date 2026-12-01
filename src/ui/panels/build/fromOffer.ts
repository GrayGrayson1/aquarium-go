/**
 * chunk 23 (ADR-0059, BACKLOG B-234 b and c) — Build › Tanks reached from a shop offer's "New tank" (or its "Set up a
 * cool-water tank"):
 *  - it says which size the offer's animals need (the offer page's own "need at least … gallons as adults"), read from
 *    the offer that the pending return names (`market/offerReturn.ts`), so nothing new is carried or saved;
 *  - "Buy & place" goes back to that offer once the tank is placed, as Quick buy always did (a placed tank used to
 *    leave the player in Build, the offer's animals unbought). A cancelled placement leaves Build and the way back as
 *    they were.
 * Transient UI memory only. OWNER: lane "build" (chunk 23).
 */
import type { GameState } from '@/types';
import { useUI, type UIState } from '@/state/ui';
import { getGame } from '@/state/game';
import { findSpecies } from '@/data/species';
import { clearAside, LANDED_MS } from '../common/aside';
import { peekOfferReturn, takeOfferReturn } from '../market/offerReturn';
import { capitalPlural } from '../market/offerWords';

/** What the offer's animals need of a tank, or null when Build wasn't reached from an offer still in the shop. */
export function offerNeed(g: GameState, offerId: string | null | undefined = peekOfferReturn()?.offerId): { who: string; gallons: number } | null {
  if (!offerId) return null;
  const offer = g.market.stock.find((o) => o.id === offerId);
  const sp = offer ? findSpecies(offer.speciesId) : undefined;
  if (!sp || !(sp.recommendedMinTankGallons > 0)) return null;
  return { who: capitalPlural(sp), gallons: sp.recommendedMinTankGallons };
}

/**
 * One UI update while a tank placement may be running: 'placing' (not its end), 'ended' (cancelled, or ended with no
 * new tank), or the id of the tank it just placed (the placement focuses the tank it bought).
 */
export function placementEnd(
  before: readonly string[],
  s: Pick<UIState, 'tool' | 'focusedTankId'>,
  p: Pick<UIState, 'tool'>,
  tanksNow: readonly string[],
): 'placing' | 'ended' | { placed: string } {
  if (s.tool === 'tank_place' || p.tool !== 'tank_place') return 'placing';
  const id = s.focusedTankId;
  return id && !before.includes(id) && tanksNow.includes(id) ? { placed: id } : 'ended';
}

let stopWatching: (() => void) | null = null;

/**
 * Call as a Buy & place starts: if Build was opened from an offer, the placed tank takes the player back to it (after
 * the moment a placed tank is seen landing, `LANDED_MS`), with the new tank focused as its destination.
 */
export function returnToOfferAfterPlacing(): void {
  stopWatching?.();
  stopWatching = null;
  if (!peekOfferReturn()) return;
  const before = [...(getGame()?.tankOrder ?? [])];
  const unsub = useUI.subscribe((s, p) => {
    const end = placementEnd(before, s, p, getGame()?.tankOrder ?? []);
    if (end === 'placing') return;
    unsub();
    stopWatching = null;
    if (end === 'ended') return;
    const back = takeOfferReturn();
    if (!back || !getGame()?.market.stock.some((o) => o.id === back)) return;
    clearAside(); // (a phone's Build sheet doesn't slide back: the offer comes instead)
    setTimeout(() => {
      const ui = useUI.getState();
      if (ui.screen !== 'game' || ui.tool !== 'none' || (ui.panel && ui.panel !== 'build')) return; // went elsewhere
      ui.set({ panel: 'market', panelTarget: `offer:${back}` });
    }, LANDED_MS);
  });
  stopWatching = unsub;
}
