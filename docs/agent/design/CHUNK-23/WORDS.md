# Chunk 23: every line of text it added or changed

For the owner to read in one place (ADR-0059 decision 5). Chunk 23 finished what the friction pass left (BACKLOG
B-234, IDEAS 6 and the owner's answers O1 to O3). The designs don't cover these lines; they follow the game's voice,
and many reuse the game's existing words in a new place. "{…}" is filled in by the game. To change a line, say which.

## The guide

The waiting steps are "A visitor!", "Word gets around" and the upgrade step ("A nursery", "Room to grow", "Room for a
group", "Better life support").

| Where it shows | Before | Now |
|---|---|---|
| The guide card, a waiting step, its button when the line says what's wrong with a tank (for example "Friends won’t visit until Finn is doing better. Finn is starving — feed it micro pellets right away.") | "Open Tanks" (betta, seahorse), "Open Build" (axolotl, puffer, clownfish), or no button ("A visitor!", "Word gets around") | The tank card's own fix for that line (existing words, new place): "Feed", "Target feed", "Feed {name}", "Buy food", "Open Supplies", "Water change", "Repair", "Open Equipment" and the rest of the tank card's fix links |
| The same, when the line has nothing to quote ("…Open the tank card to see what’s wrong.") | as above | Open the tank card (existing words: the water step's button) |
| The same, once a feed fix has opened the food picker | — | Pick a food (existing words: the feed step's hint) |
| A waiting step while an animal is very hungry but friends still come (the step said nothing) | — | The tank's own line (existing words, new place), for example "Finn is very hungry — time to feed it micro pellets." |
| The guide card's done line when the guide's ×3 stops because an animal is in trouble | — | Back to normal speed. (existing words: the end of "{done} Back to normal speed.") |
| The seahorse's "Slow food" step, its button (the step says "Tap Target…", as the tool rail names it) | Target feed | Open Target |

No new words: "A visitor!" is done as it begins when a friend tipped during an earlier step, with its existing line
"Your first money from the hobby!"; the water step counts only while the card shows Water, and "Open the tank card"
turns the card to Water; "Follow {name}" and "Meet them" act on the animal they name; Find anything, a swipe on a
reading and a hidden tab no longer cut the guide's reading short.

## Buying and placing a tank (Build)

`{name}` is a tank size's name ("10 Gallon"), `{price}` the kit's total, `{Animals}` the offer's animals as its page
names them ("White Cloud Mountain minnows").

| Where it shows | Before | Now |
|---|---|---|
| The placement bar while placing a new tank, on a touch screen | Tap a spot to preview your new tank, then tap it again (or Place here) to buy it | Tap a spot, then Place here · two fingers move the room |
| The placement bar while moving a tank, on a touch screen | Tap a spot to preview the tank there, then tap it again (or Move here) to move it | Tap a spot, then Move here · two fingers move the room |
| The room view's chips while a tank is placed or moved, in place of "Facility map" (it moves the ghost and the camera to a spot that fits) | Facility map (it opened Operations › Map and dropped the placement) | Free spot |
| That chip's tooltip | — | Show a spot where the tank fits |
| A warning toast when "Free spot" finds no spot on the floor | — | No spot on this floor fits the {name}. |
| The ghost's label on a touch screen, on the spot the game picked (a placement now starts there), buying | — | {name} fits here · the kit is {price} |
| The same, moving a tank (after "Free spot") | — | {name} fits here |
| Build › Tanks, at the top of "2 · Size", when reached from a shop offer ("New tank", "Set up a cool-water tank") | — | {Animals} need at least {n} gallons as adults. The sizes marked **Big enough** fit them. |
| Build › Tanks, a tag beside each size at least that big (same visit) | — | Big enough |

Unchanged: after a tap on a touch screen the ghost's label still says "{name} — tap again to buy the kit ({price})";
on a computer the bar and the label keep their words ("{name} — click to buy kit ({price}) · R rotate · Esc cancel"),
and the placement starts on the spot the game picked there too, with the camera on it (the label shows before the
pointer reaches the room); "Facility map" is back once the placement ends. After Place here,
a placement started from a shop offer goes back to that offer.

## The tank card and the tank bar

`{unit}` is a unit's catalogue name ("100 W Aquarium Heater").

| Where it shows | Before | Now |
|---|---|---|
| The top of the Equipment tab, one line per failed unit (only while one has failed) | — | The {unit} has failed. |
| The same, for a heater stuck on and still switched on | — | The {unit} is stuck on. |
| That line's link (scrolls to the unit's row and makes it glow) | — | Jump to it ↓ |
| The tank card's header, a tank no aquarist looks after, with an aquarist on the team (goes to that aquarist's "Change tanks", glowing) | (nothing) | No keeper for this tank · **Assign one** |
| The same, with no aquarist and room to hire (goes to an aquarist applying, or Hiring); in a shared shop only for the owner and members who spend freely (others can't hire: they see no line then) | (nothing) | No keeper for this tank · **Hire one** |
| That line's tooltip | — | No aquarist looks after this tank: you feed it and change its water. Open Staff |
| The tank bar, the ⌄ button beside the name (two tanks or more; on a phone at the right end of the name's row): tooltip | — | All tanks |
| Its screen-reader name | — | All tanks ({n}) |
| The tank picker's title | — | Your tanks · {n} |
| Its close button (screen reader) | — | Close the list of tanks |
| Its search box (eight tanks or more): placeholder | — | Find a tank |
| The search box (screen reader) | — | Find a tank by name |
| The list (screen reader) | — | Tanks |
| No tank matches the search | — | No tank called “{query}”. |
| Each row | — | The tank's name, its status word ("Healthy", "Watch", "Danger": the tank bar's), "{n} gal" |

No new words: a problem the header named up to three times (the animals it harms, the water's line, the gear's line)
shows once, the fullest line with its fix link, and "{n} more in the tabs below." counts problems, not lines. "Cared
for by …" now opens Staff on that keeper's card, glowing.

## The Market, "What next?" and shared shops

| Where it shows | Before | Now |
|---|---|---|
| Market › Shop, each animal's card (O2): a small tag with an icon and a colour, the offer page's verdict for the best of your tanks of its water (the existing short verdict words) | — | Excellent · Usually compatible · Conditional · High risk · Incompatible |
| That tag's tooltip, and the card's name for a screen reader (after the price) | — | {verdict} in {tank} (e.g. "High risk in Betta Home") |
| A shared shop, the top of every Market tab, for a member who can't spend the whole pool | — | You can spend {amount} of the pool’s {pool}. (e.g. "You can spend $0 of the pool’s $5,240.") |
| That line's link, and an offer's buy bar when the pool has the price but the member may not spend it (opens the Shop money sheet) | — | Ask for money |
| A shared shop, an offer's buy bar, for that member | {money} left after · You need {amount} more | {amount} left to spend after · You can spend {amount} |
| A shared shop, the Market's subtitle on a computer, for that member | {money} available · … | {money} in the pool · … |
| A shared shop on a phone, the pill's first line (O3). **The ▾ went:** with both the count and the ▾ the pill pushed the speed buttons into the money at 360 px. The pill still opens the dropdown; with ten or more here the line is half a point smaller. **The owner may prefer otherwise** (OWNER_QUESTIONS O5). | Shared ▾ | Shared · {n} (e.g. "Shared · 2") |
| Market › Supplies › Equipment: chips over the list when it has more than one kind (Build › Equipment's chip words) | — | Everything · Filters · Heaters · Chillers · Fans · Lights · Air stones · Powerheads · Wavemakers · Skimmers · Top-off · CO₂ · Feeders · Dosers · UV · Refugiums · Lids · Water changers |
| The listing wizard opened from an animal's card now starts on "Set your price"; for the starter, that step shows "Which animal?"'s existing warning | — | Your starter is selected / {name} was your very first companion. You can still sell them — just making sure. |

No new words: in "What next?" (O1), eggs or young being eaten and hungry fry ("Look after the young", the clutch's own
warning) move to the first group, above bids, shows and rare offers; unclaimed rewards were already one line with
their count and stay in their group. A counter-offer's Send opens clear of a sideways phone's tab bar. While the
guide waits for friends (after the lanes, the fit lane), "What next?"'s guide row says the guide card's own line
("Finn is very hungry — time to feed it …") and its button does the card's fix ("Feed", "Buy food"…; the way to money
when the player can't pay, with the reason after the line), in place of the step's first sentence and "Open Tanks".
A shop card's verdict now follows a change to the tank at once (review 1), with the same words.

## Settings, the tour, toasts and the animal card

| Where it shows | Before | Now |
|---|---|---|
| A warning toast when the tour ("Show me around") can't be loaded (pressing it again now fetches the tour again) | The tour didn’t load. Check your connection, then reload the game. | The tour didn’t load. Check your connection, then try again. |

**Settings › Play & access › Keyboard** (new, a computer only). Five groups, each a small heading and lines of key
caps and words. Key caps read Space, Esc, ←, →, ↑, ↓, ⌘K (a Mac) or Ctrl+K (elsewhere), Enter, Delete, Backspace,
and letters and signs as typed.

| Group | Keys | Words |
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

Moved, no new words: on a phone held sideways the animal card keeps only the name in its header (the portrait,
species line, chips, sex note and ribbons lead its scrolling body); over an open phone sheet toasts show one at a
time (the next waits and comes when the first goes).
