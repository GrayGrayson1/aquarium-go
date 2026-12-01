// @vitest-environment node
/**
 * chunk 23 (B-234 f, finding B-19) — the tank card's header names each problem once. A heater stuck on was three lines
 * (the animals harmed by it, the water's "Heater stuck on — overheating!", the gear check's "The 100 W Aquarium Heater
 * is stuck on…"); different problems stay apart, and the line kept has the fix link.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/types';
import { FIXTURES } from '@/dev/fixtures';
import { buildScenario, presetById } from '@/dev/scenario';
import { getWaterReport } from '@/sim/water';
import { tankAttention, type AttentionItem } from '@/ui/common/notify';
import { fixForAttention, type FixLink } from '@/ui/common/fixLinks';
import { distinctLines } from '@/ui/cards/headLines';

const scenario = (id: string): GameState => structuredClone(buildScenario(presetById(id)!.recipe, { fixtures: FIXTURES, now: 1_700_000_000_000 }).state);
const tankNamed = (g: GameState, name: string) => Object.values(g.tanks).find((t) => t.name === name)!;

/** The header's lines for one tank, as TankCard works them out. */
function header(g: GameState, name: string) {
  const tank = tankNamed(g, name);
  const items = tankAttention(g, tank.id).items;
  const report = getWaterReport(g, tank.id);
  return { items, lines: distinctLines(items, (it) => fixForAttention(g, tank, it, report)) };
}

const item = (text: string, level: 'watch' | 'danger' = 'watch', extra: Partial<AttentionItem> = {}): AttentionItem => ({ level, source: 'water', text, tab: 'water', ...extra });
const unitLink = (equip: string, label = 'Repair'): FixLink => ({ label, to: { kind: 'card', tankId: 't1', tab: 'gear', fix: `equip-${equip}` } });
const careLink: FixLink = { label: 'Water change', to: { kind: 'card', tankId: 't1', tab: 'water', fix: 'water-change' } };

describe('B-19: a stuck heater is one line in the tank card’s header', () => {
  it('the heater-stuck preset: three lines about the heater become one, with its Switch it off link', () => {
    const g = scenario('heater-stuck');
    const { items, lines } = header(g, 'Planted Tetras');
    // the finding as it was: every line the attention list has names the heater
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(items.every((i) => /heater/i.test(i.text))).toBe(true);
    // one line now: the fullest words (who is harmed, and by what), at Danger, with the way to the switch
    expect(lines).toHaveLength(1);
    expect(lines[0].level).toBe('danger');
    expect(lines[0].text).toMatch(/being harmed by the water — heater stuck on/i);
    expect(lines[0].link?.label).toBe('Switch it off');
    expect(lines[0].link?.to).toMatchObject({ kind: 'card', tab: 'gear' });
  });

  it('a line whose words hold another’s keeps the fuller words, wherever it stands', () => {
    const lines = distinctLines([item('Heater stuck on — overheating!', 'danger'), item('8 cherry shrimp are being harmed by the water — heater stuck on — overheating!', 'danger')], () => null);
    expect(lines.map((l) => l.text)).toEqual(['8 cherry shrimp are being harmed by the water — heater stuck on — overheating!']);
  });

  it('two lines that lead to the same unit are one problem: the first line stays, with the worst level and a link', () => {
    const a = item('Filtration is too low for this tank', 'danger');
    const b = item('The Sponge Filter has failed — repair or replace it.', 'watch', { source: 'gear', tab: 'gear', equipmentId: 'f1' });
    const lines = distinctLines([a, b], (it) => (it === b ? unitLink('f1') : unitLink('f1', 'Repair it')));
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toBe('Filtration is too low for this tank');
    expect(lines[0].level).toBe('danger');
    expect(lines[0].link).toEqual(unitLink('f1', 'Repair it'));
    // a line with no link isn't folded by another's unit (only by its words)
    expect(distinctLines([a, b], (it) => (it === b ? unitLink('f1') : null))).toHaveLength(2);
  });

  it('different problems stay apart, even with the same fix (ammonia and nitrite both want a water change)', () => {
    const lines = distinctLines([item('Ammonia is rising', 'danger'), item('Nitrite is rising', 'danger'), item('Food is running low — restock in Market › Supplies.', 'watch', { source: 'food', tab: null })], (it) => (/Food/.test(it.text) ? null : careLink));
    expect(lines.map((l) => l.text)).toEqual(['Ammonia is rising', 'Nitrite is rising', 'Food is running low — restock in Market › Supplies.']);
    // two failed units are two problems
    const two = distinctLines([item('The Heater has failed — repair or replace it.'), item('The Light has failed — repair or replace it.')], (it) => unitLink(/Heater/.test(it.text) ? 'h1' : 'l1'));
    expect(two).toHaveLength(2);
  });

  it('very short words don’t make two lines the same, and the short form is what shows', () => {
    const lines = distinctLines([item('Too warm'), item('The room is too warm for the chiller to keep up')], () => null);
    expect(lines).toHaveLength(2);
    const worn = distinctLines([item('The Heater is wearing out (40%) — repair it before it fails.', 'watch', { short: 'The Heater is wearing out — repair it.' })], () => null);
    expect(worn[0].text).toBe('The Heater is wearing out — repair it.');
  });

  it('a tank with one problem keeps its one line (the ammonia crisis)', () => {
    const g = scenario('ammonia-crisis');
    const { items, lines } = header(g, 'Community');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(items.length);
    // nothing the list had is lost unless another line says it: each item's words are in a kept line, or it shares a unit
    for (const it of items) expect(lines.some((l) => l.item === it || l.text.toLowerCase().includes(it.text.toLowerCase().replace(/[.!]+$/, '')) || it.text.length < 12 || !!l.link)).toBe(true);
  });
});
