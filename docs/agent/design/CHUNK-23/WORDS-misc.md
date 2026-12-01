# Chunk 23, lane "misc": every line of text added or changed

For the owner to read (ADR-0059 decision 5). The designs don't cover these; they follow the game's voice.

## Changed

| Where it shows | Old | New | Why |
|---|---|---|---|
| A warning toast when the tour ("Show me around") can't be loaded (`GameHUD.tsx`, `TOUR_LOAD_FAILED`) | The tour didn’t load. Check your connection, then reload the game. | The tour didn’t load. Check your connection, then try again. | B-234 o (ii): pressing "Show me around" again now fetches the tour again, so a reload is no longer needed. |

## Added: Settings › Play & access › Keyboard (B-234 j, finding B-17)

Shown on a computer only (not on a phone or a phone held sideways). The section's title is **Keyboard**; it has
five groups, each a small heading and lines of key caps and words. Key caps read Space, Esc, ←, →, ↑, ↓, ⌘K (a Mac)
or Ctrl+K (elsewhere), Enter, Delete, Backspace, and letters and signs as typed (T, [, /, +, …).

| Group heading | Keys | Words |
|---|---|---|
| Playing | Space | Pause or play (in an open list: scroll it, Shift+Space scrolls back) |
| Playing | 1 2 3 | Normal speed, fast ×3 and very fast ×10 |
| Playing | [ ] | Previous and next tank |
| Playing | T | Open or close the tank card |
| Playing | V | Show the whole room, or return to the tank |
| Playing | F | Feed (in tank view) |
| Playing | N | What next? |
| Playing | / ⌘K (or Ctrl+K) | Find anything |
| Playing | P | Photo mode (in tank view) |
| Playing | H | Just watch (H or Esc to come back) |
| Playing | Esc | Close the top menu, card or panel |
| Photo mode | Space Enter | Take the photo |
| Photo mode | Esc | Leave photo mode |
| The tour | → Enter | Next |
| The tour | ← | Back |
| The tour | Esc | End the tour |
| Placing a tank | R | Turn it (Shift+R turns it back) |
| Placing a tank | Esc | Stop placing |
| Decorating | R | Turn the piece (Shift+R turns it back) |
| Decorating | ] = + | Make it bigger |
| Decorating | [ - | Make it smaller |
| Decorating | F | Take a cutting (when moving decor) |
| Decorating | Delete Backspace | Sell the piece (press twice for one you only point at) |
| Decorating | ← → ↑ ↓ | Turn and tilt the view (with Shift: slide it) |
| Decorating | Esc | Put the piece down, then stop |

## Moved, no new words

- The creature card on a phone held sideways (B-234 l): the portrait, the species line, the chips, the sex note and
  the ribbons move from the card's header to the top of its scrolling body; the name stays in the header.
- Toasts over an open phone sheet (B-234 h): the same toasts, one at a time.
