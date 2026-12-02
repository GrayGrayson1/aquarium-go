/**
 * chunk 23 (B-234 j, finding B-17) — Settings' list of keyboard shortcuts (`src/ui/settings/keys.ts`) against the code
 * that binds them. The bindings live in several handlers, not one table, so this test reads each handler's source:
 * every key a handler binds is listed in its group, and every key listed is bound there. A new key, or one taken
 * away, turns it red until the list says so.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { KEY_GROUPS, keyLabel, type KeyGroup } from '@/ui/settings/keys';

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8');

/** The source between two markers (both must be there, in order). */
function region(file: string, from: string, to: string): string {
  const s = src(file);
  const a = s.indexOf(from);
  expect(a, `${file}: "${from}"`).toBeGreaterThanOrEqual(0);
  const b = s.indexOf(to, a + from.length);
  expect(b, `${file}: "${to}"`).toBeGreaterThan(a);
  return s.slice(a, b);
}

/** The `KeyboardEvent.key` values a handler's source compares with (letters in lower case; ⌘/Ctrl+K as 'Mod+k'). */
function boundKeys(code: string): Set<string> {
  const out = new Set<string>();
  const add = (k: string) => out.add(k.length === 1 ? k.toLowerCase() : k);
  for (const m of code.matchAll(/case '([^']+)':/g)) add(m[1]);
  for (const m of code.matchAll(/e\.key(?:\.toLowerCase\(\))? [!=]== '([^']+)'/g)) add(m[1]);
  // Find: `k === 'k'` after a metaKey / ctrlKey check
  for (const m of code.matchAll(/\(e\.metaKey \|\| e\.ctrlKey\)[^\n]*k === '(.)'/g)) out.add(`Mod+${m[1]}`);
  return out;
}

const HANDLERS: { group: KeyGroup['id']; file: string; from: string; to: string; min: number }[] = [
  { group: 'game', file: 'ui/hud/GameHUD.tsx', from: 'if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;', to: "window.addEventListener('keydown', onKey);", min: 12 },
  { group: 'game', file: 'ui/search/FindAnything.tsx', from: 'export function useFindKeys', to: "window.addEventListener('keydown', onKey);", min: 2 },
  { group: 'photo', file: 'ui/photo/PhotoMode.tsx', from: 'if (e.repeat) return; // holding Space', to: "window.addEventListener('keydown', onKey);", min: 3 },
  { group: 'tour', file: 'ui/tutorial/Tour.tsx', from: '// keys: → / Enter next', to: "window.addEventListener('keydown', onKey, true);", min: 4 },
  { group: 'build', file: 'render/facility/PlacementGhost.tsx', from: '// keyboard: R rotate, Escape cancel', to: "window.addEventListener('keydown', onKey);", min: 2 },
  { group: 'decor', file: 'render/decor/DecorEditor.tsx', from: 'key: (e: KeyboardEvent) => {', to: 'const live = useRef(handlers);', min: 10 },
  { group: 'decor', file: 'render/camera/CameraRig.tsx', from: "if (rig.mode !== 'decorate'", to: "window.addEventListener('keydown', onKey);", min: 4 },
];

const listed = (id: KeyGroup['id']) => new Set(KEY_GROUPS.find((g) => g.id === id)!.lines.flatMap((l) => l.keys));

describe('B-17: the keyboard list in Settings names every key the game binds', () => {
  for (const h of HANDLERS) {
    it(`${h.file}: each bound key is listed under "${KEY_GROUPS.find((g) => g.id === h.group)?.title}"`, () => {
      const keys = boundKeys(region(h.file, h.from, h.to));
      // (a moved marker that caught nothing would pass by itself)
      expect(keys.size, `${h.file} keys read: ${[...keys].join(' ')}`).toBeGreaterThanOrEqual(h.min);
      const missing = [...keys].filter((k) => !listed(h.group).has(k));
      expect(missing, `${h.file}: bound but not in keys.ts`).toEqual([]);
    });
  }

  it('lists no key that its handlers do not bind', () => {
    for (const g of KEY_GROUPS) {
      const bound = new Set(HANDLERS.filter((h) => h.group === g.id).flatMap((h) => [...boundKeys(region(h.file, h.from, h.to))]));
      expect([...listed(g.id)].filter((k) => !bound.has(k)), `${g.id}: listed but not bound`).toEqual([]);
    }
  });

  it('every group has lines, and every line a key and words', () => {
    expect(KEY_GROUPS.map((g) => g.id)).toEqual(['game', 'photo', 'tour', 'build', 'decor']);
    for (const g of KEY_GROUPS) {
      expect(g.lines.length).toBeGreaterThan(0);
      for (const l of g.lines) {
        expect(l.keys.length).toBeGreaterThan(0);
        expect(l.what.trim().length).toBeGreaterThan(2);
      }
    }
  });

  it('the caps say Space, Esc, the arrows and ⌘K or Ctrl+K', () => {
    expect(keyLabel(' ', false)).toBe('Space');
    expect(keyLabel('Escape', true)).toBe('Esc');
    expect(keyLabel('ArrowLeft', false)).toBe('←');
    expect(keyLabel('t', false)).toBe('T');
    expect(keyLabel('[', false)).toBe('[');
    expect(keyLabel('Mod+k', true)).toBe('⌘K');
    expect(keyLabel('Mod+k', false)).toBe('Ctrl+K');
    expect(keyLabel('Backspace', false)).toBe('Backspace');
  });

  it('Settings renders the list from keys.ts, on a computer only, loaded on demand', () => {
    expect(src('ui/settings/KeysSection.tsx')).toMatch(/KEY_GROUPS\.map/);
    const s = src('ui/settings/SettingsPanel.tsx');
    expect(s).toMatch(/function KeysSection\(\) \{\s*const phone = useMedia\(MOBILE_QUERY\);\s*if \(phone\) return null;/);
    expect(s).toMatch(/lazy\(\(\) => import\('\.\/KeysSection'\)\)/);
    expect(s).not.toMatch(/from '\.\/keys'/); // (the list stays out of the main chunk)
  });
});
