# Chunk 23, the tank lane: every line of text added or changed

For the owner to read (ADR-0059 decision 5). Old → new, and where it shows. `{unit}` is a unit's catalogue name
("100 W Aquarium Heater"), `{n}` a number, `{query}` what the player typed.

## B-234 (f), finding B-19: the tank card's header

No words added or changed. A problem the header named up to three times (the animals it harms, the water's line, the
gear check's line) now shows once: the fullest of the lines, with its fix link. The count line "{n} more in the tabs
below." now counts problems, not lines.

## B-234 (g), finding B-20: the Equipment tab

| Where | Old | New |
|---|---|---|
| Top of the Equipment tab, only while a unit has failed (one line per failed unit) | — | "The {unit} has failed." |
| The same line for a heater stuck on and still switched on | — | "The {unit} is stuck on." |
| Its link (scrolls to the unit's row and makes it glow) | — | "Jump to it ↓" (as chunk 22's "Jump to care ↓") |

## B-234 (i), finding B-22: the keeper line

| Where | Old | New |
|---|---|---|
| Tank card header, "Cared for by …" | (opened Staff at its top) | Unchanged words; it now opens Staff on that keeper's card, glowing |
| Tank card header, a tank no aquarist looks after, with an aquarist on the team | nothing | "No keeper for this tank · **Assign one**" (goes to that aquarist's "Change tanks", glowing) |
| The same, with no aquarist on the team and room to hire | nothing | "No keeper for this tank · **Hire one**" (goes to an aquarist applying, or the Hiring section) |
| That line's tooltip | — | "No aquarist looks after this tank: you feed it and change its water. Open Staff" |

## IDEAS 6, finding B-6: the tank picker

| Where | Old | New |
|---|---|---|
| Tank bar, the ⌄ button beside the name (two tanks or more; on a phone at the right end of the name’s row): tooltip | — | "All tanks" |
| Its screen-reader name | — | "All tanks ({n})" |
| The picker's title | — | "Your tanks · {n}" |
| Its close button (screen reader) | — | "Close the list of tanks" |
| Its search box (eight tanks or more): placeholder | — | "Find a tank" |
| The search box (screen reader) | — | "Find a tank by name" |
| The list (screen reader) | — | "Tanks" |
| No tank matches | — | "No tank called “{query}”." |
| Each row | — | the tank's name, its status word ("Healthy", "Watch", "Danger": the tank bar's), "{n} gal" |
