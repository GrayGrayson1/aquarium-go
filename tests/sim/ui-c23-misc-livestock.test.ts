/**
 * chunk 23 (B-234 o i) — the Livestock list's remembered place (chunk 22, L-2) applies on the way back from the
 * animal's card it opened: while that card is open, or just after it closed (Back closes it and opens the list in
 * the same moment). It had no time limit: a Livestock opened from the dock much later came back to an old search.
 */
import { describe, it, expect } from 'vitest';
import { PLACE_AFTER_CARD_MS, placeApplies } from '@/ui/panels/livestock/LivestockPanel';

describe('B-234 o (i): the remembered place has a time limit', () => {
  const place = (closedAt: number | null) => ({ creatureId: 'c1', closedAt });

  it('applies while the card it opened is still open', () => {
    expect(placeApplies(place(null), 'c1', 1_000_000)).toBe(true);
  });

  it('applies just after that card closed (Back), not much later (the dock)', () => {
    expect(placeApplies(place(10_000), null, 10_000 + 200)).toBe(true);
    expect(placeApplies(place(10_000), null, 10_000 + PLACE_AFTER_CARD_MS)).toBe(true);
    expect(placeApplies(place(10_000), null, 10_000 + PLACE_AFTER_CARD_MS + 1)).toBe(false);
    expect(placeApplies(place(10_000), null, 10_000 + 5 * 60_000)).toBe(false);
  });

  it('a card that never closed while another animal is chosen, or no place at all: no', () => {
    expect(placeApplies(place(null), 'c2', 5)).toBe(false);
    expect(placeApplies(place(null), null, 5)).toBe(false);
    expect(placeApplies(null, 'c1', 5)).toBe(false);
  });

  it('the window is short: Back opens the list in the same moment', () => {
    expect(PLACE_AFTER_CARD_MS).toBeLessThanOrEqual(2_000);
  });
});
