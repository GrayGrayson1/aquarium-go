/**
 * chunk 23 (lane market, item 4; BACKLOG B-234 (d), finding C-5) — in a shared shop, what THIS member can spend: the
 * pool's own rule (`canSpend` in src/sim/pool.ts: the allowance left today plus approved money), never more than the
 * pool holds. The Market said "$5,240 available" to a member on "Asks first" who could spend nothing; it now says what
 * they can spend, and the offer's buy bar weighs the price against it.
 */
import type { GameState } from '@/types';
import { useSharedMode } from '@/state/sharedMode';
import { canSpend, spendsFreely } from '@/sim/pool';
import { useShared } from '@/ui/shared/store';

/**
 * What a member can spend now, or null when the whole balance is theirs to spend: a solo game, the owner, or a member
 * who spends freely. Nothing while the shop is in debt.
 */
export function memberSpend(g: GameState, you: { id: string; owner?: boolean } | null | undefined): number | null {
  if (!you) return null;
  try {
    const actor = { id: you.id, owner: !!you.owner };
    if (spendsFreely(g, actor)) return null;
    const can = canSpend(g, actor);
    const money = Number.isFinite(g.finance.money) ? g.finance.money : 0;
    return Math.max(0, Math.min(money, Number.isFinite(can) ? can : money));
  } catch {
    return null;
  }
}

/** This player's limit in the shared shop on screen (null: a solo game, or no limit). */
export function useMemberSpend(g: GameState | null | undefined): number | null {
  const shared = useSharedMode((s) => s.club !== null);
  const you = useShared((s) => s.you);
  return shared && g ? memberSpend(g, you) : null;
}
