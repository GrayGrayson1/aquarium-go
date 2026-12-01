/**
 * Tank card: water status first (GOOD / WATCH / DANGER with reasons and advice, exact values on request),
 * quick care actions, equipment + lighting, stocking, compatibility, beauty, exhibit, running cost, valuation.
 * Left side sheet on desktop, bottom sheet on phones. OWNER: lane "ui-shell".
 */
import { useGame } from '@/state/game'; // chunk 11: switches read the live game
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTankCardTab, type TankCardTabId } from './tankCardTab';
import { useNavTab } from '../nav/router'; // lane:ui-shell (chunk 1)
import {
  Droplets,
  Droplet,
  Brush,
  Sparkles,
  FlaskConical,
  Thermometer,
  Snowflake,
  Filter as FilterIcon,
  Wind,
  Lamp,
  Fan,
  Waves,
  Gauge,
  CircleCheck,
  TriangleAlert,
  OctagonAlert,
  ChevronDown,
  ArrowDown,
  Coins,
  Tag,
  Eye,
  Wrench,
  Power,
  Clock,
  Moon,
  Fish,
  Signpost,
  Move,
  type LucideProps,
} from 'lucide-react';
import type { GameState, ParamStatus, Tank, EquipmentInstance, StatusLevel, LightPreset, EquipmentKind } from '@/types';
import { useUI } from '@/state/ui';
import { useSettings } from '@/state/settings';
import { sfx } from '@/audio/sfx';
import { getTankTier } from '@/data/catalog/tanks';
import { findSpecies } from '@/data/species'; // lane:qa-play
import { getEquipmentDef } from '@/data/catalog/equipment';
import { getWaterReport, tankDailyCost, CYCLE_READY, STOCKING_WATCH, STOCKING_DANGER } from '@/sim/water';
import { waterChangeCost, doseCost } from '@/sim/care'; // Audit 2026-11-17 C1, C4
import type { Command } from '@/sim/commands';
import { evaluateTank } from '@/sim/compat';
import { beautyScore } from '@/sim/aquascape';
import { exhibitScore, isUnlocked } from '@/sim/facility';
import { tankValuation, SALT_PRICE_PER_KG } from '@/sim/economy';
import { creaturesInTank } from '@/sim/life';
import { HandFeedNote } from '../panels/encyclopedia/SpeciesGuide'; // lane:guide
import { Sheet } from '../common/Sheet';
import { useDockedCard } from '../hud/cardDock';
import { tankAttention, type AttentionTab } from '../common/notify'; // lane:notify
import { AttnDot } from '../hud/AttnDot'; // lane:notify
import { Portrait } from '../common/Portrait';
import { CompatView } from '../common/CompatView';
import { useShell } from '../common/shellStore';
import { safe, useGameThrottled, useMedia, SHORT_LANDSCAPE_QUERY } from '../common/safe';
import { act, tutorialFlag } from '../common/actions';
import { startTankMove } from './tankMove'; // lane:ui-shell (chunk 6, B-196)
import { withFallback } from './waterFallback';
import { ScienceLink } from '../common/ScienceLink'; // Audit 2026-11-17 (J5)
import {
  WATER_CLASS_LABEL,
  LIGHT_PRESET_LABEL,
  lightPresetsFor,
  EQUIPMENT_KIND_LABEL,
  convertTempText,
  formatTempDelta, // Audit 2026-11-17 (J1)
  formatTemp,
  cToF,
  titleCase,
  formatClock,
} from '../common/format';
import { Badge, Button, Chip, Meter, Section, Segmented, Slider, Stepper, StatusBadge, Tabs, Toggle, formatMoney, KV, Empty } from '../kit';
import { WaterChip } from '../screens/StarterReveal';
import { TankKeeperLine } from '../panels/visitors/TankKeeperLine'; // lane:staff
import { tankGearIssues, type FitVerdict } from '@/sim/care/fit'; // lane:fit
import { THERMOSTAT_DIAL } from '@/sim/care/tuning'; // Audit 2026-11-17 C7 (review)
import { saltCashLine } from '../common/moneyShort'; // Audit 2026-11-17 C1 (review)
import { FitLine } from '../common/FitNote'; // lane:fit
import { AutomationSection, AutoCleanNote } from './Automation'; // lane:ui-shell (chunk 3, 0.5 §10)
import { tankChips } from '../common/tankChips'; // lane:automation (chunk 5)
import { CHIP_ICON } from '../common/tankChipIcons'; // lane:automation (chunk 5, AUTO-041)
import { fixForAttention, fixForWaterIssue } from '../common/fixLinks'; // chunk 19 (ADR-0055 decision 2, QOL-002)
import { isWorn } from '../common/notify'; // chunk 19 (QOL-002)
import { FixButton } from './FixButton'; // chunk 19 (QOL-002)
import { glow } from '../common/glow'; // chunk 22 (F-01)
import { animalStatus, withWaterHarm } from '@/sim/tankStatus'; // Audit 2026-11-17 (D16)
import { TANK_STATUS_WORD } from '../common/tankStatus'; // Audit 2026-11-17 (J10)
import { distinctLines, linkKey } from './headLines'; // chunk 23 (B-234 f)
import { NoKeeperLine } from './keeper'; // chunk 23 (B-234 i)

/** A switch flips what the game holds now, not this card's throttled copy (a quick second click turns it back, as before). */
const liveSignage = (tankId: string): boolean => !!useGame.getState().game?.tanks[tankId]?.signage;

type TabId = TankCardTabId;

export { useTankCardTab };

const STATUS_ICON = { good: CircleCheck, watch: TriangleAlert, danger: OctagonAlert } as const;
const STATUS_WORD: Record<StatusLevel, string> = { good: 'Good', watch: 'Watch', danger: 'Danger' };

const EQUIP_ICON: Partial<Record<EquipmentKind, ComponentType<LucideProps>>> = {
  filter: FilterIcon,
  heater: Thermometer,
  chiller: Snowflake,
  fan: Fan,
  light: Lamp,
  airstone: Wind,
  powerhead: Waves,
  wavemaker: Waves,
  skimmer: FlaskConical,
  uv: Sparkles,
  co2: Droplet,
  autofeeder: Clock,
  ato: Droplets,
  refugium: Droplets,
  lid: Gauge,
  water_changer: Droplets, // lane:automation
};

const FLOW_KINDS: EquipmentKind[] = ['filter', 'powerhead', 'wavemaker']; // Audit 2026-11-17 C10: an airstone has no flow setting in the sim

// ───────────────────── Water tab ─────────────────────

