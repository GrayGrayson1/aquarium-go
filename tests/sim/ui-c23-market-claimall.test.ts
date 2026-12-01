// @vitest-environment node
/**
 * chunk 23 (lane market, item 8; BACKLOG B-234 (o)) — "Claim all" takes one round at a time, and the round ends when
 * every claim has been answered: not after 5 s whatever came back (a shared shop's slow step let a second tap send every
 * claim again).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command, CommandResult } from '@/sim/commands';
import { CLAIM_ALL_NET_MS, claimAll, claimAllBusy } from '@/ui/panels/research/ResearchPanel';

type After = (r: CommandResult | null) => void;
/** A send that holds every claim's answer until the test gives it (a shared shop's step). */
function heldSend() {
  const sent: { cmd: Command; after: After }[] = [];
  const send = ((cmd: Command, opts: { after?: After } = {}) => void sent.push({ cmd, after: opts.after ?? (() => {}) })) as Parameters<typeof claimAll>[1];
  return { sent, send };
}
const refused: CommandResult = { ok: false, message: 'Already claimed.' };

describe('chunk 23 B-234 (o): Claim all frees when its claims are answered', () => {
  beforeEach(() => {
    vi.stubGlobal('window', globalThis);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('a second tap while the answers are slow sends nothing, however long they take; the answers free it', () => {
    const { sent, send } = heldSend();
    claimAll(['q_a', 'q_b', 'q_c'], send);
    expect(sent.map((s) => (s.cmd as { quest: string }).quest)).toEqual(['q_a', 'q_b', 'q_c']);
    expect(claimAllBusy()).toBe(true);
    // well past chunk 22's 5 s: still waiting, and a second tap sends nothing
    vi.advanceTimersByTime(10_000);
    claimAll(['q_a', 'q_b', 'q_c'], send);
    expect(sent).toHaveLength(3);
    expect(claimAllBusy()).toBe(true);
    // two answers in: still one to come
    sent[0].after(refused);
    sent[1].after(null);
    expect(claimAllBusy()).toBe(true);
    sent[2].after(refused);
    expect(claimAllBusy()).toBe(false);
    // the next round goes
    claimAll(['q_d'], send);
    expect(sent).toHaveLength(4);
    sent[3].after(refused);
    expect(claimAllBusy()).toBe(false);
  });

  it('answered at once (a solo game): free straight away', () => {
    const send = ((_cmd: Command, opts: { after?: After } = {}) => opts.after?.(refused)) as Parameters<typeof claimAll>[1];
    claimAll(['q_a', 'q_b'], send);
    expect(claimAllBusy()).toBe(false);
  });

  it('an answer that never comes is freed only by the last-resort net', () => {
    const { sent, send } = heldSend();
    claimAll(['q_a'], send);
    vi.advanceTimersByTime(CLAIM_ALL_NET_MS - 1);
    expect(claimAllBusy()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(claimAllBusy()).toBe(false);
    // a new round, then the first round's late answer: the new round still waits for its own
    claimAll(['q_b'], send);
    expect(claimAllBusy()).toBe(true);
    sent[0].after(refused);
    expect(claimAllBusy()).toBe(true);
    sent[1].after(refused);
    expect(claimAllBusy()).toBe(false);
  });
});
