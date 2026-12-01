/**
 * chunk 23 (IDEAS 6, finding B-6) — the tank picker: every tank in a short list, opened from the tank bar's ⌄ button
 * beside the name (the name itself opens the tank card, chunk 22). One row per tank: its name, status word and size,
 * the one in view marked. Pick a row to go to that tank, as the arrows do (they and [ and ] are unchanged). From eight
 * tanks a search box narrows the list (a name, or "danger").
 *
 * One of the shell's popovers (`popover: 'tanks'`): Escape, a press elsewhere or another popover closes it. It is a
 * dialog: it takes the focus on the tank in view (not the search box, which would raise a phone's keyboard); the arrow
 * keys, Home and End move between rows, typing a letter starts a search, Enter in the search box picks the first match.
 * The tank bar gives the focus back to its button when it closes. Its own chunk (the main chunk has almost no room):
 * TankBar.tsx loads it on the button's hover or focus, on a press, or a few seconds after the HUD is up. OWNER: lane
 * "tank" (chunk 23).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import clsx from 'clsx';
import { Check, CircleCheck, OctagonAlert, Search, TriangleAlert, X } from 'lucide-react';
import { useGame } from '@/state/game';
import { useUI } from '@/state/ui';
import { sfx } from '@/audio/sfx';
import { useShell } from '../common/shellStore';
import { TANK_STATUS_WORD } from '../common/tankStatus';
import { filterRows, pickRows, PICK_SEARCH_FROM, type PickRow } from './tankPickRows';
import { focusTank } from './TankBar';

const ICON = { good: CircleCheck, watch: TriangleAlert, danger: OctagonAlert } as const;

/** The rows, re-read when a tank's name, status or order changes (not on every publish of the game). */
function useRows(): PickRow[] {
  const key = useGame((s) => (s.game ? pickRows(s.game).map((r) => `${r.id}\t${r.name}\t${r.status}\t${r.gallons}`).join('\n') : ''));
  return useMemo(
    () =>
      key
        ? key.split('\n').map((line) => {
            const [id, name, status, gallons] = line.split('\t');
            const st = status as PickRow['status'];
            return { id, name, status: st, word: TANK_STATUS_WORD[st] ?? '', gallons: Number(gallons) || 0 };
          })
        : [],
    [key],
  );
}

export function TankPicker() {
  const rows = useRows();
  const focused = useUI((s) => s.focusedTankId);
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterRows(rows, query), [rows, query]);
  const searchable = rows.length >= PICK_SEARCH_FROM;
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const close = () => useShell.getState().set({ popover: null });
  const pick = (id: string) => {
    sfx('click');
    if (id !== useUI.getState().focusedTankId) focusTank(id);
    close();
  };
  const rowButtons = () => [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[data-pick-row]') ?? [])];

  // the focus starts on the tank in view (its row brought into the list's view)
  useEffect(() => {
    const id = useUI.getState().focusedTankId;
    const btn = rowButtons().find((b) => b.dataset.pickRow === id) ?? rowButtons()[0];
    btn?.focus({ preventScroll: true });
    btn?.scrollIntoView({ block: 'nearest' });
  }, []);

  const onListKey = (e: ReactKeyboardEvent<HTMLUListElement>) => {
    const all = rowButtons();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    let to = -1;
    if (e.key === 'ArrowDown') to = Math.min(all.length - 1, at + 1);
    else if (e.key === 'ArrowUp') {
      if (at <= 0 && searchable) {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      to = Math.max(0, at - 1);
    } else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = all.length - 1;
    else if (searchable && e.key.length === 1 && e.key !== ' ' && e.key !== '[' && e.key !== ']' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // typing a letter on the list starts a search with it ([ and ] aren't letters here: they still step through the
      // tanks, as everywhere in the game; chunk 23 review 1, finding 8)
      e.preventDefault();
      e.stopPropagation();
      setQuery((q) => q + e.key);
      searchRef.current?.focus();
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation(); // ([ and ] and the other game keys stay with the game; these move in the list)
    all[to]?.focus();
  };
  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      sfx('close');
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      rowButtons()[0]?.focus();
    } else if (e.key === 'Enter' && shown.length) {
      e.preventDefault();
      pick(shown[0].id);
    }
  };

  return (
    <div className="ag-popover ag-tankpick" role="dialog" aria-labelledby="ag-tankpick-title" data-testid="tank-picker">
      <div className="ag-tankpick__head">
        <h2 className="ag-tankpick__title" id="ag-tankpick-title">
          Your tanks · {rows.length}
        </h2>
        <button type="button" className="ag-tankpick__close" aria-label="Close the list of tanks" data-testid="tank-picker-close" onClick={() => { sfx('close'); close(); }}>
          <X size={16} aria-hidden />
        </button>
      </div>
      {searchable && (
        <label className="ag-tankpick__search">
          <Search size={14} aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            placeholder="Find a tank"
            aria-label="Find a tank by name"
            data-testid="tank-picker-search"
            enterKeyHint="go"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
          />
        </label>
      )}
      {shown.length === 0 ? (
        <p className="ag-tankpick__none" role="status">
          No tank called “{query.trim()}”.
        </p>
      ) : (
        <ul className="ag-tankpick__list" ref={listRef} onKeyDown={onListKey} aria-label="Tanks">
          {shown.map((r) => {
            const Icon = ICON[r.status];
            const here = r.id === focused;
            return (
              <li key={r.id}>
                <button type="button" className={clsx('ag-tankpick__row', here && 'is-here')} data-pick-row={r.id} data-testid={`tank-pick-${r.id}`} aria-current={here ? 'true' : undefined} onClick={() => pick(r.id)}>
                  <span className="ag-tankpick__name">{r.name}</span>
                  <span className={clsx('ag-tankpick__status', `is-${r.status}`)}>
                    <Icon size={12} aria-hidden /> {r.word}
                  </span>
                  {r.gallons > 0 && <span className="ag-tankpick__gal">{r.gallons} gal</span>}
                  {here ? <Check size={15} className="ag-tankpick__here" aria-hidden /> : <span className="ag-tankpick__here" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