/**
 * Audit 2026-11-17 (J5): what a reading's short name means, said once in its open row, and the Aquarium science page
 * that explains it.
 */
const PARAM_HELP: Partial<Record<string, { gloss: string; article?: string; label?: string }>> = {
  ammonia: { gloss: 'Ammonia comes from waste and leftover food. ppm means parts per million.', article: 'nitrogen_cycle', label: 'What ammonia, nitrite and nitrate mean' },
  nitrite: { gloss: 'Filter bacteria turn ammonia into nitrite, then into nitrate. ppm means parts per million.', article: 'nitrogen_cycle', label: 'What ammonia, nitrite and nitrate mean' },
  nitrate: { gloss: 'The end of the nitrogen cycle: water changes and plants take it out. ppm means parts per million.', article: 'nitrogen_cycle', label: 'What ammonia, nitrite and nitrate mean' },
  ph: { gloss: 'pH says how acid (low) or alkaline (high) the water is.' },
  kh: { gloss: 'KH is the water’s buffer: it holds the pH steady.' },
  gh: { gloss: 'GH measures the minerals dissolved in the water.' }, // (J5 review)
  salinity: { gloss: 'SG (specific gravity) says how salty the water is.', article: 'salinity', label: 'How salinity and topping off work' },
  cycle: { gloss: 'The bacteria in the filter that clean the water.', article: 'cycling', label: 'What “cycling” means' },
};

/** Audit 2026-11-17 C15 — rows that aren't a range to be "in": with Exact off they show their own words ("30% established", "None"). */
const NOT_A_RANGE = new Set(['cycle', 'light', 'stocking', 'filtration', 'flow', 'algae', 'clarity']);

