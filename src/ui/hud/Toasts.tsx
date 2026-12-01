/**
 * Toasts: `ui.toasts` (UI feedback) + new `state.log` events flagged `toast: true` (sim events).
 *
 * Quiet by design — the aquarium is the hero:
 *  - They live in the free column at the top-left, under the tank switcher (beside the tank card when it is open),
 *    so they never cover a right-hand panel and barely touch the tank.
 *  - At most 3 on screen (2 on phones; 1 over an open phone sheet: upright at the foot of its list, sideways in the
 *    sheet's header). The rest wait in a priority queue (danger → warning → celebrations → market/visitors →
 *    routine), and stale routine news is dropped (it is always in the event log); what a phone sheet holds back
 *    never goes stale while it waits (chunk 23, B-21).
 *  - The lasting prompts (another tab played further, a new version is ready) head the column, above the toasts.
 *  - Bursts merge: several achievements / unlocks / bids / visitor tips inside a few seconds become one
 *    "3 new achievements" toast that opens the event log.
 *  - Routine feedback is short-lived; tutorial "step done" lines are folded into the guide card while it is visible.
 * OWNER: lane "ui-shell".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { X } from 'lucide-react';
import type { GameEvent, GameState } from '@/types';
import { useGame } from '@/state/game';
import { useUI, type Toast } from '@/state/ui';
import { useSettings } from '@/state/settings';
import { sfx } from '@/audio/sfx';
import { EventIcon, type AnyKind } from './eventIcons';
import { focusTank } from './alertsCommon'; // chunk 23 (fit): the bell's drawer is its own chunk
import { useShell } from '../common/shellStore';
import { MOBILE_QUERY, SHORT_LANDSCAPE_QUERY, safe, useMedia } from '../common/safe';
import { tutorialChain } from '@/data/quests';
import { BOTTOM_SHEET_QUERY } from '../common/Sheet';
import { useDockedCard } from './cardDock';
import { SHOW_RESULT_TEXT, UNLOCK_KEY_BY_LABEL, eventLink, unlockWhere, unlockLink, type EventLink } from './eventLinks'; // lane:notify
import { convertTempText } from '../common/format';
import { heldBack, isExpired, isStale, maxToasts, pickShown, prio, ttlOf, PREEMPT_AFTER_MS, URGENT_PRIO } from './toastQueue';
import { UpdatePrompt, useNewBuildAvailable } from './UpdatePrompt';
import { StaleTabBanner, useStaleBanner } from '@/game/StaleTabBanner';
import { useShared } from '../shared/store'; // chunk 13
import { guardLeave } from '../panels/common/leaveGuard'; // audit B6 review
import { othersEvent } from '../shared/activity';
import { openSharedMoney, useInSharedShop } from '../shared/SharedMenu'; // chunk 22 (G-8)
import { SHARED_WORDS } from '../shared/words'; // chunk 22 (G-8)

interface Entry {
  key: string;
  kind: AnyKind;
  /** Merge bucket (achievement, unlock, bid, visitor…) or null. */
  group: string | null;
  texts: string[];
  tankId?: string;
  creatureId?: string;
  /** audit B4 — a log event's listing or offer: a bid, a sale or a rare find opens it (eventLinks). */
  listingId?: string;
  offerId?: string;
  uiIds: number[];
  /** lane:ui-shell (B-151) — a UI toast's explicit label and detail (they win over parsing its text). */
  parts?: { label?: string; detail?: string };
  /** chunk 19 (ADR-0055 decision 1) — a UI toast's visible button ("See them"): goes to `tankId` / `creatureId`. */
  actionLabel?: string;
  /** performance.now() when the entry was created (merge window + staleness). */
  born: number;
  /** Bumped when a merge restarts the timer. */
  rev: number;
}

const MERGE_WINDOW = 6000;

/** lane:qa-final — brood-loss warnings (adults eating a clutch, a brood lost in the display). */
const BROOD_WARNING = /\bare eating .+’s (eggs|larvae|fry|wrigglers|wriggling fry)\b|\bis eating (her|his|their) own\b|’s brood didn’t make it\b/;

