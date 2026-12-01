/**
 * chunk 23 (B-234 j, finding B-17) — the keyboard shortcuts, for Settings › Play & access › Keyboard.
 *
 * The keys are bound in several handlers (the game's in `hud/GameHUD.tsx`, Find's in `search/FindAnything.tsx`, photo
 * mode's, the tour's, the placement ghost's, the decor editor's and the decorating camera's), not in one table, so this
 * list names their `KeyboardEvent.key` values and `tests/sim/ui-c23-misc-keys.test.ts` reads each handler's source and
 * fails when a bound key is missing here: the list cannot drift from the code without a red test.
 */

export interface KeyLine {
  /** `KeyboardEvent.key` values ('Mod+k': ⌘K on a Mac, Ctrl+K elsewhere). */
  keys: readonly string[];
  what: string;
}

export interface KeyGroup {
  id: 'game' | 'photo' | 'tour' | 'build' | 'decor';
  title: string;
  lines: readonly KeyLine[];
}

export const KEY_GROUPS: readonly KeyGroup[] = [
  {
    id: 'game',
    title: 'Playing',
    lines: [
      { keys: [' '], what: 'Pause or play (in an open list: scroll it, Shift+Space scrolls back)' },
      { keys: ['1', '2', '3'], what: 'Normal speed, fast ×3 and very fast ×10' },
      { keys: ['[', ']'], what: 'Previous and next tank' },
      { keys: ['t'], what: 'Open or close the tank card' },
      { keys: ['v'], what: 'Show the whole room, or return to the tank' },
      { keys: ['f'], what: 'Feed (in tank view)' },
      { keys: ['n'], what: 'What next?' },
      { keys: ['/', 'Mod+k'], what: 'Find anything' },
      { keys: ['p'], what: 'Photo mode (in tank view)' },
      { keys: ['h'], what: 'Just watch (H or Esc to come back)' },
      { keys: ['Escape'], what: 'Close the top menu, card or panel' },
    ],
  },
  {
    id: 'photo',
    title: 'Photo mode',
    lines: [
      { keys: [' ', 'Enter'], what: 'Take the photo' },
      { keys: ['Escape'], what: 'Leave photo mode' },
    ],
  },
  {
    id: 'tour',
    title: 'The tour',
    lines: [
      { keys: ['ArrowRight', 'Enter'], what: 'Next' },
      { keys: ['ArrowLeft'], what: 'Back' },
      { keys: ['Escape'], what: 'End the tour' },
    ],
  },
  {
    id: 'build',
    title: 'Placing a tank',
    lines: [
      { keys: ['r'], what: 'Turn it (Shift+R turns it back)' },
      { keys: ['Escape'], what: 'Stop placing' },
    ],
  },
  {
    id: 'decor',
    title: 'Decorating',
    lines: [
      { keys: ['r'], what: 'Turn the piece (Shift+R turns it back)' },
      { keys: [']', '=', '+'], what: 'Make it bigger' },
      { keys: ['[', '-'], what: 'Make it smaller' },
      { keys: ['f'], what: 'Take a cutting (when moving decor)' },
      { keys: ['Delete', 'Backspace'], what: 'Sell the piece (press twice for one you only point at)' },
      { keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], what: 'Turn and tilt the view (with Shift: slide it)' },
      { keys: ['Escape'], what: 'Put the piece down, then stop' },
    ],
  },
];

const NAMES: Record<string, string> = { ' ': 'Space', Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };

/** What a key's cap says. `mac`: ⌘ for 'Mod'. */
export function keyLabel(key: string, mac: boolean): string {
  if (key === 'Mod+k') return mac ? '⌘K' : 'Ctrl+K';
  return NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}
