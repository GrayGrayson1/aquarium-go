# Chunk 23, lane market: every line of text added or changed

For the owner to read (ADR-0059 decision 5). The designs don't cover these. "{…}" is filled in by the game. To change a
line, say which.

## New lines

| Where it shows | Text |
|---|---|
| Market › Shop, each animal's card (O2): a small tag with an icon and a colour, the verdict the offer's page shows for the best of your tanks of its water (the game's existing short verdict words) | Excellent · Usually compatible · Conditional · High risk · Incompatible |
| The same tag's tooltip, and the card's name for a screen reader (after the price) | {verdict} in {tank} (e.g. "High risk in Betta Home") |
| A shared shop, Market (every tab, at the top), for a member who can't spend the whole pool (C-5) | You can spend {amount} of the pool’s {pool}. (e.g. "You can spend $0 of the pool’s $5,240.") |
| The same line's link, and on an offer's buy bar when the pool has the price but the member may not spend it: opens the Shop money sheet (its existing words) | Ask for money |
| A shared shop, an offer's buy bar, for that member: what they can spend, in place of "{money} left after" / "You need {amount} more" | {amount} left to spend after · You can spend {amount} |
| Market › Supplies › Equipment (B-234 e): chips over the list when the tank's list has more than one kind (Build › Equipment's existing chip words) | Everything · Filters · Heaters · Chillers · Fans · Lights · Air stones · Powerheads · Wavemakers · Skimmers · Top-off · CO₂ · Feeders · Dosers · UV · Refugiums · Lids · Water changers |
| The listing wizard opened from an animal's card (B-234 k): the price step now shows "Which animal?"'s existing warning when the animal is your starter (unchanged words) | Your starter is selected / {name} was your very first companion. You can still sell them — just making sure. |

## Changed lines

| Where it shows | Old | New |
|---|---|---|
| A shared shop on a phone, the pill's first line (O3, the owner's "'Shared' and the count") | Shared ▾ | Shared · {n here} (e.g. "Shared · 2"), without the ▾: with both, the pill pushed the speed buttons into the money at 360 px. The pill still opens the dropdown. With ten or more here the line is half a point smaller. |
| A shared shop, the Market's subtitle (a computer; a phone hides it), for a member who can't spend the whole pool | {money} available · … | {money} in the pool · … |
| "What next?" (O1): eggs or young being eaten and hungry fry now show in the first group, above bids, shows and rare offers (the line's words are unchanged: "Look after the young", the clutch card's own warning) | — | — |

Unchanged: unclaimed rewards were already one line with their count ("Claim {n} rewards" / "{n} quests are complete.");
they stay in their group.
