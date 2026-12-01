/**
 * chunk 23 (B-234 f, finding B-19) — the tank card's header names each problem once.
 *
 * The header's lines come from three places that can describe one problem in their own words: the sim's reasons
 * ("8 cherry shrimp are being harmed by the water — heater stuck on — overheating!", then the water's own "Heater stuck
 * on — overheating!") and the card's gear check ("The 100 W Aquarium Heater is stuck on — switch it off, then repair
 * it."). A tank in Danger said the same thing three times. The sim is left as it is: here two lines are the same
 * problem when one's words hold the other's, or when both lead to the same unit of equipment (its row on the
 * Equipment tab). The first of them (the most urgent: the items come sorted) keeps its place, with the fuller words
 * and the group's worst level and first fix link. Pure (node-safe; tests/sim/ui-c23-tank-head.test.ts). OWNER: lane
 * "tank" (chunk 23).
 */
import type { FixLink } from '../common/fixLinks';

export interface HeadLine<I> {
  item: I;
  /** The words to show (the fullest of the lines folded into this one). */
  text: string;
  level: 'watch' | 'danger';
  link: FixLink | null;
}

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[\s ]+/g, ' ')
    .replace(/[.!?:;,\s]+$/, '')
    .trim();

/** Words this short ("Needs attention") say too little to call two lines the same. */
const MIN_SHARED = 12;

/** The unit of equipment a link leads to (its row on the Equipment tab), or null. */
function unitOf(link: FixLink | null): string | null {
  return link && link.to.kind === 'card' && link.to.fix.startsWith('equip-') ? `${link.to.tankId}:${link.to.fix}` : null;
}

function sameProblem(a: string, b: string, ua: string | null, ub: string | null): boolean {
  if (ua && ua === ub) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= MIN_SHARED && long.includes(short);
}

/**
 * Fold lines that state the same problem into one. `items` come most urgent first; `linkOf` gives each its fix link
 * (null: none). Order is kept; a later line that repeats an earlier one is dropped, its words kept when they are fuller.
 */
export function distinctLines<I extends { level: 'watch' | 'danger'; text: string; short?: string }>(items: readonly I[], linkOf: (item: I) => FixLink | null): HeadLine<I>[] {
  const out: (HeadLine<I> & { key: string; unit: string | null })[] = [];
  for (const item of items) {
    const words = item.short ?? item.text;
    const key = norm(item.text);
    const link = linkOf(item);
    const unit = unitOf(link);
    const same = out.find((o) => sameProblem(o.key, key, o.unit, unit));
    if (!same) {
      out.push({ item, text: words, level: item.level, link, key, unit });
      continue;
    }
    if (item.level === 'danger') same.level = 'danger';
    if (!same.link && link) {
      same.link = link;
      same.unit = unit;
    }
    // the fuller of two lines where one holds the other ("8 cherry shrimp are being harmed by the water — heater stuck
    // on…" over "Heater stuck on…"); two lines about one unit in different words keep the first's
    if (key.length > same.key.length && key.includes(same.key)) {
      same.text = words;
      same.key = key;
    }
  }
  return out.map(({ item, text, level, link }) => ({ item, text, level, link }));
}

/** Two links that go to the same place (one button for both: the header shows it on the first line only). */
export const linkKey = (l: FixLink | null): string => (l ? JSON.stringify(l.to) : '');
