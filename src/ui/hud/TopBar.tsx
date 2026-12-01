/**
 * Top bar: shop + clock, speed, money (animated delta), reputation, alerts. OWNER: lane "ui-shell".
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'motion/react';
import { Pause, Play, FastForward, ChevronsRight, Star, Bell, Sun, Moon, Settings, Hand, Search } from 'lucide-react';
import { useGame, useGameSelector } from '@/state/game';
import { useSettings } from '@/state/settings';
import type { GameSpeed } from '@/types';
import { incomeCue, sfx } from '@/audio/sfx';
import { formatClock, dayOf, hourOfDay } from '@/sim/time';
import { formatMoney, Segmented } from '../kit';
import { formatRep } from '../common/format';
import { wholeMoney } from '../common/moneyShort'; // audit 2026-11-17 (F11)
import { useShell } from '../common/shellStore';
import { useAlertCount } from './alertsCommon'; // chunk 23 (fit): the drawer itself is its own chunk (below)
import { ErrorBoundary } from '../common/ErrorBoundary';
import { retryingImport } from '../common/lazyRetry';
import { AttnDot } from './AttnDot'; // lane:notify
import { unreadNews } from '../common/notify'; // lane:notify
import { DevToggle } from '../dev/DevToggle'; // lane:perf — keeps DevPanel out of the main chunk
import { useUI } from '@/state/ui'; // lane:automation (chunk 5)
import { manualModeOn } from '@/sim/automation/hold'; // lane:automation (chunk 5)
import { openPanel } from './Dock'; // lane:automation (chunk 5)
import { go } from '../nav/router'; // lane:automation (chunk 5)
import '../styles/operations-hud.css'; // lane:automation (chunk 5)
import { opsDot } from '../common/ops'; // lane:automation (chunk 5)
import { SharedPill, useInSharedShop } from '../shared/SharedMenu'; // chunk 19 (ADR-0055 decision 6, QOL-007)
import { mayPause, useShared } from '../shared/store'; // chunk 22 (G-6)
import { SHARED_WORDS } from '../shared/words'; // chunk 22 (G-6)
import { openFind, useFind } from '../search/FindAnything'; // chunk 19 (QOL-004)

export function setSpeed(s: GameSpeed) {
  const g = useGame.getState().game;
  if (!g) return;
  if (s !== 0) useShell.getState().set({ lastSpeed: s });
  else if (g.clock.speed !== 0) useShell.getState().set({ lastSpeed: g.clock.speed as Exclude<GameSpeed, 0> });
  // chunk 13: in a shared shop the speed may be someone else's to change, and the refusal says whose (§8)
  useGame.getState().dispatch({ k: 'setSpeed', speed: s }, (r) => {
    if (r && !r.ok && r.message) useUI.getState().toast(r.message, 'warning');
  });
}

export function togglePause() {
  const g = useGame.getState().game;
  if (!g) return;
  setSpeed(g.clock.speed === 0 ? useShell.getState().lastSpeed : 0);
}

function AnimatedMoney({ value, short }: { value: number; short?: boolean }) {
  const reduced = useSettings((s) => s.reducedMotion);
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduced || Math.abs(value - from.current) < 0.5) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 650);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, reduced]);
  // audit 2026-11-17 (F11) — rounded down: never more than the player has (a $200 price is affordable at "$200")
  // (a debt is written as the sim writes it, "−$12.40": review note)
  const whole = Math.floor(shown + 1e-6);
  return <>{shown < 0 && shown > -10_000 ? wholeMoney(shown) : short ? formatMoneyShort(whole) : formatMoney(whole)}</>;
}

/** Phones: "$54.4k" so the top bar never overlaps itself (the full amount stays in the label and tooltip). */
function formatMoneyShort(v: number): string {
  const a = Math.abs(v);
  if (a < 10_000) return formatMoney(v);
  const sign = v < 0 ? '−' : '';
  if (a < 1_000_000) return `${sign}$${(a / 1000).toFixed(a < 100_000 ? 1 : 0).replace(/\.0$/, '')}k`;
  return `${sign}$${(a / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
}

function MoneyPill({ compact }: { compact?: boolean }) {
  const money = useGameSelector((g) => g.finance.money, 0);
  const saveId = useGameSelector((g) => g.saveId, '');
  const prev = useRef<{ id: string; v: number } | null>(null);
  const [deltas, setDeltas] = useState<{ id: number; v: number }[]>([]);
  const seq = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const p = prev.current;
    prev.current = { id: saveId, v: money };
    if (!p || p.id !== saveId) return;
    const d = money - p.v;
    if (Math.abs(d) < 0.5) return;
    const id = ++seq.current;
    setDeltas((list) => {
      // merge with a very recent delta of the same sign
      const last = list[list.length - 1];
      if (last && Math.sign(last.v) === Math.sign(d) && id - last.id < 2) return [...list.slice(0, -1), { id, v: last.v + d }];
      return [...list.slice(-2), { id, v: d }];
    });
    if (d > 0) incomeCue(d); // passive income: sparse, quiet (explicit buy/sell cues come from act())
    timers.current.push(window.setTimeout(() => setDeltas((list) => list.filter((x) => x.id !== id)), 2200));
  }, [money, saveId]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const debt = money < 0;
  return (
    // audit 2026-11-17 (F2) — the money pill opens Finances (in the red, it is where the ways to raise cash are)
    <button
      type="button"
      className={clsx('ag-hudpill ag-money-pill', debt && 'is-debt')}
      data-testid="hud-money"
      aria-label={`Money ${wholeMoney(money)}. Open Finances`}
      title={formatMoney(money, { cents: true }) /* F11: the exact balance */}
      data-tutorial-id="hud-money"
      onClick={() => {
        sfx('open');
        useUI.getState().set({ panel: 'finances', panelTarget: null });
      }}
    >
      <span className="ag-money-pill__coin" aria-hidden>$</span>
      <span className="ag-money-pill__val">
        <AnimatedMoney value={money} short={compact} />
      </span>
      <AnimatePresence>
        {deltas.map((d) => (
          <motion.span
            key={d.id}
            className={clsx('ag-money-delta', d.v > 0 ? 'is-pos' : 'is-neg')}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35 }}
          >
            {formatMoney(d.v, { sign: true })}
          </motion.span>
        ))}
      </AnimatePresence>
    </button>
  );
}

/** lane:automation (chunk 5, DESIGN-S3D §5.5) — manual mode is on (from the Operations Desk). */
const useManual = () => useGameSelector((g) => g.progress.unlocked.includes('operations_desk') && manualModeOn(g), false);
const openManual = () => go({ kind: 'panel', panel: 'operations', tab: 'overview', target: 'view:manual' });

function ClockPill({ compact }: { compact?: boolean }) {
  const hour = useGameSelector((g) => g.clock.hour, 0);
  const shop = useGameSelector((g) => g.shopName, '');
  const manual = useManual();
  const h = hourOfDay(hour);
  const night = h < 6.5 || h >= 20;
  const paused = useGameSelector((g) => g.clock.speed === 0, false);
  // audit B9: phones have no room for the shop's name, so the day sits above the time (Operations and notices count in
  // days); B15: while the game is paused that line says so (phones hide the speed's "Paused", and the fish swim on)
  const dayLine = compact ? (
    <span className={clsx('ag-clock-pill__day', paused && 'is-paused')} data-testid="hud-day">
      {paused ? 'Paused' : `Day ${dayOf(hour)}`}
    </span>
  ) : null;
  // lane:automation (chunk 5, AUTO-042) — phones turn the time pill amber with the Hand icon; it opens Manual mode
  if (compact && manual)
    return (
      <button type="button" className="ag-hudpill ag-clock-pill is-manual" data-testid="hud-manual-mode" aria-label="Manual mode is on. Open it" onClick={openManual}>
        {dayLine}
        <div className="ag-clock-pill__time" data-testid="hud-clock">
          <Hand size={13} aria-hidden className="ag-clock-pill__icon" />
          <span className="ag-tabular">{formatClock(hour)}</span>
        </div>
      </button>
    );
  return (
    <div className="ag-hudpill ag-clock-pill">
      {compact ? dayLine : <div className="ag-clock-pill__shop" title={shop}>{shop}</div>}
      <div className="ag-clock-pill__time" data-testid="hud-clock">
        {night ? <Moon size={13} aria-hidden className="ag-clock-pill__icon is-night" /> : <Sun size={13} aria-hidden className="ag-clock-pill__icon" />}
        {!compact && <span>Day {dayOf(hour)}</span>}
        {!compact && <span className="ag-clock-pill__sep" aria-hidden>·</span>}
        <span className="ag-tabular">{formatClock(hour)}</span>
      </div>
    </div>
  );
}

/**
 * chunk 22 (ADR-0058, G-6) — in a shared shop, why this member may not pause or change the speed (the refusal's own
 * rule and words, src/ui/shared/dispatch.ts), or null when they may (and always outside a shared shop).
 */
function useSpeedLock(): string | null {
  const shared = useInSharedShop();
  const may = useShared((s) => mayPause(s));
  const owner = useShared((s) => s.ownerName);
  return shared && !may ? SHARED_WORDS.notAllowed(owner) : null;
}

function SpeedControls() {
  const speed = useGameSelector((g) => g.clock.speed, 1 as GameSpeed);
  const locked = useSpeedLock();
  // (locked, each still takes the press: the refusal's toast says whose the speed is)
  const lock = (title: string) => (locked ? { title: `${title}. ${locked}`, locked: true } : { title });
  return (
    <div className="ag-hudpill ag-speed" data-tutorial-id="speed-controls">
      <Segmented<GameSpeed>
        label="Game speed"
        value={speed}
        testIdPrefix="hud-speed-"
        onChange={(s) => setSpeed(s)}
        items={[
          { id: 0, label: '', ...lock('Pause (Space)'), icon: <Pause size={15} aria-hidden /> },
          { id: 1, label: '', ...lock('Normal speed (1)'), icon: <Play size={15} aria-hidden /> },
          { id: 3, label: '', ...lock('Fast ×3 (2)'), icon: <FastForward size={15} aria-hidden /> },
          { id: 10, label: '', ...lock('Very fast ×10 (3)'), icon: <ChevronsRight size={17} aria-hidden /> },
        ]}
      />
      <span className="ag-speed__label" aria-hidden>
        {speed === 0 ? 'Paused' : `${speed}×`}
      </span>
    </div>
  );
}

function ReputationPill() {
  const rep = useGameSelector((g) => g.progress.reputation, 0);
  // Audit 2026-11-17 (G6): a button to Research, whose standing card says what reputation opens and how it grows
  return (
    <button type="button" className="ag-hudpill ag-rep-pill" data-testid="hud-reputation" title="Reputation: what it opens and how it grows" aria-label={`Reputation ${formatRep(rep)} of 1000. What it opens and how it grows`} onClick={() => openPanel('research', 'tab:research')}>
      <Star size={14} aria-hidden className="ag-rep-pill__icon" />
      <span className="ag-tabular">{formatRep(rep)}</span>
    </button>
  );
}

/**
 * chunk 23 (fit) — the bell's drawer (./AlertsPopover.tsx) is its own chunk: the main chunk was over its 4,000 kB limit
 * (vite.config.ts), and the drawer opens only on a press (the bell, or a toast's "log" link): no address lands on it.
 * It is fetched when the pointer or the focus reaches the bell, when it opens, or a few seconds after the bar is up, as
 * "What next?" is. A load that fails closes the drawer again (the bell as it was, no new words) and the next press
 * fetches the file again (a fresh lazy component: React keeps a failed one's error for good; ../common/lazyRetry.ts).
 */
type AlertsModule = typeof import('./AlertsPopover');
const loadAlerts = retryingImport<AlertsModule>(() => import('./AlertsPopover'), /\/AlertsPopover[^/]*$/);
const lazyAlerts = () => lazy(() => loadAlerts().then((m) => ({ default: m.AlertsPopover })));
let AlertsPopover = lazyAlerts();
const prefetchAlerts = () => void loadAlerts().catch(() => undefined);
/** How long after the bar is up the drawer's chunk is fetched anyway. */
const ALERTS_IDLE_MS = 4000;
/** The drawer's file didn't arrive (or the drawer broke): close it, and let the next press start over. */
function AlertsFailed() {
  useEffect(() => {
    AlertsPopover = lazyAlerts();
    if (useShell.getState().popover === 'alerts') useShell.getState().set({ popover: null });
  }, []);
  return null;
}

function AlertsButton() {
  const tanks = useAlertCount();
  // lane:automation (chunk 5, DESIGN-S3D §5.4) — Problems join the bell: red when anything needs you, amber when worth
  // a look or manual mode is on
  const opsKey = useGameSelector((g) => {
    const d = opsDot(g);
    return d ? `${d.level}|${d.label}` : '';
  }, '');
  const [ops, opsLabel] = opsKey.split('|');
  const count = { ...tanks, danger: tanks.danger + (ops === 'danger' ? 1 : 0), watch: tanks.watch + (ops === 'watch' ? 1 : 0), total: tanks.total + (ops ? 1 : 0) };
  const open = useShell((s) => s.popover === 'alerts');
  useEffect(() => {
    const t = window.setTimeout(prefetchAlerts, ALERTS_IDLE_MS);
    return () => window.clearTimeout(t);
  }, []);
  // lane:notify — the number is unread news (toasted events and every warning since the last read / clear); its colour
  // is the worst of the tanks and that news. Tanks needing a look with nothing unread: a plain amber / red dot. The
  // bell itself stays tinted by the tanks (live — it clears when they are fixed).
  const newsKey = useGameSelector((g) => {
    const n = unreadNews(g);
    return `${n.count}:${n.worst ?? ''}`;
  }, '0:');
  const [nStr, newsWorst] = newsKey.split(':');
  const news = Number(nStr) || 0;
  const tone = count.danger > 0 || newsWorst === 'danger' ? 'danger' : count.watch > 0 || newsWorst === 'watch' ? 'watch' : 'news';
  const tanksText = [tanks.total ? `${tanks.total} tank${tanks.total === 1 ? ' needs' : 's need'} attention` : '', ops ? `Automation: ${opsLabel}` : ''].filter(Boolean).join(' · ');
  const newsText = news ? `${news} unread event${news === 1 ? '' : 's'}` : '';
  const summary = [tanksText, newsText].filter(Boolean).join(' · ');
  return (
    <div className="ag-popanchor">
      <button
        type="button"
        className={clsx('ag-hudpill ag-alerts-btn', count.danger > 0 && 'is-danger', count.danger === 0 && count.watch > 0 && 'is-watch')}
        aria-label={`Alerts and events${summary ? `: ${summary}` : ''}`}
        title={summary || 'Alerts and events'}
        aria-expanded={open}
        data-testid="hud-alerts"
        data-attention={count.danger > 0 ? 'danger' : count.watch > 0 ? 'watch' : 'good'}
        onClick={() => {
          sfx(open ? 'close' : 'open');
          useShell.getState().togglePopover('alerts');
        }}
        onPointerEnter={prefetchAlerts}
        onFocus={prefetchAlerts}
      >
        <Bell size={16} aria-hidden />
        {news > 0 && !open ? (
          <span className={clsx('ag-alerts-btn__count', `is-${tone}`)} data-testid="hud-alerts-count" aria-hidden>
            {news > 9 ? '9+' : news}
          </span>
        ) : count.total > 0 ? (
          <AttnDot level={count.danger > 0 ? 'danger' : 'watch'} className="ag-alerts-btn__attn" testId="hud-alerts-dot" />
        ) : null}
      </button>
      <ErrorBoundary name="alerts" resetKey={open} fallback={open ? <AlertsFailed /> : null}>
        <Suspense fallback={null}>
          <AnimatePresence>{open && <AlertsPopover key="alerts" />}</AnimatePresence>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

/** lane:automation (chunk 5, DESIGN-S3D §5.5) — desktop: the amber "Manual mode" pill beside the clock. */
function ManualPill() {
  const manual = useManual();
  if (!manual) return null;
  return (
    <button type="button" className="ag-hudpill ag-manual-pill" data-testid="hud-manual-mode" aria-label="Manual mode is on. Open it" onClick={openManual}>
      <Hand size={16} aria-hidden />
      <span>Manual mode</span>
    </button>
  );
}

/**
 * lane:automation (chunk 5, DESIGN-S3D §5.1, ADR-0026 decision 1; NAV-020) — Settings left the dock for this gear (every
 * build): between the money and the bell, pressed while Settings is open. Phones reach Settings from More.
 */
function SettingsGear() {
  const open = useUI((s) => s.panel === 'settings');
  return (
    <button type="button" className="ag-hudpill ag-hud-gear" data-testid="hud-settings" aria-label="Settings" aria-pressed={open} title="Settings" onClick={() => openPanel('settings')}>
      <Settings size={18} aria-hidden />
    </button>
  );
}

/** chunk 19 (ADR-0055 decision 3, QOL-004) — Find anything (also ⌘K / Ctrl+K and /), beside the gear. */
function FindButton() {
  const open = useFind((s) => s.open);
  return (
    <button type="button" className="ag-hudpill ag-hud-gear ag-hud-find" data-testid="hud-find" aria-label="Find anything" aria-expanded={open} title="Find anything (⌘K or /)" onClick={() => openFind()}>
      <Search size={18} aria-hidden />
    </button>
  );
}

export function TopBar({ compact }: { compact?: boolean }) {
  // chunk 19 (QOL-007) — in a shared shop the name pill opens the shop's dropdown (who's here, members, Money, the way back)
  const shared = useInSharedShop();
  return (
    <div className="ag-topbar">
      <div className="ag-topbar__left">
        {shared ? <SharedPill compact={compact} /> : <ClockPill compact={compact} />}
        {!compact && <ManualPill />}
      </div>
      <div className="ag-topbar__center">
        <SpeedControls />
      </div>
      <div className="ag-topbar__right">
        <DevToggle />
        {!compact && <ReputationPill />}
        <MoneyPill compact={compact} />
        {!compact && <FindButton />}
        {!compact && <SettingsGear />}
        <AlertsButton />
      </div>
    </div>
  );
}
