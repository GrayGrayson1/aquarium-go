/**
 * chunk 23 (ADR-0059, BACKLOG B-234 n) — labels pinned in the 3D scene (drei <Html>) draw under the game's UI layer
 * (`.ag-ui`, z-index 10: the HUD, the placement bar, panels, cards), as chunk 22 made the room's attention dots
 * (S-9). drei gives each label a z-index inside its `zIndexRange` (its default reaches 16777271), so every label in
 * the game's render code must name a range whose top is under 10. The placement ghost's label and the decor editor's
 * two labels used up to 20. (src/dev's art galleries aren't the game.)
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '../../src/render');
const UI_LAYER_Z = 10; // .ag-ui in src/ui/styles/shell.css

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(n) ? [p] : [];
  });
}

/** Every `<Html …>` opening tag in a source file (its attributes up to the tag's `>`). */
function htmlTags(src: string): string[] {
  const out: string[] = [];
  const re = /<Html\s/g; // (a tag with attributes: not "<Html>" in a comment)
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let depth = 0;
    let i = m.index + 5;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push(src.slice(m.index, i + 1));
  }
  return out;
}

describe('B-234 (n): scene labels stay under the UI layer', () => {
  const tags = files(ROOT).flatMap((f) => htmlTags(readFileSync(f, 'utf8')).map((tag) => ({ f: f.slice(ROOT.length + 1), tag })));
  it('finds the labels (the room’s dots, the placement ghost’s, the decor editor’s two)', () => {
    const where = tags.map((t) => t.f);
    expect(where).toContain('facility/RoomTankDots.tsx');
    expect(where).toContain('facility/PlacementGhost.tsx');
    expect(where.filter((f) => f === 'decor/DecorEditor.tsx')).toHaveLength(2);
  });
  it('every one names a z-index range whose top is under the UI layer’s', () => {
    for (const { f, tag } of tags) {
      const m = /zIndexRange=\{\[\s*(\d+)\s*,\s*(\d+)\s*\]\}/.exec(tag);
      expect(m, `${f}: ${tag}`).not.toBeNull();
      expect(Math.max(Number(m![1]), Number(m![2])), `${f}: ${tag}`).toBeLessThan(UI_LAYER_Z);
    }
  });
});