function groupOf(kind: AnyKind, text: string, busy = false): string | null {
  // lane:qa-final — a big venue's pairs spawn around the clock (a staffed big_facility: ~25 breeding toasts and ~15
  // brood warnings per game day, one every few real seconds). With 4+ tanks a burst merges into one "N breeding
  // updates" / "N brood warnings" toast that opens the log; a first home tank still gets each moment on its own.
  if (busy && kind === 'breeding') return 'breeding';
  if (busy && kind === 'warning' && BROOD_WARNING.test(text)) return 'brood';
  if (kind === 'celebrate' && text.startsWith('Achievement:')) return 'achievement';
  if (kind === 'unlock') return 'unlock';
  if (kind === 'market' && / offered /.test(text)) return 'bid';
  if (kind === 'market' && text.startsWith('New arrivals')) return 'arrivals';
  if (kind === 'visitor') return 'visitor';
  if (kind === 'tip') return 'tip';
  return null;
}

interface View {
  label?: string;
  title: string;
  detail?: string;
  /** Merged entries open the event log. */
  opensLog?: boolean;
  /** lane:w2-ui — where this news lives: clicking the toast opens that panel. */
  link?: ToastLink;
  /** lane:qa-final — headline feature unlocks (see HEADLINE_UNLOCKS) lead a merged unlock toast. */
  headline?: number;
  /** chunk 22 (G-8) — a shared shop's spending refusal: its button opens the Shop money sheet to ask for more. */
  askMoney?: boolean;
}

/**
 * chunk 22 (ADR-0058, G-8) — SHARED_WORDS.overspend, the refusal a member who asks first gets ("That costs $8, and you
 * can spend $0. Ask for more in Money."): it said where to ask with nothing to tap.
 */
export const OVERSPEND_TEXT = /^That costs \S+, and you can spend \S+\. Ask for more in Money\.$/;

// ───────────── lane:w2-ui: unlocks say where the new thing lives ─────────────
// "Unlocked: Shows & championships" alone never told a new player where Shows are. Feature unlocks now carry a short
// "where" line and open the right panel on click; show results open Shows › Results (the text says the cards are there).
// lane:notify — the link table lives in ./eventLinks, shared with the alerts drawer and the Log panel.

type ToastLink = Pick<EventLink, 'panel' | 'target' | 'where'>;

/**
 * lane:qa-final — whole new features, in order of importance. Finishing the guide unlocks Shows together with party
 * mode and nursery tanks; merged as "Party / music mode, Nursery & breeding tanks and 1 more" the Shows unlock was
 * invisible. A merged burst now names the headline feature first and opens its panel.
 */
const HEADLINE_UNLOCKS = ['shows', 'staff', 'visitors', 'brackish', 'market_listings', 'tank_auctions'];

/** `ids`: the event's listing or offer (audit B4: a bid opens its listing, a rare find its offer). */
function parse(text: string, ids: { listingId?: string; offerId?: string } = {}): View {
  let m = /^Achievement:\s*(.+?)\s+—\s+(.+)$/.exec(text);
  if (m) return { label: 'Achievement', title: m[1], detail: m[2] };
  m = /^Unlocked:\s*(.+)$/.exec(text);
  if (m) {
    // lane:w2-ui — say where it lives, and open it on click
    const key = UNLOCK_KEY_BY_LABEL[m[1]];
    const link = key ? unlockLink(key) : null;
    const headline = key ? HEADLINE_UNLOCKS.indexOf(key) : -1;
    return { label: 'Unlocked', title: m[1], detail: link?.where ?? (key ? unlockWhere(key) : undefined), link: link ?? undefined, ...(headline >= 0 ? { headline } : {}) };
  }
  // lane:w2-ui — show results: "The judge’s cards are in Shows." → open Shows › Results (lane:notify: and entries the
  // club sent home — "… The club refunded the fee." — which the Results tab lists too)
  if (SHOW_RESULT_TEXT.test(text)) return { title: text, link: { panel: 'shows', target: 'tab:results', where: '' } };
  if (OVERSPEND_TEXT.test(text)) return { title: text, askMoney: true }; // chunk 22 (G-8)
  // audit B4: the shop's news opens the shop (or the offer itself), as its bell and Log lines do
  const link = eventLink({ kind: 'info', text, ...ids }) ?? undefined;
  m = /^New arrivals at the shop:\s*(.+?)\.?$/.exec(text);
  if (m) return { label: 'New at the shop', title: m[1], link };
  m = /^Market special:\s*(.+)$/.exec(text);
  if (m) return { label: 'Market special', title: m[1], link };
  // lane:notify — anything else with a home (finished research → Research; audit B4: a bid or a sale → its listing)
  return link ? { title: text, link } : { title: text };
}