function ParamRow({ p, exact, unit, open, onToggle }: { p: ParamStatus; exact: boolean; unit: 'C' | 'F'; open: boolean; onToggle: () => void }) {
  const Icon = STATUS_ICON[p.status] ?? CircleCheck;
  const display = p.key === 'temp' ? formatTemp(p.value, unit) : p.display;
  const shown = exact || NOT_A_RANGE.has(p.key);
  return (
    <li className={clsx('ag-param', `is-${p.status}`, open && 'is-open')} data-param={p.key}>
      <button type="button" className="ag-param__row" aria-expanded={open} onClick={onToggle}>
        <span className={clsx('ag-param__status', `is-${p.status}`)}>
          <Icon size={14} aria-hidden /> {STATUS_WORD[p.status]}
        </span>
        <span className="ag-param__label">{p.label}</span>
        <span className="ag-param__value">{shown ? display : p.status === 'good' ? 'In range' : p.status === 'watch' ? 'Drifting' : 'Out of range'}</span>
        <ChevronDown size={14} className="ag-param__chev" aria-hidden />
      </button>
      {open && (
        <div className="ag-param__detail">
          {!shown && <div className="ag-small">Reading: <strong>{display}</strong></div>}
          {p.ideal && <div className="ag-small ag-muted">Ideal: {convertTempText(p.ideal, unit)}</div>}
          {p.reason && <div className="ag-small">{convertTempText(p.reason, unit)}</div>}
          {p.advice && <div className="ag-reason__fix">{convertTempText(p.advice, unit)}</div>}
          {PARAM_HELP[p.key] && (
            <div className="ag-small ag-muted" data-testid={`param-help-${p.key}`}>
              {PARAM_HELP[p.key]!.gloss}{' '}
              {PARAM_HELP[p.key]!.article && <ScienceLink article={PARAM_HELP[p.key]!.article!} label={PARAM_HELP[p.key]!.label ?? 'Read more'}>Read more</ScienceLink>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function WaterTab({ game, tank }: { game: GameState; tank: Tank }) {
  const exact = useSettings((s) => s.advancedWater);
  const unit = useSettings((s) => s.tempUnit);
  const openParam = useShell((s) => s.openParam);
  // Bring an expanded parameter into view (the guide opens the card with one expanded).
  useEffect(() => {
    if (!openParam) return;
    const t = window.setTimeout(() => {
      document.querySelector(`[data-testid="tank-card"] [data-param="${CSS.escape(openParam)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 380);
    return () => window.clearTimeout(t);
  }, [openParam]);
  const raw = safe('getWaterReport', () => getWaterReport(game, tank.id), null);
  const report = withFallback(raw, game, tank.id);
  const marine = tank.environment === 'marine';
  const salty = marine || tank.environment === 'brackish'; // lane:brackish: brackish tanks dose marine salt too
  const planted = tank.waterClass === 'freshwater_planted';
  const reef = tank.waterClass === 'reef';
  const readOnly = false; // dev showcase worlds (?showcase=) are fully interactive in the game screen; they are simply never saved
  if (!report) return <Empty>Water data unavailable.</Empty>;
  const HeadIcon = STATUS_ICON[report.status] ?? CircleCheck;
  const ordered = [...report.params].sort((a, b) => ['danger', 'watch', 'good'].indexOf(a.status) - ['danger', 'watch', 'good'].indexOf(b.status));
  const care = (cmd: Command, flag: string, sound: Parameters<typeof sfx>[0] = 'splash') => act(cmd, { flag, sound });
  // lane:qa-play — residents that spawn on a "first cool rains" chill (axolotls, corydoras, goldfish): the breeding
  // hint asks for a cooler water change, so offer one. 25% with water ~5 °C cooler drops the tank ~1.2 °C — under the
  // 1.4 °C sudden-change stress line — and two of them give the ~2 °C drop the breeding cue looks for.
  const coolCue = safe('coolCue', () => creaturesInTank(game, tank.id).some((c) => !!findSpecies(c.speciesId)?.breeding?.conditions?.coolingTrigger), false);
  const change25 = salty ? safe('waterChangeCost', () => waterChangeCost(game, tank.id, 0.25), null) : null; // Audit 2026-11-17 C1
  const saltCash = salty ? safe('saltCashLine', () => saltCashLine(game, tank.id), null) : null; // (review)
  // Audit 2026-11-17 C4 — a dose's price scales with the tank: show it before the tap, not only in the toast
  const price = (a: Parameters<typeof doseCost>[2]) => {
    const c = safe('doseCost', () => doseCost(game, tank.id, a), 0);
    return c > 0 ? ` · ${formatMoney(c, { cents: Math.round(c * 100) % 100 !== 0 })}` : '';
  };

  return (
    <>
      <div className={clsx('ag-waterhead', `is-${report.status}`)} data-testid="water-status">
        <HeadIcon size={22} aria-hidden className="ag-waterhead__icon" />
        <div className="ag-grow">
          {/* Audit 2026-11-17 (J10): the status words the tank bar uses ("Keep an eye on it" / "Act soon" were a third set) */}
          <div className="ag-waterhead__word">{report.status === 'good' ? 'Healthy water' : report.status === 'watch' ? 'Watch the water' : 'Water in danger'}</div>
          <div className="ag-waterhead__line">{convertTempText(report.headline, unit)}</div>
        </div>
      </div>
      <AutoCleanNote tank={tank} />

      <div className="ag-miniStats">
        {/* lane:ui-shell (B-178, ADR-0022) — a word beside the number, on the meter's own 60 / 30 bands */}
        <Meter label="Stability" value={report.stability} tone="auto" display={`${stabilityWord(report.stability)} · ${Math.round(report.stability)}`} />
        <Meter label="Biological filter" value={report.cycleProgress * 100} tone="auto" display={report.cycleProgress >= CYCLE_READY ? 'Mature' : report.cycleProgress >= 0.4 ? 'Establishing' : 'New'} /* Audit 2026-11-17 C15: the report's line (it said 80%) */ />
      </div>
      {/* Audit 2026-11-17 (J5): what the Biological filter is, where the player meets it */}
      {/* chunk 22 (F-01): Care sits under every reading (16 rows on a phone: two swipes before a routine water change);
          a link beside the filter's goes straight to it, as a problem's own fix link does */}
      <div className="ag-waterlinks">
        <ScienceLink article="cycling" label="What the Biological filter is: what “cycling” means">What’s the Biological filter?</ScienceLink>
        {!readOnly && (
          <button type="button" className="ag-fixlink" data-testid="water-jump-care" onClick={() => { sfx('click'); glow('[data-testid="tank-card"] [data-fix="care"]', { block: 'start' }); }}>
            Jump to care <ArrowDown size={12} aria-hidden />
          </button>
        )}
      </div>

      {report.issues.length > 0 && (
        <ul className="ag-issues">
          {report.issues.map((i, k) => ( /* Audit 2026-11-17 C19 (B-231 c): every issue — a failed UV or skimmer was cut off at four */
            <li key={k} className={`ag-reason ag-reason--${i.status === 'danger' ? 'danger' : i.status === 'watch' ? 'watch' : 'good'}`}>
              <span className="ag-reason__icon" aria-hidden>
                {i.status === 'danger' ? <OctagonAlert size={14} /> : <TriangleAlert size={14} />}
              </span>
              <div className="ag-reason__body">
                <div className="ag-reason__text">{convertTempText(i.text, unit)}</div>
                {i.advice && <div className="ag-reason__fix">{convertTempText(i.advice, unit)}</div>}
                {/* chunk 19 (QOL-002) — and the way to it */}
                <FixButton link={fixForWaterIssue(tank, i)} testId={`water-fix-${k}`} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Section
        title={<>Parameters <ScienceLink article="nitrogen_cycle" label="What ammonia, nitrite and nitrate mean" /></> /* Audit 2026-11-17 (J5) */}
        actions={
          <div className="ag-row" style={{ gap: 8 }}>
            <Segmented size="sm" label="Temperature unit" value={unit} onChange={(u) => useSettings.getState().update({ tempUnit: u })} items={[{ id: 'C', label: '°C' }, { id: 'F', label: '°F' }]} />
            <label className="ag-exact">
              <span>Exact</span>
              <Toggle label="Show exact values" checked={exact} onChange={(v) => { useSettings.getState().update({ advancedWater: v }); if (v) tutorialFlag('read_water'); }} />
            </label>
          </div>
        }
      >
        <ul className="ag-params">
          {ordered.map((p) => (
            <ParamRow
              key={p.key}
              p={p}
              exact={exact}
              unit={unit}
              open={openParam === p.key}
              onToggle={() => {
                sfx('click');
                const next = openParam === p.key ? null : p.key;
                useShell.getState().set({ openParam: next });
                if (next) {
                  tutorialFlag('read_water');
                  tutorialFlag(`read_param:${p.key}`);
                }
              }}
            />
          ))}
        </ul>
      </Section>

      {!readOnly && (
        <Section title="Care" fix="care">
          <div className="ag-careblock">
            <div className="ag-careblock__label">
              <Droplets size={15} aria-hidden /> Water change
            </div>
            <div className="ag-row" style={{ gap: 6 }}>
              <Button size="sm" data-testid="action-water-change-10" onClick={() => care({ k: 'waterChange', tank: tank.id, fraction: 0.1 }, 'water_change')}>10%</Button>
              <Button size="sm" variant="primary" data-testid="action-water-change" data-fix="water-change" onClick={() => care({ k: 'waterChange', tank: tank.id, fraction: 0.25 }, 'water_change')}>25%</Button>
              <Button size="sm" data-testid="action-water-change-50" onClick={() => care({ k: 'waterChange', tank: tank.id, fraction: 0.5 }, 'water_change')}>50%</Button>
              {coolCue && (
                <Button
                  size="sm"
                  data-testid="action-water-change-cool"
                  title={`Replace 25% with water about ${formatTempDelta(5, unit)} cooler (about −${formatTempDelta(1, unit)}, gentle). Two of these give the “first cool rains” chill axolotls, corydoras and goldfish spawn on.` /* Audit 2026-11-17 (J1) */}
                  onClick={() => care({ k: 'waterChange', tank: tank.id, fraction: 0.25, coolBy: 5 }, 'water_change')}
                >
                  <Snowflake size={13} aria-hidden /> Cool 25%
                </Button>
              )}
            </div>
            {/* Audit 2026-11-17 C1 — salt water: what a change takes, before a change it can't cover is refused */}
            {salty && change25 && <div className="ag-small ag-muted" data-testid="water-change-salt-need">25% uses about {change25.saltKg < 0.1 ? change25.saltKg.toFixed(2) : change25.saltKg.toFixed(1)} kg of salt mix.</div>}
            {/* Audit 2026-11-17 C1 (review) — no salt for any change and no money for a bag: where to raise cash */}
            {salty && saltCash && (
              <div className="ag-small ag-watchtext" role="status" data-testid="water-change-salt-cash">
                {saltCash}{' '}
                <button
                  type="button"
                  className="ag-linkbtn"
                  data-testid="water-change-raise-cash"
                  onClick={() => {
                    sfx('open');
                    useUI.getState().set({ panel: 'finances', panelTarget: 'cash' }); // the ideas themselves (FinancesPanel's CASH_TARGET)
                  }}
                >
                  Ways to raise cash
                </button>
              </div>
            )}
            {/* audit E14: the button's tip, visible (a title never shows on touch) */}
            {coolCue && <div className="ag-small ag-muted">Two Cool 25% changes in a row give the ~{formatTempDelta(2, unit)} chill that sets off spawning.</div>}
          </div>
          <div className="ag-carebtns">
            <CareBtn icon={Droplet} label="Top off" hint={`Level ${Math.round(tank.water.level * 100)}%`} testId="action-top-off" fix="top-off" onClick={() => care({ k: 'topOff', tank: tank.id }, 'topped_off', 'bubble')} />
            <CareBtn icon={Brush} label="Clean glass" hint={`Algae ${Math.round(tank.water.algae)}%`} testId="action-clean-glass" fix="clean-glass" onClick={() => care({ k: 'cleanTank', tank: tank.id, what: 'glass' }, 'cleaned_tank', 'bubble')} />
            <CareBtn icon={Sparkles} label="Vacuum gravel" hint={`Detritus ${Math.round(tank.water.detritus)}%`} testId="action-clean-gravel" fix="vacuum" onClick={() => care({ k: 'cleanTank', tank: tank.id, what: 'gravel' }, 'cleaned_tank', 'bubble')} />
            <CareBtn icon={FilterIcon} label="Rinse filter" testId="action-clean-filter" fix="rinse-filter" onClick={() => care({ k: 'cleanTank', tank: tank.id, what: 'filter' }, 'cleaned_tank', 'bubble')} />
          </div>
          <div className="ag-careblock">
            <div className="ag-careblock__label">
              <FlaskConical size={15} aria-hidden /> Dose
            </div>
            <div className="ag-row ag-wrap" style={{ gap: 6 }}>
              <span data-fix="dose-conditioner" className="ag-fixwrap"><Chip size="sm" onClick={() => care({ k: 'dose', tank: tank.id, additive: 'conditioner' }, 'dosed', 'bubble')}>Conditioner{price('conditioner')}</Chip></span>
              <span data-fix="dose-bacteria" className="ag-fixwrap"><Chip size="sm" onClick={() => care({ k: 'dose', tank: tank.id, additive: 'bacteria' }, 'dosed', 'bubble')}>Bottled bacteria{price('bacteria')}</Chip></span>
              {salty && <span data-fix="dose-salt" className="ag-fixwrap"><Chip size="sm" onClick={() => care({ k: 'dose', tank: tank.id, additive: 'salt' }, 'dosed', 'bubble')}>Salt mix</Chip></span>}
              <span data-fix="dose-buffer" className="ag-fixwrap"><Chip size="sm" onClick={() => care({ k: 'dose', tank: tank.id, additive: 'buffer' }, 'dosed', 'bubble')}>Buffer{price('buffer')}</Chip></span>
              {planted && <Chip size="sm" onClick={() => care({ k: 'dose', tank: tank.id, additive: 'fertilizer' }, 'dosed', 'bubble')}>Fertiliser{price('fertilizer')}</Chip>}
              {reef && <Chip size="sm" onClick={() => care({ k: 'dose', tank: tank.id, additive: 'coral_supplement' }, 'dosed', 'bubble')}>Coral supplement{price('coral_supplement')}</Chip>}
            </div>
            {salty && (
              <div className="ag-row ag-wrap" style={{ gap: 6, alignItems: 'center' }}>
                <span className="ag-small ag-muted">Salt in stock: {game.inventory.salt.toFixed(1)} kg</span>
                {/* lane:qa-play — a water change with no salt only said "buy salt first"; restock right here */}
                {(game.inventory.salt < 5 || change25?.enoughSalt === false) && (
                  <Chip size="sm" onClick={() => act({ k: 'buySalt', kg: 10 }, { sound: 'coin' })}>
                    Buy 10 kg · {formatMoney(10 * SALT_PRICE_PER_KG)}
                  </Chip>
                )}
              </div>
            )}
          </div>
        </Section>
      )}
    </>
  );
}

function CareBtn({ icon: I, label, hint, onClick, testId, fix }: { icon: ComponentType<LucideProps>; label: string; hint?: string; onClick: () => void; testId?: string; /** chunk 19 (QOL-002): a link's target */ fix?: string }) {
  return (
    <button type="button" className="ag-carebtn" onClick={onClick} data-testid={testId} data-fix={fix}>
      <I size={17} aria-hidden />
      <span className="ag-carebtn__label">{label}</span>
      {hint && <span className="ag-carebtn__hint">{hint}</span>}
    </button>
  );
}

// ───────────────────── Gear tab ─────────────────────

function flowLevel(v: number | undefined) {
  const x = v ?? 0.66;
  return x < 0.45 ? 'low' : x < 0.8 ? 'med' : 'high';
}
const FLOW_VALUE = { low: 0.33, med: 0.66, high: 1 } as const;

function EquipmentRow({ tank, e, readOnly, fit }: { tank: Tank; e: EquipmentInstance; readOnly: boolean; /** lane:fit — running gear that isn't helping these animals */ fit?: FitVerdict | null }) {
  const unit = useSettings((s) => s.tempUnit);
  const def = getEquipmentDef(e.defId);
  const kind = (def?.kind ?? (e.defId.split('_')[0] as EquipmentKind)) as EquipmentKind;
  const Icon = EQUIP_ICON[kind] ?? Wrench;
  const name = def?.name ?? `${EQUIPMENT_KIND_LABEL[kind] ?? titleCase(e.defId)}`;
  // lane:qa-r3 — the power toggle toasts the sim's own message (it carries warnings: filter off, a clash, gear that
  // can't help these animals); setpoint and flow changes stay quiet unless the final setting needs a warning
  const set = (patch: { on?: boolean; setting?: number }, toggle = false) =>
    act({ k: 'setEquipment', tank: tank.id, equip: e.id, ...patch }, toggle ? { sound: 'click', flag: 'changed_equipment' } : { toast: 'caution', cautionKey: `equip:${e.id}`, sound: 'click', flag: 'changed_equipment' });
  const cond = Math.round((e.condition ?? 1) * 100);
  const isTemp = kind === 'heater' || kind === 'chiller';
  const setting = e.setting ?? def?.stats.defaultSetting ?? (isTemp ? tank.water.tempC : 0.66);
  // chunk 19 (ADR-0055 decision 2, QOL-002) — failed or worn gear is repaired right here (Build › Equipment's price)
  const worn = isWorn(e);
  const repairCost = def ? Math.max(5, Math.round(def.price * 0.35)) : 0;
  return (
    <div className={clsx('ag-equip', !e.on && 'is-off', e.failed && 'is-failed', worn && 'is-worn')} data-fix={`equip-${e.id}`}>
      <span className="ag-equip__icon" aria-hidden>
        <Icon size={17} />
      </span>
      <div className="ag-grow">
        <div className="ag-equip__name">{name}</div>
        <div className="ag-equip__meta">
          {e.failed ? (
            <span className="ag-down"><OctagonAlert size={11} aria-hidden /> Failed — repair it</span> /* Audit 2026-11-17 C17: Repair is right here */
          ) : worn ? (
            <span className="ag-watchtext"><TriangleAlert size={11} aria-hidden /> Wearing out · condition {cond}%</span>
          ) : (
            <span>{e.on ? 'Running' : 'Off'} · condition {cond}%</span>
          )}
          {def && def.upkeep > 0 && <span> · {formatMoney(def.upkeep, { cents: true })}/day</span>}
        </div>
        {fit && <FitLine verdict={fit} testId={`tank-equip-fit-${e.id}`} /> /* lane:fit */}
        {!readOnly && def && (e.failed || worn) && (
          <div className="ag-equip__ctl">
            <Button size="sm" variant={e.failed ? 'coral' : 'default'} data-testid={`tank-equip-repair-${e.id}`} onClick={() => act({ k: 'repairEquipment', tank: tank.id, equip: e.id }, { sound: 'confirm' })}>
              <Wrench size={13} aria-hidden /> Repair · {formatMoney(repairCost)}
            </Button>
          </div>
        )}
        {!readOnly && e.on && isTemp && (
          <div className="ag-equip__ctl">
            <span className="ag-small ag-muted">{kind === 'heater' ? 'Heat to' : 'Cool to'}</span>
            <Stepper
              label={`${name} setpoint`}
              value={setting}
              min={THERMOSTAT_DIAL[kind === 'heater' ? 'heater' : 'chiller'].min /* the sim's advice stays inside these (Audit 2026-11-17 C7) */}
              max={THERMOSTAT_DIAL[kind === 'heater' ? 'heater' : 'chiller'].max}
              step={0.5}
              format={(v) => (unit === 'F' ? `${cToF(v).toFixed(0)} °F` : `${v.toFixed(1)} °C`)}
              onChange={(v) => set({ setting: v })}
            />
          </div>
        )}
        {!readOnly && e.on && FLOW_KINDS.includes(kind) && (
          <div className="ag-equip__ctl">
            <span className="ag-small ag-muted">Flow</span>
            <Segmented
              size="sm"
              label={`${name} flow`}
              value={flowLevel(e.setting)}
              onChange={(v) => set({ setting: FLOW_VALUE[v] })}
              items={[{ id: 'low', label: 'Gentle' }, { id: 'med', label: 'Medium' }, { id: 'high', label: 'Strong' }]}
            />
          </div>
        )}
      </div>
      {!readOnly && <Toggle label={`${name} power`} checked={e.on} onChange={(v) => set({ on: v }, true)} />}
    </div>
  );
}

function LightingBlock({ tank, readOnly }: { tank: Tank; readOnly: boolean }) {
  const L = tank.lighting;
  // (a slider drag fires an input event per pixel: the intensity change clicks at most every 300 ms instead of ~28×/s)
  const lastClick = useRef(0);
  const set = (patch: Partial<{ preset: LightPreset; intensity: number; onHour: number; offHour: number; moonlight: boolean }>) => {
    let sound: 'click' | null = 'click';
    if (patch.intensity !== undefined) {
      const now = performance.now();
      sound = now - lastClick.current < 300 ? null : 'click';
      if (sound) lastClick.current = now;
    }
    // lane:qa-r3 — quiet, unless the new schedule feeds algae or starves plants (debounced per tank)
    act({ k: 'setLighting', tank: tank.id, ...patch }, { toast: 'caution', cautionKey: `lights:${tank.id}`, sound, flag: 'changed_lights' });
  };
  return (
    <div className="ag-lighting">
      <div className="ag-row ag-wrap" style={{ gap: 6 }}>
        {lightPresetsFor(tank.waterClass).map((p) => (
          <Chip key={p} size="sm" disabled={readOnly} selected={L.preset === p} onClick={() => set({ preset: p })}>
            {LIGHT_PRESET_LABEL[p]}
          </Chip>
        ))}
      </div>
      <div className="ag-row" style={{ gap: 12 }}>
        <span className="ag-small ag-muted" style={{ minWidth: 64 }}>Intensity</span>
        <Slider label="Light intensity" value={L.intensity} min={0} max={1.5} step={0.05} disabled={readOnly} onChange={(v) => set({ intensity: v })} />
        <span className="ag-small ag-tabular" style={{ minWidth: 38, textAlign: 'right' }}>{Math.round(L.intensity * 100)}%</span>
      </div>
      {/* Audit 2026-11-17 C14 — a light dimmed on its own (Build › Equipment had a second Intensity) multiplies this one */}
      {!readOnly && tank.equipment.filter((e) => getEquipmentDef(e.defId)?.kind === 'light' && (e.setting ?? 1) < 0.99).map((e) => (
        <div key={e.id} className="ag-row" style={{ gap: 8 }} data-testid={`tank-light-dimmed-${e.id}`}>
          <span className="ag-grow ag-small ag-muted">{getEquipmentDef(e.defId)?.name} is dimmed to {Math.round((e.setting ?? 1) * 100)}% on its own.</span>
          <Chip size="sm" onClick={() => act({ k: 'setEquipment', tank: tank.id, equip: e.id, setting: 1 }, { sound: 'click', toast: 'caution' })}>Full power</Chip>
        </div>
      ))}
      <div className="ag-sched">
        <div className="ag-sched__item">
          <span className="ag-small ag-muted">Lights on</span>
          <Stepper label="Lights on hour" value={L.onHour} min={0} max={23} step={1} disabled={readOnly} format={(v) => formatClock(v)} onChange={(v) => set({ onHour: v })} />
        </div>
        <div className="ag-sched__item">
          <span className="ag-small ag-muted">Lights off</span>
          <Stepper label="Lights off hour" value={L.offHour} min={0} max={23} step={1} disabled={readOnly} format={(v) => formatClock(v)} onChange={(v) => set({ offHour: v })} />
        </div>
      </div>
      <div className="ag-row">
        <span className="ag-grow ag-small">
          <Moon size={13} aria-hidden style={{ verticalAlign: '-2px' }} /> Moonlight at night
        </span>
        <Toggle label="Moonlight at night" /* Audit 2026-11-17 (J19): the Lights popover’s words */ checked={L.moonlight} disabled={readOnly} onChange={(v) => set({ moonlight: v })} />
      </div>
    </div>
  );
}

/**
 * chunk 23 (B-234 g, finding B-20) — the approved screen has Automation first, so a failed unit's row sat under three
 * "Buy" rows when the tab was opened directly. A line at the top names each failed unit, and its link scrolls to that
 * row (its Repair, or its switch when a heater is stuck on) and makes it glow, as "Jump to care" does.
 */
function FailedGearLines({ tank }: { tank: Tank }) {
  const failed = (tank.equipment ?? []).filter((e) => e.failed);
  if (!failed.length) return null;
  return (
    <ul className="ag-issues ag-gearfail" data-testid="tank-gear-failed">
      {failed.map((e) => {
        const def = getEquipmentDef(e.defId);
        const name = def?.name ?? EQUIPMENT_KIND_LABEL[(def?.kind ?? e.defId.split('_')[0]) as EquipmentKind] ?? titleCase(e.defId);
        return (
          <li key={e.id} className="ag-reason ag-reason--danger ag-gearfail__row">
            <span className="ag-reason__icon" aria-hidden>
              <OctagonAlert size={14} />
            </span>
            <span className="ag-reason__text ag-grow">{e.failMode === 'stuck_on' && e.on ? `The ${name} is stuck on.` : `The ${name} has failed.`}</span>
            <button type="button" className="ag-fixlink" data-testid={`tank-gear-failed-jump-${e.id}`} onClick={() => { sfx('click'); glow(`[data-testid="tank-card"] [data-fix="equip-${e.id}"]`); }}>
              Jump to it <ArrowDown size={12} aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function GearTab({ game, tank }: { game: GameState; tank: Tank }) {
  const readOnly = false; // dev showcase worlds (?showcase=) are fully interactive in the game screen; they are simply never saved
  // lane:fit — running gear that can't help these animals (an autofeeder in a seahorse tank, a pump too strong for them)
  const fits = useMemo(() => new Map(safe('tankGearIssues', () => tankGearIssues(game, tank.id), []).map((i) => [i.equipmentId, i.verdict])), [game, tank]);
  return (
    <>
      <FailedGearLines tank={tank} />
      <div data-fix="automation">
        <AutomationSection g={game} tank={tank} fits={fits} />
      </div>
      <Section title={<><Wrench size={12} aria-hidden /> Equipment</>} fix="equipment">
        {tank.equipment.length === 0 ? (
          <Empty icon={<Power size={18} />}>No equipment installed.</Empty>
        ) : (
          <div className="ag-equiplist">
            {tank.equipment.map((e) => (
              <EquipmentRow key={e.id} tank={tank} e={e} readOnly={readOnly} fit={fits.get(e.id)} />
            ))}
          </div>
        )}
      </Section>
      <Section title={<><Lamp size={12} aria-hidden /> Lighting</>} fix="lighting">
        <LightingBlock tank={tank} readOnly={readOnly} />
      </Section>
    </>
  );
}

// ───────────────────── Life tab ─────────────────────

function stockingWord(v: number) {
  return v < 0.5 ? 'Light' : v < STOCKING_WATCH ? 'Comfortable' : v < STOCKING_DANGER ? 'Full' : 'Overstocked'; // Audit 2026-11-17 C15: the report's lines
}

function LifeTab({ game, tank }: { game: GameState; tank: Tank }) {
  const residents = safe('creaturesInTank', () => creaturesInTank(game, tank.id), []);
  const compat = safe('evaluateTank', () => evaluateTank(game, tank.id), null);
  const beauty = safe('beautyScore', () => beautyScore(game, tank), null);
  const exhibit = safe('exhibitScore', () => exhibitScore(game, tank.id), null);
  const load = tank.cache.stockingLoad ?? 0;
  const selected = useUI((s) => s.selectedCreatureId);
  // Audit 2026-11-17 (D16): the animals behind the tank's "3 neon tetras are stressed" are ringed in its colour, worked
  // out as the tank's own line is (src/sim/tankStatus.ts: the water's harm first), so the ring marks who the line names
  const flagged = safe('animalStatus', () => {
    const a = animalStatus(residents, game);
    const water = getWaterReport(game, tank.id);
    return water ? withWaterHarm(tank, a, water) : a;
  }, null);
  const flaggedIds = new Set(flagged?.creatureIds ?? []);
  return (
    <>
      <Section title={<><Fish size={12} aria-hidden /> Residents · {residents.length}</>} fix="residents">
        {residents.length === 0 ? (
          <Empty>No animals in this tank yet.</Empty>
        ) : (
          <div className="ag-residents">
            {residents.map((c) => (
              <button type="button" key={c.id} className={clsx('ag-resident', selected === c.id && 'is-selected', flagged && flaggedIds.has(c.id) && `is-flag-${flagged.status}`)} title={flagged && flaggedIds.has(c.id) ? flagged.reason ?? undefined : undefined} onClick={() => { sfx('click'); useUI.getState().set({ selectedCreatureId: c.id }); }}>
                <Portrait subject={c} shape="circle" className="ag-resident__art" size={96} />
                <span className="ag-resident__name">{c.name}</span>
              </button>
            ))}
          </div>
        )}
        {/* lane:guide — residents that only take frozen/live food (no autofeeder can feed them) */}
        <HandFeedNote speciesIds={residents.map((c) => c.speciesId)} />
        <Meter label="Stocking load" value={Math.min(load, 1.3) * 100} max={130} tone={load >= STOCKING_DANGER ? 'danger' : load >= STOCKING_WATCH ? 'watch' : 'good'} display={`${stockingWord(load)} · ${Math.round(load * 100)}%`} />
      </Section>
      <Section title="Compatibility" fix="compat" /* Audit 2026-11-17 (D16): a creature card's injury note links here */>
        <CompatView report={compat} compact />
      </Section>
      <Section title={<><Sparkles size={12} aria-hidden /> Beauty</>}>
        {beauty ? (
          <div className="ag-scoreblock">
            <ScoreRing value={beauty.score} label="Beauty" />
            <div className="ag-grow">
              {beauty.factors.slice(0, 4).map((f, i) => (
                <Meter key={i} label={f.label} value={f.value} display={f.note ?? Math.round(f.value)} />
              ))}
              {beauty.tips.length > 0 && (
                <ul className="ag-tips">
                  {beauty.tips.slice(0, 3).map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <Empty>Beauty score unavailable.</Empty>
        )}
      </Section>
      <Section title={<><Eye size={12} aria-hidden /> Exhibit</>}>
        {exhibit ? (
          <div className="ag-scoreblock">
            <ScoreRing value={exhibit.score} label="Exhibit" tone="gold" />
            <div className="ag-grow">
              {exhibit.factors.slice(0, 4).map((f, i) => (
                <Meter key={i} label={f.label} value={f.value} display={f.note ?? Math.round(f.value)} />
              ))}
            </div>
          </div>
        ) : (
          <Empty>Exhibit score unavailable.</Empty>
        )}
      </Section>
    </>
  );
}

function ScoreRing({ value, label, tone = 'aqua' }: { value: number; label: string; tone?: 'aqua' | 'gold' }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className={clsx('ag-ring', `ag-ring--${tone}`)} role="img" aria-label={`${label} ${Math.round(v)} of 100`}>
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden>
        <circle cx="32" cy="32" r={r} className="ag-ring__track" />
        <circle cx="32" cy="32" r={r} className="ag-ring__fill" strokeDasharray={`${(v / 100) * c} ${c}`} />
      </svg>
      <span className="ag-ring__val">{Math.round(v)}</span>
    </div>
  );
}

// ───────────────────── Value tab ─────────────────────

function ValueTab({ game, tank }: { game: GameState; tank: Tank }) {
  const report = safe('getWaterReport', () => getWaterReport(game, tank.id), null);
  const daily = report?.dailyCost || safe('tankDailyCost', () => tankDailyCost(game, tank), 0);
  const val = safe('tankValuation', () => tankValuation(game, tank.id), null);
  const readOnly = false; // dev showcase worlds (?showcase=) are fully interactive in the game screen; they are simply never saved
  const signageOk = safe('isUnlocked', () => isUnlocked(game, 'signage'), false);
  return (
    <>
      <Section title={<><Coins size={12} aria-hidden /> Running cost</>}>
        <div className="ag-statrow">
          <div className="ag-bigstat">
            <span className="ag-bigstat__val">{formatMoney(daily, { cents: daily < 10 })}</span>
            <span className="ag-bigstat__label">per day</span>
          </div>
          <div className="ag-bigstat">
            <span className="ag-bigstat__val">{formatMoney(daily * 30)}</span>
            <span className="ag-bigstat__label">per 30 days</span>
          </div>
        </div>
      </Section>
      <Section title={<><Tag size={12} aria-hidden /> What it’s worth</>}>
        {val ? (
          <>
            <div className="ag-valuation">
              <div className="ag-valuation__expected">{formatMoney(val.expected)}</div>
              <div className="ag-small ag-muted">Likely range {formatMoney(val.low)} – {formatMoney(val.high)}</div>
            </div>
            {val.parts.length > 0 && (
              <div>
                {val.parts.map((p, i) => (
                  <KV key={i} label={p.label} hint={p.note}>{formatMoney(p.amount)}</KV>
                ))}
              </div>
            )}
            {val.modifiers.length > 0 && (
              <div>
                {val.modifiers.map((m, i) => (
                  <KV key={i} label={m.label} hint={m.note}>
                    <span className={m.mult > 1.001 ? 'ag-up' : m.mult < 0.999 ? 'ag-down' : ''}>×{m.mult.toFixed(2)}</span>
                  </KV>
                ))}
              </div>
            )}
          </>
        ) : (
          <Empty>Valuation unavailable.</Empty>
        )}
        {!readOnly && (
          <Button variant="coral" block onClick={() => { sfx('open'); useUI.getState().set({ panel: 'market', panelTarget: `list:tank:${tank.id}` }); }} disabled={!!tank.listingId}>
            <Tag size={16} /> {tank.listingId ? 'Already listed' : 'List this aquarium'}
          </Button>
        )}
      </Section>
      {!readOnly && signageOk && (
        <Section title={<><Signpost size={12} aria-hidden /> Visitors</>}>
          <div className="ag-row">
            <span className="ag-grow ag-small">Educational sign — visitors learn about the animals (and enjoy it more).</span>
            <Toggle label="Educational sign" checked={tank.signage} onChange={() => act({ k: 'setSignage', tank: tank.id, on: !liveSignage(tank.id) }, { sound: 'place' }) /* lane:qa-r3 — it costs money: say so */} />
          </div>
        </Section>
      )}
    </>
  );
}

// ───────────────────── Card ─────────────────────

export function TankCard() {
  const open = useShell((s) => s.tankCardOpen);
  const focused = useUI((s) => s.focusedTankId);
  const docked = useDockedCard();
  const game = useGameThrottled(500);
  const tank = focused && game ? game.tanks[focused] : null;
  const [tab, setTab] = useState<TabId>('water');
  const want = useTankCardTab((s) => s.want);
  useEffect(() => {
    if (!want || !open) return;
    setTab(want);
    useTankCardTab.setState({ want: null });
  }, [want, open]);
  useNavTab('tankCard', tab); // lane:ui-shell (chunk 1) — #/tanks/:id/equipment follows the card's tab
  useEffect(() => {
    if (open && tank && !game?.isShowcase) tutorialFlag('opened_tank_card');
    // the guide's expanded parameter (and its scroll) used to outlive the card: every later open started scrolled
    // past the status headline, with the temperature row still open
    if (!open && useShell.getState().openParam) useShell.getState().set({ openParam: null });
  }, [open, tank?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const tier = useMemo(() => (tank ? safe('tier', () => getTankTier(tank.tierId), null) : null), [tank?.tierId]); // eslint-disable-line react-hooks/exhaustive-deps
  const visible = open && !!tank && docked === 'tank';
  const close = () => useShell.getState().set({ tankCardOpen: false });
  // lane:notify — what needs a look: tab dots, plus a line for what the status reason doesn't cover (food running low,
  // broken gear, gear that can't help these animals)
  const attn = tank && game ? safe('tankAttention', () => tankAttention(game, tank.id), null) : null;
  // chunk 19 (ADR-0055 decision 2, QOL-002) — each line the card names, with the way to its fix
  const items = attn?.items ?? [];
  const needsReport = items.some((i) => i.source === 'water' || i.source === 'animals');
  const report = tank && game && needsReport ? safe('getWaterReport', () => getWaterReport(game, tank.id), null) : null;
  // chunk 23 (B-234 f, B-19): each problem once (a stuck heater was three lines: the animals, the water, the gear)
  const distinct = distinctLines(items, (it) => (tank && game ? safe('fixForAttention', () => fixForAttention(game, tank, it, report), null) : null));
  const rows = distinct.slice(0, 4);
  // one link per fix: two lines that the same water change answers show it once, on the first
  const seen = new Set<string>();
  const links = rows.map(({ link: l }) => {
    const key = linkKey(l);
    if (!l || seen.has(key)) return null;
    seen.add(key);
    return l;
  });
  const tabDot = (t: AttentionTab) => {
    const l = attn?.tabs[t];
    if (!l) return null;
    const why = (attn?.items ?? []).filter((i) => i.tab === t).map((i) => i.short ?? i.text).join(' ');
    return <AttnDot inline level={l} className="ag-tab__attn" testId={`tank-tab-attn-${t}`} label={`${l === 'danger' ? 'Danger' : 'Watch'}${why ? ` — ${why}` : ' — look here'}`} />;
  };
  // chunk 22 (A-6): a phone held sideways is 390 px tall. The header (the chips, up to four problem lines, the keeper
  // and Move tank) took 144 to 209 px of the 250 between the top bar and the tab bar, and it never scrolled: with a
  // problem tank no reading and no care button was on screen at all. There, only the name stays in the header and
  // the rest leads the scrolling body.
  const shortLandscape = useMedia(SHORT_LANDSCAPE_QUERY);
  const headTop: ReactNode = tank ? (
    <>
      <div className="ag-overline">{tier ? (/gallon/i.test(tier.name) ? tier.name : `${tier.name} · ${tier.gallons} gal`) : 'Aquarium'}</div>
      <h2 className="ag-thead__name">{tank.name}</h2>
    </>
  ) : null;
  const headRest: ReactNode = tank ? (
    <>
      <div className="ag-row ag-wrap" style={{ gap: 6 }}>
        <WaterChip wc={tank.waterClass} size="sm" />
        <StatusBadge status={tank.cache.status} label={TANK_STATUS_WORD[tank.cache.status] /* Audit 2026-11-17 (J10) */} />
        {/* back-of-house tanks are skipped by visitors (sim/facility/visitors.ts onDisplay), as the Visitors panel says */}
        {(tank.purpose ?? 'display') !== 'display' && <Badge tone="violet">{titleCase(tank.purpose)}</Badge>}
        {(tank.purpose ?? 'display') !== 'display' && <Badge title="Back of house — not shown to visitors">Off display</Badge>}
        {game && <HeaderChips game={game} tank={tank} />}
      </div>
      {rows.length > 0 && game && (
        <ul className="ag-thead__issues" data-testid="tank-status-reason">
          {rows.map((it, k) => (
            <li key={`${k}:${it.text}`} className={clsx('ag-thead__reason', 'ag-thead__issue', `is-${it.level}`)} data-testid="tank-issue">
              <span className="ag-thead__issuetext">{convertTempText(it.text, useSettings.getState().tempUnit)}</span>
              <FixButton link={links[k]} testId={`tank-fix-${k}`} />
            </li>
          ))}
          {/* Audit 2026-11-17 C19 (B-231 c) — the header shows four; say the rest are in the tabs */}
          {distinct.length > rows.length && (
            <li className="ag-thead__reason ag-small ag-muted" data-testid="tank-more-issues">
              {distinct.length - rows.length} more in the tabs below.
            </li>
          )}
        </ul>
      )}
      {game && <TankKeeperLine game={game} tank={tank} /> /* lane:staff */}
      {game && <NoKeeperLine game={game} tank={tank} /> /* chunk 23 (B-234 i): no keeper, and where to get one */}
      {/* lane:ui-shell (chunk 6, B-196) — rearrange the room: the placement ghost, on this tank */}
      {game && !game.isShowcase && (
        <Button size="sm" variant="ghost" className="ag-thead__move" data-testid="tank-move" onClick={() => startTankMove(tank.id)}>
          <Move size={14} aria-hidden /> Move tank
        </Button>
      )}
    </>
  ) : null;
  const header: ReactNode = tank ? <div className={clsx('ag-thead', shortLandscape && 'ag-thead--short')}>{shortLandscape ? <h2 className="ag-thead__name">{tank.name}</h2> : <>{headTop}{headRest}</>}</div> : null;
  return (
    <Sheet open={visible} onClose={close} side="left" testId="tank-card" label="Tank card" className="ag-tcard" header={header}>
      {tank && game && (
        <>
          {shortLandscape && <div className="ag-thead ag-thead--body" data-testid="tank-card-details">{headRest}</div>}
          <div className="ag-tcard__tabs">
            <Tabs<TabId>
              label="Tank card section"
              value={tab}
              onChange={(t) => {
                setTab(t);
                document.querySelector('[data-testid="tank-card"] .ag-sheet__body')?.scrollTo({ top: 0 });
                tutorialFlag(`tank_tab_${t}`);
              }}
              items={[
                { id: 'water', label: <>Water{tabDot('water')}</> }, // lane:notify — tab dots
                { id: 'gear', label: <>Equipment{tabDot('gear')}</> },
                { id: 'life', label: <>Life{tabDot('life')}</> },
                { id: 'value', label: 'Value' },
              ]}
            />
          </div>
          <div className="ag-tcard__content">
            {tab === 'water' && <WaterTab game={game} tank={tank} />}
            {tab === 'gear' && <GearTab game={game} tank={tank} />}
            {tab === 'life' && <LifeTab game={game} tank={tank} />}
            {tab === 'value' && <ValueTab game={game} tank={tank} />}
          </div>
        </>
      )}
    </Sheet>
  );
}

export { WATER_CLASS_LABEL };

/** The Stability meter's word (owner's wording, ADR-0022), on the same bands as its colour: 60+, 30–59, under 30. */
export function stabilityWord(v: number): string {
  return v >= 60 ? 'Stable' : v >= 30 ? 'Sensitive' : 'Fragile';
}

/** lane:automation (chunk 5, DESIGN-S3D §8.2; AUTO-041) — the header's Auto-feed and Auto-clean chips (icon plus word). */
function HeaderChips({ game, tank }: { game: GameState; tank: Tank }) {
  const chips = tankChips(game, tank).filter((c) => c.id === 'auto-feed' || c.id === 'auto-clean');
  return (
    <>
      {chips.map((c) => (
        <Badge key={c.key} tone={c.tone === 'aqua' ? 'aqua' : c.tone === 'watch' ? 'watch' : 'neutral'}>
          {CHIP_ICON[c.id]} <span data-testid={`tank-chip-${c.id}`}>{c.word}</span>
        </Badge>
      ))}
    </>
  );
}
