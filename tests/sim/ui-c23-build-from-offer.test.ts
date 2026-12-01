/**
 * chunk 23 (ADR-0059, BACKLOG B-234 b and c) — Build › Tanks reached from a shop offer: it says which size the offer's
 * animals need, and a Buy & place goes back to the offer once the tank is placed (as Quick buy does).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameState, ShopOffer } from '@/types';
import { useGame } from '@/state/game';
import { useUI } from '@/state/ui';
import { newGame } from '@/sim/newGame';
import { findSpecies } from '@/data/species';
import { offerNeed, placementEnd, returnToOfferAfterPlacing } from '@/ui/panels/build/fromOffer';
import { clearOfferReturn, peekOfferReturn, rememberOfferReturn } from '@/ui/panels/market/offerReturn';
import { LANDED_MS } from '@/ui/panels/common/aside';

const game = (): GameState => newGame({ starterId: 'betta', starterName: 'Finn', seed: 23 });

function withOffer(g: GameState, speciesId: string): ShopOffer {
  const offer = { id: 'offer_c23', kind: 'group', speciesId, creatures: [], price: 20, seller: 'Test', expiresHour: 9999 } as ShopOffer;
  g.market.stock.unshift(offer);
  return offer;
}

function use(g: GameState): void {
  useGame.setState({ game: g });
  Object.assign(useGame.getInitialState(), useGame.getState());
}

const ui0 = { ...useUI.getState() };
afterEach(() => {
  clearOfferReturn();
  useGame.setState({ game: null });
  Object.assign(useGame.getInitialState(), { game: null });
  useUI.setState({ screen: ui0.screen, tool: ui0.tool, panel: ui0.panel, panelAside: ui0.panelAside, panelTarget: ui0.panelTarget, focusedTankId: ui0.focusedTankId, view: ui0.view, placingTankTierId: ui0.placingTankTierId });
  vi.useRealTimers();
});

describe('B-234 (c): Build from an offer says the size its animals need', () => {
  it('reads the need from the offer the pending return names (the offer page’s own minimum)', () => {
    const g = game();
    const offer = withOffer(g, 'white_cloud_minnow');
    const sp = findSpecies('white_cloud_minnow')!;
    const need = offerNeed(g, offer.id);
    expect(need).not.toBeNull();
    expect(need!.gallons).toBe(sp.recommendedMinTankGallons);
    expect(need!.who).toMatch(/^White Cloud Mountain/);
    expect(need!.who).toMatch(/s$/); // (the plural, as the offer page says it)
  });
  it('is nothing when Build wasn’t reached from an offer, or the offer has left the shop', () => {
    const g = game();
    expect(offerNeed(g, null)).toBeNull();
    expect(offerNeed(g, 'offer_gone')).toBeNull();
    expect(offerNeed(g)).toBeNull(); // (no pending return)
  });
});

describe('B-234 (b): when a tank placement ends', () => {
  const before = ['t1'];
  it('waits while it runs, and ignores updates that aren’t its end', () => {
    expect(placementEnd(before, { tool: 'tank_place', focusedTankId: 't1' }, { tool: 'tank_place' }, before)).toBe('placing');
    expect(placementEnd(before, { tool: 'none', focusedTankId: 't1' }, { tool: 'none' }, before)).toBe('placing');
  });
  it('names the tank it placed (the placement focuses the tank it bought)', () => {
    expect(placementEnd(before, { tool: 'none', focusedTankId: 't2' }, { tool: 'tank_place' }, ['t1', 't2'])).toEqual({ placed: 't2' });
  });
  it('is a plain end when cancelled (no new tank) or another tool took over', () => {
    expect(placementEnd(before, { tool: 'none', focusedTankId: 't1' }, { tool: 'tank_place' }, before)).toBe('ended');
    expect(placementEnd(before, { tool: 'feed', focusedTankId: 't1' }, { tool: 'tank_place' }, before)).toBe('ended');
  });
});

describe('B-234 (b): Buy & place from an offer goes back to the offer', () => {
  it('a placed tank opens the offer (after the landing moment), with the new tank focused', () => {
    vi.useFakeTimers();
    const g = game();
    const offer = withOffer(g, 'white_cloud_minnow');
    use(g);
    rememberOfferReturn(offer.id, 'freshwater_cool');
    useUI.setState({ screen: 'game', panel: 'build', tool: 'tank_place', placingTankTierId: 'g10' });
    returnToOfferAfterPlacing();
    // the purchase lands: the sim adds the tank, the placement ends focusing it
    g.tanks.t_new = { ...g.tanks[g.tankOrder[0]], id: 't_new' };
    g.tankOrder.push('t_new');
    useUI.setState({ tool: 'none', placingTankTierId: null, focusedTankId: 't_new' });
    expect(useUI.getState().panel).toBe('build'); // (the tank is seen landing first)
    vi.advanceTimersByTime(LANDED_MS);
    expect(useUI.getState().panel).toBe('market');
    expect(useUI.getState().panelTarget).toBe(`offer:${offer.id}`);
    expect(useUI.getState().focusedTankId).toBe('t_new');
    expect(peekOfferReturn()).toBeNull(); // used once
  });
  it('a cancelled placement leaves Build and the way back as they were', () => {
    vi.useFakeTimers();
    const g = game();
    const offer = withOffer(g, 'white_cloud_minnow');
    use(g);
    rememberOfferReturn(offer.id);
    useUI.setState({ screen: 'game', panel: 'build', tool: 'tank_place', placingTankTierId: 'g10', focusedTankId: g.tankOrder[0] });
    returnToOfferAfterPlacing();
    useUI.setState({ tool: 'none', placingTankTierId: null });
    vi.advanceTimersByTime(LANDED_MS * 2);
    expect(useUI.getState().panel).toBe('build');
    expect(peekOfferReturn()?.offerId).toBe(offer.id);
  });
  it('doesn’t go anywhere when Build wasn’t opened from an offer, or the player went elsewhere meanwhile', () => {
    vi.useFakeTimers();
    const g = game();
    use(g);
    useUI.setState({ screen: 'game', panel: 'build', tool: 'tank_place', placingTankTierId: 'g10' });
    returnToOfferAfterPlacing();
    g.tanks.t_new = { ...g.tanks[g.tankOrder[0]], id: 't_new' };
    g.tankOrder.push('t_new');
    useUI.setState({ tool: 'none', focusedTankId: 't_new' });
    vi.advanceTimersByTime(LANDED_MS);
    expect(useUI.getState().panel).toBe('build');

    const offer = withOffer(g, 'white_cloud_minnow');
    rememberOfferReturn(offer.id);
    useUI.setState({ tool: 'tank_place', placingTankTierId: 'g10' });
    returnToOfferAfterPlacing();
    g.tanks.t_new2 = { ...g.tanks[g.tankOrder[0]], id: 't_new2' };
    g.tankOrder.push('t_new2');
    useUI.setState({ tool: 'none', focusedTankId: 't_new2' });
    useUI.setState({ panel: 'livestock' }); // the player opened Livestock during the landing moment
    vi.advanceTimersByTime(LANDED_MS);
    expect(useUI.getState().panel).toBe('livestock');
  });
});