/** What a toast says and where it goes (exported for tests). */
export function viewOf(e: Pick<Entry, 'texts' | 'group' | 'parts' | 'listingId' | 'offerId'>): View {
  const n = e.texts.length;
  if (n <= 1 && e.parts) return { label: e.parts.label, title: e.texts[0] ?? '', detail: e.parts.detail };
  if (n <= 1) return parse(e.texts[0] ?? '', { listingId: e.listingId, offerId: e.offerId });
  const views = e.texts.map((t) => parse(t));
  const list = (xs: string[]) => (xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, 2).join(', ')} and ${xs.length - 2} more`);
  switch (e.group) {
    case 'achievement':
      return { label: `${n} new achievements`, title: list(views.map((v) => v.title)), opensLog: true };
    case 'unlock': {
      // lane:w2-ui — unlocks that arrive together and live in one panel (Brackish fish + mangrove decor → Build)
      // still take you there; a mixed burst opens the event log
      const links = views.map((v) => v.link).filter((l): l is ToastLink => !!l);
      const one = links.length === views.length && links.every((l) => l.panel === links[0].panel) ? links[0] : null;
      // lane:qa-final — headline features first (stable sort); a mixed burst with one opens that feature's panel.
      const rank = (v: View) => v.headline ?? HEADLINE_UNLOCKS.length;
      const ordered = [...views].sort((a, b) => rank(a) - rank(b));
      const lead = one ?? (ordered[0].headline !== undefined ? ordered[0].link ?? null : null);
      return { label: `${n} new unlocks`, title: list(ordered.map((v) => v.title)), ...(lead ? { link: lead, detail: lead.where } : { opensLog: true }) };
    }
    case 'bid':
      return { label: 'Market', title: `${n} new bids on your listings`, detail: views[n - 1].title, opensLog: true };
    case 'visitor':
      return { label: 'Visitors', title: `${n} visitor updates`, detail: views[n - 1].title, opensLog: true };
    case 'breeding': // lane:qa-final
      return { label: 'Breeding', title: `${n} breeding updates`, detail: views[n - 1].title, opensLog: true };
    case 'brood': // lane:qa-final
      return { label: 'Broods', title: `${n} brood warnings`, detail: views[n - 1].title, opensLog: true };
    case 'arrivals':
      return { label: 'New at the shop', title: views.map((v) => v.title).join(', '), opensLog: true };
    default:
      return { ...views[n - 1], opensLog: true };
  }
}

/**
 * New log events flagged `toast` (skips the backlog of a loaded save). When another aquarium takes over (a new game, a
 * loaded slot, back to the title) `reset` drops the previous one's toasts: "Welcome home, Betta Barn!" used to greet
 * the axolotl game started right after it.
 */
function useLogToasts(push: (e: GameEvent) => void, reset: () => void) {
  const seen = useRef<{ saveId: string; ids: Set<string> } | null>(null);
  useEffect(() => {
    const check = (game: ReturnType<typeof useGame.getState>['game']) => {
      if (!game || game.isShowcase) return;
      const cur = seen.current;
      if (!cur || cur.saveId !== game.saveId) {
        // New or loaded save: only toast brand-new games' opening events.
        const fresh = Date.now() - game.createdRealMs < 20000;
        const ids = new Set<string>();
        for (const e of game.log) {
          if (fresh && e.toast) push(e);
          ids.add(e.id);
        }
        seen.current = { saveId: game.saveId, ids };
        return;
      }
      for (let i = Math.max(0, game.log.length - 30); i < game.log.length; i++) {
        const e = game.log[i];
        if (cur.ids.has(e.id)) continue;
        cur.ids.add(e.id);
        // lane:qa-play — the offline summary always comes with the "While you were away" card (loadAndResume); loading
        // a slot of the running game used to toast the same line on top of it
        if (e.kind === 'info' && e.text.startsWith('While you were away')) continue;
        // chunk 13 (SHARED-SHOPS.md §8): another member's action pops up only when it's a big one (src/ui/shared/activity.ts)
        if (othersEvent(e, useShared.getState().you?.id)) continue;
        if (e.toast) push(e);
      }
      if (cur.ids.size > 600) cur.ids = new Set(game.log.map((e) => e.id));
    };
    check(useGame.getState().game);
    return useGame.subscribe((s, p) => {
      if (s.game === p.game) return;
      if (seen.current && s.game?.saveId !== p.game?.saveId && s.game?.saveId !== seen.current.saveId) reset();
      check(s.game);
    });
  }, [push, reset]);
}

/** A tutorial "step done" line while the guide card is on screen (the card shows it instead). */
function isGuideDoneLine(text: string): boolean {
  const g = useGame.getState().game;
  const t = g?.progress?.tutorial;
  // (when the guide has just finished, its finale card says it instead of a toast)
  if (!useSettings.getState().showTutorialHints || !g || g.isShowcase || !t || t.skipped) return false;
  return safe(
    'guideDoneLine',
    () => {
      const starter = Object.values(g.creatures).find((c) => c.isStarter);
      const name = starter?.name ?? '';
      return tutorialChain(t.starterId || g.starterId).some((s) => {
        if (!s.done) return false;
        const prefix = s.done.replace(/\{name\}/g, name).split('{species}')[0];
        return prefix.length > 0 && text.startsWith(prefix);
      });
    },
    false,
  );
}

/**
 * Phones: a full-height bottom sheet owns its top (header, tabs, filters — P4-06) and its foot (buy bar, panel
 * switcher — X-1), so the stack sits at the bottom of the sheet's scrolling body, over content the player can scroll
 * away from under it. Returns that band's distance from the bottom of the viewport, or null (normal placement).
 * A phone held sideways has room for nothing else: there every bottom sheet counts, whatever its height (R07-04), and
 * its scrolling body is only ~155 px tall, so the one toast it allows sits in the sheet's header row instead, just
 * left of its close button (the free space between the title and the X): `{ top, right }`.
 */
type SheetBand = { bottom: number } | { top: number; right: number };

/** A compact one-line toast's height on phones (hud.css), to centre it on the header's close button. */
const COMPACT_TOAST_H = 42;

function useSheetBand(active: boolean, landscape: boolean): SheetBand | null {
  const [band, setBand] = useState<SheetBand | null>(null);
  useEffect(() => {
    if (!active) {
      setBand(null);
      return;
    }
    const same = (a: SheetBand | null, b: SheetBand | null) => JSON.stringify(a) === JSON.stringify(b);
    const measure = () => {
      if (landscape) {
        const close = document.querySelector<HTMLElement>('.pn-sheet--bottom [data-testid="panel-close"], .ag-sheet--bottom .ag-sheet__close');
        const sheet = close?.closest<HTMLElement>('.pn-sheet, .ag-sheet');
        const c = close?.getBoundingClientRect();
        let next: SheetBand | null = null;
        if (sheet && c && c.width > 0) {
          // where the button comes to rest: the sheet may still be sliding up (its transform is not part of its place)
          let slide = 0;
          try {
            slide = new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42;
          } catch {
            /* 'none' or an older engine */
          }
          next = { top: Math.max(4, Math.round(c.top - slide + (c.height - COMPACT_TOAST_H) / 2)), right: Math.round(window.innerWidth - c.left + 8) };
        }
        setBand((b) => (same(b, next) ? b : next));
        return;
      }
      // lane:ui-shell (chunk 1, B-116) — every 0.5 phone sheet is full height (panels, Settings, the tank card), not only
      // an expanded one, and the tab bar floats over its foot: the band's floor is the highest of the body's bottom, the
      // tab bar's top and a pinned bar's top
      const body = document.querySelector<HTMLElement>(
        '.pn-sheet--mobile .pn-body, .ag-settings.ag-sheet--bottom .ag-sheet__body, .ag-tcard.ag-sheet--bottom .ag-sheet__body, .pn-sheet--bottom.is-max .pn-body, .ag-sheet--bottom.is-expanded .ag-sheet__body',
      );
      const r = body?.getBoundingClientRect();
      let floor = r && r.height > 0 ? r.bottom : null;
      if (body && floor != null) {
        const bar = document.querySelector<HTMLElement>('.ag-tabbar')?.getBoundingClientRect();
        if (bar && bar.height > 0) floor = Math.min(floor, bar.top);
        // bars pinned to the bottom of the scrolling body (the offer's buy bar, a wizard's nav) count as its foot
        for (const pinned of body.querySelectorAll<HTMLElement>('.pn-buybar, .pn-wizard__nav')) {
          const b = pinned.getBoundingClientRect();
          if (b.height > 0 && b.top < floor && b.bottom > r!.top + r!.height / 2) floor = b.top;
        }
      }
      const next = floor != null ? { bottom: Math.max(0, Math.round(window.innerHeight - floor)) } : null;
      setBand((b) => (same(b, next) ? b : next));
    };
    measure();
    // the sheet springs open, swaps its footer (offer detail ↔ list) and follows the keyboard: re-measure while toasts are up
    const id = window.setInterval(measure, 300);
    return () => window.clearInterval(id);
  }, [active, landscape]);
  return active ? band : null;
}

/** Dismiss the ui.toast() toasts behind these entries (never from inside a state updater: see entriesRef). */
function dismissUi(list: readonly Entry[]): void {
  for (const e of list) for (const id of e.uiIds) useUI.getState().dismissToast(id);
}

export function Toasts() {
  const screen = useUI((s) => s.screen);
  // Cinematic modes stay clean: only urgent news breaks through.
  const quiet = useUI((s) => s.hudHidden || s.photoMode);
  // The event log drawer lists everything: opening it clears the toasts (they would only repeat it).
  const drawer = useShell((s) => s.popover === 'alerts');
  const docked = useDockedCard();
  const leftSheet = docked === 'tank' && screen === 'game';
  const bottomSheets = useMedia(BOTTOM_SHEET_QUERY);
  const phone = useMedia(MOBILE_QUERY);
  const landscape = useMedia(SHORT_LANDSCAPE_QUERY);
  // a phone held sideways with a sheet open (it covers everything but the top bar): one toast, in the sheet's header
  const sheetUp = useUI((s) => !!s.panel) || !!docked;
  const headerOnly = landscape && screen === 'game' && sheetUp;
  // chunk 23 (B-21): upright too, two toasts covered the last 110 px of the sheet's list: one at a time over a sheet
  const oneAtATime = headerOnly || (phone && screen === 'game' && sheetUp);
  const stale = useStaleBanner();

  const [entries, setEntries] = useState<Entry[]>([]);
  // chunk 15 — what's queued now, so the UI toasts are dismissed outside the state updaters: an updater runs while Toasts
  // renders, and a store write there updated the top bar mid-render (React's "Cannot update a component while
  // rendering a different component"; the scenario lab's world switches brought it out)
  const entriesRef = useRef<Entry[]>(entries);
  entriesRef.current = entries;
  const seq = useRef(0);
  /** When each key first went on screen (never dropped as stale; expires after its lifetime once off screen). */
  const shownAt = useRef(new Map<string, number>());
  /** Keys on screen after the last commit: they stay up until dismissed, whatever arrives behind them. */
  const onScreen = useRef(new Set<string>());
  const [, setRecheck] = useState(0);
  /**
   * chunk 23 (B-21) — entries a phone sheet held back at the last commit (`now`) and when each was last held (`at`):
   * their wait for a slot counts from then, so none goes stale only because the sheet shows one toast at a time.
   */
  const held = useRef({ now: new Set<string>(), at: new Map<string, number>() });
  const heldAt = (key: string, now: number) => (held.current.now.has(key) ? now : held.current.at.get(key));

  const add = useCallback((kind: AnyKind, text: string, extra: { tankId?: string; creatureId?: string; listingId?: string; offerId?: string; uiId?: number; source: 'ui' | 'log'; parts?: Entry['parts']; actionLabel?: string }) => {
    const group = groupOf(kind, text, (useGame.getState().game?.tankOrder.length ?? 0) >= 4 /* lane:qa-final */);
    // The guide card shows its own "done" line; only toast tutorial tips when the guide is hidden.
    if (group === 'tip' && extra.source === 'log' && isGuideDoneLine(text)) return;
    const now = performance.now();
    setEntries((list) => {
      const live = list.filter((e) => !isStale(e, now, shownAt.current, heldAt(e.key, now)) && !(isExpired(e, shownAt.current.get(e.key), now) && !onScreen.current.has(e.key)));
      if (group && group !== 'tip') {
        const i = live.findIndex((e) => e.group === group && now - e.born < MERGE_WINDOW);
        if (i >= 0) {
          const m = live[i];
          if (m.texts.includes(text)) return live;
          const merged: Entry = { ...m, texts: [...m.texts, text], rev: m.rev + 1, tankId: m.tankId === extra.tankId ? m.tankId : undefined, creatureId: undefined, listingId: undefined, offerId: undefined, uiIds: extra.uiId != null ? [...m.uiIds, extra.uiId] : m.uiIds };
          return [...live.slice(0, i), merged, ...live.slice(i + 1)];
        }
      }
      // identical text already up: just restart it
      const dup = live.findIndex((e) => e.texts.length === 1 && e.texts[0] === text);
      if (dup >= 0) {
        const d = live[dup];
        return [...live.slice(0, dup), { ...d, rev: d.rev + 1, uiIds: extra.uiId != null ? [...d.uiIds, extra.uiId] : d.uiIds }, ...live.slice(dup + 1)];
      }
      const e: Entry = { key: `t${++seq.current}`, kind, group, texts: [text], tankId: extra.tankId, creatureId: extra.creatureId, ...(extra.listingId ? { listingId: extra.listingId } : {}), ...(extra.offerId ? { offerId: extra.offerId } : {}), uiIds: extra.uiId != null ? [extra.uiId] : [], ...(extra.parts ? { parts: extra.parts } : {}), ...(extra.actionLabel && extra.tankId ? { actionLabel: extra.actionLabel } : {}), born: now, rev: 0 };
      return [...live, e].slice(-14);
    });
  }, []);

  const pushLog = useCallback(
    (e: GameEvent) => {
      // no sound here: the audio director voices log events (src/audio/cues.ts), one cue per burst
      add(e.kind, e.text, { tankId: e.tankId, creatureId: e.creatureId, listingId: e.listingId, offerId: e.offerId, source: 'log' });
    },
    [add],
  );
  const resetForGame = useCallback(() => {
    dismissUi(entriesRef.current);
    setEntries((list) => (list.length ? [] : list));
  }, []);
  useLogToasts(pushLog, resetForGame);

  // UI feedback toasts (ui.toast()).
  useEffect(() => {
    const seen = new Set<number>(useUI.getState().toasts.map((t) => t.id));
    const partsOf = (t: { label?: string; detail?: string }) => (t.label || t.detail ? { label: t.label, detail: t.detail } : undefined); // lane:ui-shell (B-151)
    // chunk 19 (ADR-0055 decision 1) — a UI toast may say where it is about (the bought animal) and offer a button there
    const whereOf = (t: Toast) => ({ ...(t.tankId ? { tankId: t.tankId } : {}), ...(t.creatureId ? { creatureId: t.creatureId } : {}), ...(t.actionLabel ? { actionLabel: t.actionLabel } : {}) });
    for (const t of useUI.getState().toasts) add(t.kind, t.text, { uiId: t.id, source: 'ui', parts: partsOf(t), ...whereOf(t) });
    return useUI.subscribe((s, p) => {
      if (s.toasts === p.toasts) return;
      for (const t of s.toasts) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        add(t.kind, t.text, { uiId: t.id, source: 'ui', parts: partsOf(t), ...whereOf(t) });
      }
    });
  }, [add]);

  useEffect(() => {
    if (!drawer) return;
    dismissUi(entriesRef.current);
    setEntries([]);
  }, [drawer]);

  const dismiss = useCallback((key: string) => {
    dismissUi(entriesRef.current.filter((x) => x.key === key));
    setEntries((list) => list.filter((x) => x.key !== key));
  }, []);

  // Choose what is on screen: what is already up stays up, free slots go by priority (see toastQueue.ts).
  // (the stale-tab banner heads the column and takes one toast's place)
  const max = maxToasts({ phone, oneAtATime, staleBanner: stale });
  const now = performance.now();
  const eligible = drawer
    ? []
    : entries.filter((e) => (!quiet || e.kind === 'danger' || e.kind === 'death') && !isStale(e, now, shownAt.current, heldAt(e.key, now)) && !(isExpired(e, shownAt.current.get(e.key), now) && !onScreen.current.has(e.key)));
  // danger / death news takes the place of routine news that has been up a moment (that toast is then finished)
  const preempt = { bumped: [] as string[] };
  const shown = pickShown(eligible, onScreen.current, max, shownAt.current, now, preempt);
  const holding = oneAtATime ? heldBack(eligible, shown, { phone, staleBanner: stale }) : [];
  useEffect(() => {
    onScreen.current = new Set(shown.map((e) => e.key));
    held.current.now = new Set(holding);
    for (const key of holding) held.current.at.set(key, performance.now());
    for (const key of held.current.at.keys()) if (!entries.some((e) => e.key === key)) held.current.at.delete(key);
    for (const key of preempt.bumped) dismiss(key);
    for (const e of shown) if (!shownAt.current.has(e.key)) shownAt.current.set(e.key, performance.now());
    if (shownAt.current.size > 400) for (const k of shownAt.current.keys()) if (!onScreen.current.has(k) && !entries.some((e) => e.key === k)) shownAt.current.delete(k);
    // urgent news still waiting for a routine toast to have been readable for a moment: look again once it has
    if (!eligible.some((e) => prio(e.kind) >= URGENT_PRIO && !shown.includes(e))) return;
    const at = shown.filter((e) => prio(e.kind) <= 3).map((e) => shownAt.current.get(e.key) ?? performance.now());
    if (!at.length) return;
    const t = window.setTimeout(() => setRecheck((n) => n + 1), Math.max(50, Math.min(...at) + PREEMPT_AFTER_MS - performance.now() + 30));
    return () => window.clearTimeout(t);
  });

  const update = useNewBuildAvailable();
  // the lasting prompts wait for that sheet to close: in its header they would hang over its tabs and list
  const prompts = !headerOnly && (!!update || stale);
  const band = useSheetBand(phone && screen === 'game' && (shown.length > 0 || prompts), landscape);
  return (
    <div
      className={clsx('ag-toasts', screen !== 'game' && 'is-onboarding', leftSheet && !bottomSheets && 'has-left-sheet')}
      style={band == null ? undefined : 'bottom' in band ? { top: 'auto', bottom: band.bottom + 8, flexDirection: 'column-reverse' } : { top: band.top, bottom: 'auto', right: band.right, flexDirection: 'column' }}
      aria-live="polite"
      aria-relevant="additions"
    >
      {stale && !headerOnly && <StaleTabBanner />}
      {update && !headerOnly && <UpdatePrompt version={update.version} />}
      <AnimatePresence initial={false}>
        {shown.map((e) => (
          <ToastItem key={e.key} e={e} onDone={() => dismiss(e.key)} sheet={phone && screen === 'game' && sheetUp} />
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Where tapping a toast goes: the event log, a panel, or a tank (with its card, on a tab) and an animal's card. */
export type ToastGo =
  | { to: 'log' }
  | { to: 'panel'; panel: EventLink['panel']; target: string | null }
  | { to: 'tank'; tankId: string; card: boolean; gear: boolean; creatureId: string | null };

/** (pure; exported for tests) `g`: the game, to leave out an animal that has died or been sold (audit B8). */
export function toastGo(e: Pick<Entry, 'kind' | 'texts' | 'tankId' | 'creatureId'>, v: View, g?: GameState | null): ToastGo | null {
  if (v.opensLog) return { to: 'log' };
  if (v.link) return { to: 'panel', panel: v.link.panel, target: v.link.target };
  if (!e.tankId) return null;
  // audit B8: only an animal still here gets its card ("… has passed away" opens the tank, not a card that flashes shut)
  const c = e.creatureId ? g?.creatures[e.creatureId] : undefined;
  const creatureId = c && (c.status === 'alive' || c.status === 'listed') ? c.id : null;
  // audit B4: a warning or danger about a tank opens its card, whose header names the problem and its fix (a line
  // pointing at "tank card › Equipment" opens that tab); one about an animal opens the animal's card
  const card = (e.kind === 'warning' || e.kind === 'danger') && !creatureId;
  return { to: 'tank', tankId: e.tankId, card, gear: card && /tank card › Equipment/.test(e.texts[0] ?? ''), creatureId };
}

/**
 * Audit B19 — how a toast takes a tap. Normally its text goes where it is about (a plain toast's pins it open); on a
 * phone with a sheet open the toast lies over the sheet's list, so a tap there was meant for the list: it gets out of
 * the way (review: pinning it grew it over the list for 6 s more), and only its own button ("See them") goes.
 * `title` names where the text goes (its tooltip). (pure; exported for tests)
 */
export function toastTap(e: Pick<Entry, 'tankId' | 'creatureId' | 'actionLabel'>, v: Pick<View, 'opensLog' | 'link' | 'askMoney'>, sheet: boolean, animalHere: boolean = !!e.creatureId): { textGoes: boolean; dismiss: boolean; button: string | null; title: string } {
  const actionable = !!e.tankId || !!v.opensLog || !!v.link;
  // (review: the merged ones open the bell's drawer, and a toast about an animal opens its card)
  const title = v.opensLog ? 'Open Alerts' : v.link ? 'Take me there' : e.creatureId && animalHere ? 'Go to this animal' : 'Go to this tank'; // (an animal that has died or been sold: toastGo opens its tank)
  // chunk 22 (G-8): the spending refusal's button opens the Shop money sheet
  const button = e.actionLabel && e.tankId ? e.actionLabel : v.askMoney ? SHARED_WORDS.askForMoney : null;
  return { textGoes: actionable && !sheet, dismiss: sheet, button, title };
}

function ToastItem({ e, onDone, sheet = false }: { e: Entry; onDone: () => void; /** a phone sheet is open under the toasts (audit B19) */ sheet?: boolean }) {
  const [hover, setHover] = useState(false);
  // a tap on the text (phones have no hover) opens the whole message and gives it extra time
  const [pinned, setPinned] = useState(false);
  // a toast on its way out (fading) is no longer "on screen": no test id, no pointer events
  const present = useIsPresent();
  const done = useRef(onDone);
  done.current = onDone;
  // sim lines quote water temperatures in °C: °F players read their own unit (as on the cards and the guide)
  const unit = useSettings((s) => s.tempUnit);
  const raw = viewOf(e);
  const v = { ...raw, title: convertTempText(raw.title, unit) ?? raw.title, detail: convertTempText(raw.detail, unit) };
  // chunk 22 (G-8): "Ask for money" only while the shop it is about is on screen
  const inShop = useInSharedShop();
  if (v.askMoney && !inShop) v.askMoney = false;
  const ttl = ttlOf(e.kind, e.texts) + (pinned ? 6000 : 0);
  useEffect(() => {
    if (hover) return;
    const t = window.setTimeout(() => done.current(), ttl);
    return () => window.clearTimeout(t);
  }, [hover, ttl, e.rev]);
  const expanded = (hover || pinned) && present;
  const celebrate = e.kind === 'celebrate' || e.kind === 'unlock';
  // (the tooltip names where the tap goes: an animal that has died or been sold leads to its tank)
  const animalHere = useGame((s) => { const c = e.creatureId ? s.game?.creatures[e.creatureId] : undefined; return !!c && (c.status === 'alive' || c.status === 'listed'); });
  const tap = toastTap(e, v, sheet, animalHere);
  const onAct = () => {
    if (v.askMoney) {
      // chunk 22 (G-8): the Shop money sheet, where "Ask for money" is
      sfx('open');
      openSharedMoney();
      onDone();
      return;
    }
    const to = toastGo(e, v, useGame.getState().game);
    // audit B6 review: a listing with typed prices asks before the whole move (Leave completes it, Keep changes nothing)
    if (to?.to === 'panel' || to?.to === 'tank')
      guardLeave(() => {
        if (to.to === 'panel') {
          // lane:w2-ui — unlocks / show results open where they live
          sfx('open');
          useUI.getState().set({ panel: to.panel, panelTarget: to.target });
        } else {
          focusTank(to.tankId, to.card, to.gear ? 'gear' : undefined);
          if (to.creatureId) useUI.getState().set({ selectedCreatureId: to.creatureId });
        }
      });
    else if (to?.to === 'log') {
      sfx('open');
      useShell.getState().set({ popover: 'alerts' });
    }
    onDone();
  };
  const body = (
    <>
      {v.label && <span className="ag-toast__label">{v.label}</span>}
      <span className="ag-toast__title">{v.title}</span>
      {v.detail && <span className="ag-toast__detail">{v.detail}</span>}
    </>
  );
  return (
    <motion.div
      layout="position"
      className={clsx('ag-toast', `ag-toast--${e.kind}`, celebrate && 'is-celebrate', expanded && 'is-expanded', !present && 'is-leaving')}
      data-testid={present ? 'toast' : undefined}
      data-kind={e.kind}
      role={e.kind === 'danger' || e.kind === 'death' ? 'alert' : 'status'}
      initial={{ opacity: 0, x: -14, scale: 0.98 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -10, scale: 0.98, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      onClick={(ev) => {
        if ((ev.target as HTMLElement).closest('button')) return;
        if (tap.dismiss) onDone(); // audit B19: over a phone sheet, out of the list's way
        else setPinned((p) => !p);
      }}
    >
      <span className="ag-toast__icon">
        <EventIcon kind={e.kind} size={14} />
      </span>
      {tap.textGoes ? (
        <button type="button" className="ag-toast__text ag-toast__text--btn" onClick={onAct} title={tap.title}>
          {body}
        </button>
      ) : (
        <span className="ag-toast__text">{body}</span>
      )}
      {tap.button && (
        // chunk 19 (ADR-0055 decision 1) — "See them": the toast's own way there, as a visible button
        <button type="button" className="ag-toast__action" data-testid="toast-action" onClick={onAct}>
          {tap.button}
        </button>
      )}
      <button type="button" className="ag-toast__close" aria-label="Dismiss" onClick={onDone}>
        <X size={13} />
      </button>
      <span className="ag-toast__timer" key={`${e.rev}:${pinned ? 1 : 0}`} style={{ animationDuration: `${ttl}ms`, animationPlayState: hover ? 'paused' : 'running' }} aria-hidden />
    </motion.div>
  );
}
