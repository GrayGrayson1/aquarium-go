/**
 * Research & Unlocks — research projects (cost, time, grants; start/progress), the unlock map with per-requirement
 * progress, the quest board (claim) and achievements. OWNER: lane "ui-panels".
 */
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { FlaskConical, Map as MapIcon, ScrollText, Trophy, Clock, Coins, Lock, Check, Gift, Star, Sparkles, X, CircleCheck, GraduationCap, MapPin } from 'lucide-react';
import type { GameState, MasteryTrack, TankTier } from '@/types';
import { Button, Money, formatMoney, Modal } from '@/ui/kit';
import { useUI } from '@/state/ui';
import { UNLOCK_KEYS } from '@/data/unlockKeys';
import { RESEARCH } from '@/data/research';
import { ACHIEVEMENTS } from '@/data/achievements';
import { QUEST_BOARD_SIZE, type Reward } from '@/data/quests';
import { researchList, activeQuests, unlockProgress, masteryLevel, unlockLabel, evalCond, currentTutorialStep, type ResearchView, type QuestView, type UnlockProgressView } from '@/sim/facility';
import { PanelLayout } from '../common/PanelLayout';
import { usePanelGame, safe, useIsPhone, useMedia } from '../common/hooks';
import { act } from '../common/act';
import { Chip, Seg, EmptyState, SectionHead, Bar, Callout } from '../common/parts';
import { Requirements, RuleRequirements, ruleParts } from '../common/Requirements';
import { NamedIcon } from '../common/icons';
import { formatSpan, plural } from '../common/format';
import './research.css'; // lane:w2-ui
import { useNavTab } from '@/ui/nav/router'; // lane:ui-shell (chunk 1)
import { LockedButton } from '../common/UnlockHelp'; // chunk 19 (QOL-006)
import { glow } from '@/ui/common/glow'; // chunk 19 (QOL-004, QOL-006)
import { SearchField } from '../common/SearchField'; // chunk 19 (QOL-003)
import { matches } from '../common/match'; // chunk 19 (QOL-003)
import { FINE_POINTER, currentCoachStep } from '@/ui/tutorial/guideText'; // audit 2026-11-17 (A13)
import { listSpecies } from '@/data/species'; // Audit 2026-11-17 (G5)
import { UNLOCK_RULE_BY_KEY } from '@/data/unlocks'; // Audit 2026-11-17 (G5)
import { isUnlocked, tankTierFor, tankKeyFor } from '@/sim/facility'; // Audit 2026-11-17 (G5)
import { requiredUnlocks } from '@/sim/economy'; // Audit 2026-11-17 (G5)
import { sfx } from '@/audio/sfx'; // chunk 22 (S-6)

type Tab = 'research' | 'unlocks' | 'quests' | 'achievements';
const RESEARCH_TABS: readonly Tab[] = ['research', 'unlocks', 'quests', 'achievements'];

const TRACK_LABEL: Record<MasteryTrack, string> = { husbandry: 'Husbandry', breeding: 'Breeding', aquascaping: 'Aquascaping', marine: 'Marine', business: 'Business', exhibition: 'Exhibition' };
/** Audit 2026-11-17 (G10): what earns each track's points (src/sim: COUNTER_EFFECTS, the daily sample, sales, visitors, shows). */
export const TRACK_HELP: Record<MasteryTrack, string> = {
  husbandry: 'Feeding, water changes, cleaning and healthy tanks.',
  breeding: 'Spawns and raising young.',
  aquascaping: 'Placing decor and keeping beautiful tanks.',
  marine: 'Caring for marine and reef tanks.',
  business: 'Sales and claiming quests.',
  exhibition: 'Visitors, friends’ visits and shows.',
};
const BRANCH_LABEL: Record<string, string> = { gear: 'Life support', freshwater: 'Freshwater', breeding: 'Breeding', marine: 'Marine', exhibition: 'Exhibition', facility: 'Facility' }; // facility: lane:automation (chunk 5, DESIGN-S3D §8.8)

export function ResearchPanel() {
  const g = usePanelGame(900);
  const target = useUI((s) => s.panelTarget);
  const [tab, setTab] = useState<Tab>('research');
  const [unlockQ, setUnlockQ] = useState(''); // chunk 19 (QOL-003, QOL-004): the unlock map's search, set by a link
  // audit B11: a project asked for by name starts the Research tab afresh, so its search or status filter can't hide it
  const [asked, setAsked] = useState(0);
  const phone = useIsPhone(); // lane:qa-final
  useNavTab('research', tab); // lane:ui-shell (chunk 1)
  useEffect(() => {
    if (target?.startsWith('tab:')) {
      setTab(RESEARCH_TABS.includes(target.slice(4) as Tab) ? (target.slice(4) as Tab) : 'research');
      useUI.getState().set({ panelTarget: null });
    } else if (target?.startsWith('unlock:')) {
      // chunk 19 (QOL-004) — an unlock asked for by name: the map, searched for it
      const key = target.slice(7);
      setTab('unlocks');
      setUnlockQ(safe(() => unlockLabel(key), UNLOCK_KEYS[key as keyof typeof UNLOCK_KEYS] ?? key));
      useUI.getState().set({ panelTarget: null });
    } else if (target?.startsWith('research:')) {
      // chunk 19 (QOL-004, QOL-006) — a project asked for by name ("Open in Research", Find anything): its card glows
      setTab('research');
      setAsked((n) => n + 1);
      glow(`[data-testid="research-${CSS.escape(target.slice(9))}"]`);
      useUI.getState().set({ panelTarget: null });
    }
  }, [target]);

  const quests = useMemo(() => (g ? safe<QuestView[]>(() => activeQuests(g), []) : []), [g]);
  if (!g) return null;
  const claimable = quests.filter((q) => q.status === 'complete').length;
  const done = g.progress.research.completed.length;

  return (
    <PanelLayout
      title="Research & Unlocks"
      icon={<FlaskConical size={20} />}
      subtitle={`Reputation ${Math.floor(g.progress.reputation)} · ${plural(done, 'project')} complete · ${plural(g.progress.unlocked.length, 'unlock')}`}
      scrollKey={tab}
      toolbar={
        // lane:qa-final — four tabs with icons clipped "Achievements" in the 1280 side sheet: compact tabs like Build,
        // icons dropped on phones
        <Seg<Tab>
          label="Research section"
          tabs
          value={tab}
          onChange={setTab}
          size="sm"
          className="pn-seg--tight"
          testIdPrefix="research-tab-"
          items={[
            { id: 'research', label: <>{!phone && <FlaskConical size={14} />} Research</> },
            { id: 'unlocks', label: <>{!phone && <MapIcon size={14} />} Unlock map</> },
            { id: 'quests', label: <>{!phone && <ScrollText size={14} />} Quests {claimable > 0 && <span className="pn-seg__count pn-seg__count--hot">{claimable}</span>}</> },
            { id: 'achievements', label: <>{!phone && <Trophy size={14} />} Achievements</> },
          ]}
        />
      }
    >
      {tab === 'research' && <ResearchTab key={asked} g={g} />}
      {tab === 'unlocks' && <UnlocksTab g={g} q={unlockQ} setQ={setUnlockQ} />}
      {tab === 'quests' && <QuestsTab g={g} quests={quests} />}
      {tab === 'achievements' && <AchievementsTab g={g} />}
    </PanelLayout>
  );
}

function StandingCard({ g }: { g: GameState }) {
  const rep = g.progress.reputation;
  return (
    <div className="pn-card pn-standing">
      <div className="pn-standing__rep">
        <div className="pn-row pn-row--between">
          <span className="pn-tiny pn-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.09em', fontWeight: 650 }}>
            Reputation
          </span>
          <span className="pn-num-t">
            <b style={{ fontSize: 20 }}>{Math.floor(rep)}</b>
            <span className="pn-muted"> / 1,000</span>
          </span>
        </div>
        <Bar value={rep / 10} tone="gold" label="Reputation" />
        {/* Audit 2026-11-17 (G6): what reputation opens and what moves it (most changes are silent) */}
        <details className="pn-standing__help" data-testid="research-reputation-help">
          <summary className="pn-small">How reputation grows</summary>
          <p className="pn-small pn-muted" style={{ margin: '6px 0' }}>
            Reputation grows when your tanks stay healthy, friends and visitors enjoy them, you raise young, sell animals, do well at shows and finish research or quests. It drops when an animal dies, a buyer is unhappy or visitors leave disappointed. It opens bigger tanks, new animals and bigger venues.
          </p>
          <Button size="sm" variant="ghost" onClick={() => useUI.getState().set({ panelTarget: 'tab:unlocks' })} data-testid="research-reputation-next">
            See what’s next
          </Button>
        </details>
      </div>
      <div className="pn-mastery">
        {(Object.keys(TRACK_LABEL) as MasteryTrack[]).map((t) => {
          const xp = g.progress.mastery[t] ?? 0;
          const lvl = safe(() => masteryLevel(xp), Math.floor(Math.sqrt(xp / 25)));
          const lo = 25 * lvl * lvl;
          const hi = 25 * (lvl + 1) * (lvl + 1);
          return (
            <div key={t} className="pn-mastery__row">
              <div className="pn-metric__row">
                <span>{TRACK_LABEL[t]}</span>
                {/* Audit 2026-11-17 (G10): the points requirements ask for, beside the level */}
                <span className="pn-metric__val">Lv {lvl} · {Math.floor(xp).toLocaleString('en-US')} points</span>
              </div>
              <Bar value={((xp - lo) / Math.max(1, hi - lo)) * 100} tone="aqua" label={`${TRACK_LABEL[t]} mastery`} thin />
              <span className="pn-tiny pn-muted">{TRACK_HELP[t]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type StatusFilter = 'all' | 'available' | 'active' | 'locked' | 'done';
const STATUS_CHIPS: [StatusFilter, string][] = [
  ['all', 'Everything'],
  ['available', 'Can start'],
  ['active', 'In progress'],
  ['locked', 'Locked'],
  ['done', 'Done'],
];

function ResearchTab({ g }: { g: GameState }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const list = useMemo(() => safe<ResearchView[]>(() => researchList(g), []), [g]);
  const active = list.find((r) => r.status === 'active');
  const branches = [...new Set(RESEARCH.map((r) => r.branch))];
  // chunk 19 (ADR-0055 decision 3, QOL-003) — search the projects (name, what they teach, what they unlock) and by status
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const shown = list.filter((r) => (status === 'all' || r.status === status) && matches(q, r.def.name, r.def.blurb, BRANCH_LABEL[r.def.branch], ...r.def.grants.map(grantLabel)));
  const narrowed = !!q.trim() || status !== 'all';
  const canStart = list.some((r) => r.status === 'available');
  return (
    <div className="pn-stack pn-stack--lg">
      <StandingCard g={g} />
      {active ? (
        <div className="pn-card pn-activeresearch">
          <div className="pn-row pn-gap-3">
            <span className="pn-research__icon is-active">
              <NamedIcon name={active.def.icon} size={20} />
            </span>
            <div className="pn-grow">
              <div className="pn-tiny pn-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.09em', fontWeight: 650 }}>
                Studying now
              </div>
              <div className="pn-card__title">{active.def.name}</div>
            </div>
            <div className="pn-col pn-gap-1" style={{ alignItems: 'flex-end' }}>
              <b className="pn-num-t">{Math.round(active.progress * 100)}%</b>
              <span className="pn-tiny pn-muted">
                <Clock size={11} style={{ verticalAlign: '-1px' }} /> {formatSpan(active.hoursLeft)} left
              </span>
            </div>
          </div>
          <Bar value={active.progress * 100} tone="aqua" label="Research progress" />
          <div className="pn-row pn-gap-2 pn-row--wrap">
            <span className="pn-small pn-muted pn-grow">Unlocks: {(active.grantsNew?.length ? active.grantsNew : active.def.grants).map(grantLabel).join(' · ')}</span>
            <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>
              <X size={14} /> Stop
            </Button>
          </div>
        </div>
      ) : (
        <Callout
          tone="info"
          icon={<FlaskConical size={16} />}
          action={
            // chunk 22 (S-8): on a phone the reputation card and six mastery rows fill the first screen; this goes
            // straight to the projects that can start (the "Can start" filter), without reordering the page
            canStart ? (
              <Button
                size="sm"
                data-testid="research-show-startable"
                onClick={() => {
                  setQ('');
                  setStatus('available');
                  glow('[data-testid="research-status-available"]', { block: 'start' });
                }}
              >
                See what you can start
              </Button>
            ) : undefined
          }
        >
          No project running. Pick one below — study continues while you care for your tanks.
        </Callout>
      )}
      <div className="pn-findbar">
        <SearchField value={q} onChange={setQ} placeholder="Search research" label="Search research by name or what it unlocks" testId="research-search" />
        {narrowed && <span className="pn-findbar__count" data-testid="research-count">{shown.length} of {list.length}</span>}
      </div>
      <div className="pn-chips">
        {STATUS_CHIPS.map(([id, label]) => (
          <Chip key={id} onClick={() => setStatus(id)} pressed={status === id} testId={`research-status-${id}`}>
            {label}
          </Chip>
        ))}
      </div>
      {shown.length === 0 && (
        <EmptyState icon={<FlaskConical size={24} />} title="Nothing matches" action={<Button onClick={() => { setQ(''); setStatus('all'); }} data-testid="research-clear">Clear filters</Button>}>
          Try other words, or another status.
        </EmptyState>
      )}
      {branches.map((b) => {
        const inBranch = shown.filter((r) => r.def.branch === b);
        if (!inBranch.length) return null;
        return (
          <section key={b}>
            <SectionHead title={BRANCH_LABEL[b] ?? b} />
            <div className="pn-col pn-gap-2">
              {inBranch.map((r) => (
                <ResearchCard key={r.def.id} g={g} r={r} busy={!!active} />
              ))}
            </div>
          </section>
        );
      })}
      <Modal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Stop this research?"
        actions={
          <>
            <Button onClick={() => setConfirmCancel(false)}>Keep studying</Button>
            <Button variant="danger" onClick={() => { act({ k: 'cancelResearch' }, { sound: 'close', kind: 'info' }); setConfirmCancel(false); }}>
              Stop research
            </Button>
          </>
        }
      >
        <p className="pn-p">
          Progress on {active?.def.name} will be lost. Half of what you paid ({formatMoney(cancelRefund(g, active?.def.cost ?? 0))}) comes back; the rest doesn’t.
        </p>
      </Modal>
    </div>
  );
}

/** Mirrors cancelResearch: half of what was paid (the list price for saves from before the paid amount was recorded). */
function cancelRefund(g: GameState, listCost: number): number {
  const paid = g.progress.counters['_research_paid'];
  return Math.round((typeof paid === 'number' && Number.isFinite(paid) && paid >= 0 ? paid : listCost) / 2);
}

const grantLabel = (k: string): string => safe(() => unlockLabel(k), UNLOCK_KEYS[k as keyof typeof UNLOCK_KEYS] ?? k);
/** chunk 6 (DES-011, desk-research.png): what an unlock also does elsewhere, as a chip beside its own. */
const GRANT_EFFECTS: Record<string, string> = { genetics_lab: 'Shop: hidden carriers in Rare genes' };

/**
 * Audit 2026-11-17 (G5) — the animals a project opens that the shop still holds back for a bigger tank (ADR-0053
 * decision 4), as one line for its card (null: none wait). "Opens" means every other key the animal needs is granted
 * by the project or already unlocked, so koi count for Big-water Freshwater only once Cool-water Systems is in hand.
 */
export function researchTankLine(g: GameState, d: ResearchView['def']): string | null {
  const grants = new Set<string>(d.grants);
  const opened = listSpecies((sp) => {
    const tk = tankKeyFor(sp);
    const own = requiredUnlocks(sp).filter((k) => k !== tk);
    return own.some((k) => grants.has(k)) && own.every((k) => grants.has(k) || isUnlocked(g, k));
  });
  const waiting = opened.map((sp) => tankTierFor(sp)).filter((t): t is TankTier => !!t?.unlock && !isUnlocked(g, t.unlock));
  if (!waiting.length) return null;
  waiting.sort((a, b) => a.gallons - b.gallons);
  const first = waiting[0];
  const hint = (first.unlock && UNLOCK_RULE_BY_KEY[first.unlock]?.hint) || '';
  const route = hint ? ` (${hint.charAt(0).toLowerCase()}${hint.slice(1).replace(/\.$/, '')})` : '';
  const larger = waiting.some((t) => t.gallons > first.gallons) ? ' and larger' : '';
  return `${waiting.length < opened.length ? 'Some of its animals' : 'Its animals'} also need a bigger tank: the ${first.name}${route}${larger}.`;
}

/** Audit 2026-11-17 (G4): the unlocks a research project needs, each explained in its "How to unlock" box. */
export const researchLockKeys = (d: ResearchView['def']): string[] => d.requires.flatMap((c) => (c.type === 'unlocked' ? [c.key] : []));

function ResearchCard({ g, r, busy }: { g: GameState; r: ResearchView; busy: boolean }) {
  const d = r.def;
  const status = r.status;
  // lane:automation (chunk 5, INTAKE C-40) — Available shows its requirements too, ticked
  const reqs = status === 'locked' || status === 'available' ? d.requires.map((c) => safe(() => evalCond(g, c, {}), { met: false, current: 0, target: 1, label: c.type })) : [];
  const owned = !!r.alreadyOwned;
  const fresh = r.grantsNew ?? d.grants;
  const cost = typeof r.cost === 'number' ? r.cost : d.cost;
  const tankLine = safe(() => researchTankLine(g, d), null); // Audit 2026-11-17 (G5)
  return (
    <div className={clsx('pn-research', `is-${status}`)} data-testid={`research-${d.id}`} /* lane:w2-ui */>
      <span className={clsx('pn-research__icon', status === 'done' && 'is-done')}>{status === 'done' ? <Check size={18} /> : <NamedIcon name={d.icon} size={18} />}</span>
      <div className="pn-grow pn-col" style={{ gap: 6 }}>
        <div className="pn-row pn-gap-2 pn-row--wrap">
          <b className="pn-research__name">{d.name}</b>
          {d.branch === 'facility' && <Chip tone="aqua">New</Chip> /* chunk 6 (DES-013, §8.8): the Facility projects are new in 0.5 */}
          {status === 'done' && (owned ? <Chip tone="good" title="You already unlocked everything this project teaches by playing — no need to study it.">Learned through play</Chip> : <Chip tone="good">Complete</Chip>)}
          {status === 'active' && <Chip tone="aqua">In progress</Chip>}
        </div>
        <div className="pn-small pn-dim">{d.blurb}</div>
        {tankLine && <div className="pn-small pn-muted" data-testid={`research-tankwait-${d.id}`}>{tankLine}</div> /* Audit 2026-11-17 (G5) */}
        <div className="pn-chips">
          {/* only what the project would still add counts as an unlock; the rest you already have */}
          {(status === 'done' ? d.grants : fresh).flatMap((k) =>
            [grantLabel(k), ...(GRANT_EFFECTS[k] ? [GRANT_EFFECTS[k]] : [])].map((text, i) => (
              <Chip key={`${k}:${i}`} tone={status === 'done' ? 'good' : 'violet'} icon={status === 'done' ? <Check size={10} /> : <Sparkles size={10} />}>
                {text}
              </Chip>
            )),
          )}
          {status !== 'done' &&
            d.grants
              .filter((k) => !fresh.includes(k))
              .map((k) => (
                <Chip key={k} icon={<Check size={10} />} title="You already have this">
                  {grantLabel(k)} · owned
                </Chip>
              ))}
        </div>
        {(status === 'locked' || status === 'available') && reqs.length > 0 && <Requirements items={reqs} compact />}
      </div>
      <div className="pn-research__side">
        {status === 'done' && owned && <span className="pn-tiny pn-muted pn-research__owned">No study needed</span>}
        {status !== 'done' && (
          <>
            <span className="pn-row pn-gap-1 pn-small" title={cost < d.cost ? `List price ${formatMoney(d.cost)} — you already have part of what it teaches, so it costs less` : undefined}>
              <Coins size={13} className="pn-gold" aria-hidden />
              {cost < d.cost && (
                <s className="pn-tiny pn-muted" aria-label={`was ${formatMoney(d.cost)}`}>
                  {formatMoney(d.cost)}
                </s>
              )}
              <Money value={cost} />
            </span>
            <span className="pn-tiny pn-muted">
              <Clock size={11} style={{ verticalAlign: '-1px' }} /> {formatSpan(d.hours)}
            </span>
          </>
        )}
        {status === 'available' && (
          <Button
            size="sm"
            variant="primary"
            disabled={busy || !r.affordable}
            silent
            data-testid={`research-start-${d.id}`}
            // lane:guide — a disabled Start says why
            title={busy ? 'Only one project runs at a time. Finish or stop the current one first.' : !r.affordable ? `You need ${formatMoney(Math.max(0, cost - g.finance.money))} more to start this.` : undefined}
            onClick={() => act({ k: 'startResearch', project: d.id }, { sound: 'confirm' })}
          >
            {busy ? 'One at a time' : !r.affordable ? `Need ${formatMoney(Math.ceil(cost - g.finance.money - 1e-6))} more` : 'Start'}
          </Button>
        )}
        {status === 'locked' && (
          // chunk 19 (ADR-0055 decision 5, QOL-006) — what it still needs, with progress and the way there
          // Audit 2026-11-17 (G4): each unlock it needs also gets its own route (hint, progress, the research that grants it)
          <LockedButton title={d.name} conds={d.requires} keys={researchLockKeys(d)} testId={`research-locked-${d.id}`} />
        )}
      </div>
    </div>
  );
}

// Audit 2026-11-17 (G2): every unlock key lands in exactly one group (tests/sim/audit-g-building.test.ts); sharks and
// rays and the three Facility-research rooms were in none, so the map hid them
export const GROUPS: { id: string; label: string; test: (k: string) => boolean }[] = [
  { id: 'livestock', label: 'Livestock', test: (k) => k.startsWith('fw_') || k.startsWith('marine_') || k === 'reef' || k === 'predators' || k === 'brackish' || k === 'elasmobranchs' },
  { id: 'tanks', label: 'Tanks', test: (k) => k.startsWith('tank_') && k !== 'tank_auctions' },
  { id: 'gear', label: 'Equipment', test: (k) => k.startsWith('gear_') },
  { id: 'facility', label: 'Venue & features', test: (k) => k.startsWith('facility_') || k.startsWith('shows') || ['market_listings', 'tank_auctions', 'visitors', 'signage', 'nursery', 'genetics_lab', 'photo_contests', 'party_mode', 'staff', 'water_room', 'live_food_room', 'operations_desk'].includes(k) },
  { id: 'decor', label: 'Decor & corals', test: (k) => k.startsWith('decor_') },
];

export function UnlocksTab({ g, q, setQ }: { g: GameState; q: string; setQ: (v: string) => void }) {
  const locked = useMemo(() => safe<UnlockProgressView[]>(() => unlockProgress(g), []), [g]);
  const byKey = new Map(locked.map((u) => [u.key, u]));
  const keys = Object.keys(UNLOCK_KEYS);
  // chunk 19 (ADR-0055 decision 3, QOL-003) — the unlock map searched by name and route
  const labelOf = (k: string) => safe(() => unlockLabel(k), UNLOCK_KEYS[k as keyof typeof UNLOCK_KEYS]);
  const hit = (k: string) => matches(q, labelOf(k), byKey.get(k)?.hint, ...(byKey.get(k)?.viaResearch ?? []).map((r) => r.name));
  const unlockedCount = keys.filter((k) => g.progress.unlocked.includes(k)).length;
  const next = locked.filter((u) => u.progress > 0).slice(0, 3);
  return (
    <div className="pn-stack pn-stack--lg">
      <div className="pn-card pn-unlocksummary">
        <div className="pn-row pn-row--between">
          <span className="pn-card__title">
            {unlockedCount} of {keys.length} unlocked
          </span>
          <Chip tone="gold" icon={<Star size={11} />}>
            Reputation {Math.floor(g.progress.reputation)}
          </Chip>
        </div>
        <Bar value={(unlockedCount / keys.length) * 100} tone="gold" label="Unlock progress" />
        {next.length > 0 && (
          <div className="pn-small pn-muted">
            Closest next: {next.map((u) => u.label).join(' · ')}
          </div>
        )}
      </div>
      <SearchField value={q} onChange={setQ} placeholder="Search unlocks" label="Search the unlock map" testId="unlocks-search" />
      {/* Audit 2026-11-17 (G2): a search that hides every group says so, as the Research tab does */}
      {!!q.trim() && !keys.some((k) => GROUPS.some((grp) => grp.test(k)) && hit(k)) && (
        <EmptyState icon={<MapIcon size={24} />} title="Nothing matches" action={<Button onClick={() => setQ('')} data-testid="unlocks-clear">Clear filters</Button>}>
          Try other words.
        </EmptyState>
      )}
      {GROUPS.map((grp) => {
        const gk = keys.filter((k) => grp.test(k) && hit(k));
        if (q.trim() && !gk.length) return null;
        const open = gk.filter((k) => g.progress.unlocked.includes(k));
        const closed = gk.filter((k) => !g.progress.unlocked.includes(k)).sort((a, b) => (byKey.get(b)?.progress ?? 0) - (byKey.get(a)?.progress ?? 0));
        return (
          <section key={grp.id}>
            <SectionHead title={`${grp.label} · ${open.length}/${gk.length}`} />
            {open.length > 0 && (
              <div className="pn-chips" style={{ marginBottom: 10 }}>
                {open.map((k) => (
                  <Chip key={k} tone="good" icon={<CircleCheck size={11} />}>
                    {safe(() => unlockLabel(k), UNLOCK_KEYS[k as keyof typeof UNLOCK_KEYS])}
                  </Chip>
                ))}
              </div>
            )}
            <div className="pn-col pn-gap-2">
              {closed.map((k) => {
                const u = byKey.get(k);
                // Audit 2026-11-17 (G11): "any of" rows split, each alternative with its progress, as the lock box does;
                // a project offered as a route isn't also listed as a requirement
                const routes = (u?.viaResearch ?? []).map((r) => r.id);
                const parts = UNLOCK_RULE_BY_KEY[k] ? safe(() => ruleParts(g, UNLOCK_RULE_BY_KEY[k].when, routes), null) : null;
                return (
                  <details key={k} className="pn-unlock">
                    <summary>
                      <Lock size={13} className="pn-muted" aria-hidden />
                      <span className="pn-grow">{u?.label ?? UNLOCK_KEYS[k as keyof typeof UNLOCK_KEYS]}</span>
                      <span className="pn-unlock__pct">{u?.guide ? 'Guide' : `${Math.round((u?.progress ?? 0) * 100)}%`}</span>
                    </summary>
                    <div className="pn-unlock__body">
                      <div className="pn-small pn-dim">{u?.hint}</div>
                      {/* Audit 2026-11-17 (G1, F8): while the guide holds it, the row is the guide's step (in u.hint and
                          u.requirements), not the play rule's rows, which would read as already earned */}
                      {u?.heldBy ? <Requirements items={u.requirements} /> : parts ? <RuleRequirements g={g} conds={UNLOCK_RULE_BY_KEY[k].when} routes={routes} /> : u && u.requirements.length > 0 && <Requirements items={u.requirements} />}
                      {u && u.viaResearch.length > 0 && (
                        <div className="pn-small pn-muted">
                          <FlaskConical size={12} style={{ verticalAlign: '-2px' }} /> {parts && !parts.requirements.length && !parts.either.length ? 'Research' : 'Or research'}: {u.viaResearch.map((r) => r.name).join(', ')}
                        </div>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function RewardChips({ r }: { r: Reward }) {
  return (
    <div className="pn-chips">
      {r.money ? <Chip tone="gold" icon={<Coins size={11} />}>{formatMoney(r.money)}</Chip> : null}
      {r.reputation ? <Chip tone="gold" icon={<Star size={11} />}>+{r.reputation} reputation</Chip> : null}
      {r.mastery ? <Chip tone="aqua">+{r.mastery.xp} {TRACK_LABEL[r.mastery.track].toLowerCase()} XP</Chip> : null}
      {r.unlocks?.map((k) => (
        <Chip key={k} tone="violet" icon={<Sparkles size={10} />}>
          {safe(() => unlockLabel(k), UNLOCK_KEYS[k])}
        </Chip>
      ))}
      {r.foods && Object.keys(r.foods).length > 0 ? <Chip>Food bundle</Chip> : null}
    </div>
  );
}

/**
 * Audit B2 (the part that needs no decision) — finished quests keep their board slot until claimed, so a board full of
 * them draws no new quest: say so where the rewards are. (exported for tests)
 */
export const boardFullOfRewards = (quests: readonly QuestView[]): boolean => quests.filter((q) => q.status === 'complete' && !q.isTutorial).length >= QUEST_BOARD_SIZE;

/**
 * chunk 22 (S-6) — claim several finished quests: the same claimQuest command once per quest, in order, through the
 * same `act`. Each claim is quiet (a failure still says why), and one celebration sums them up when the last result is
 * in, rather than nine toasts and nine fanfares. One success alone keeps its own words.
 */
// Review (chunk 22): in a shared shop the results come back with the next step, and the button stays up until then: a
// second tap would send every claim again (each answered "Already claimed."). One round at a time.
// chunk 23 (B-234 o): the round ends when every claim has been answered, not after 5 s whatever came back (a slow step
// let a second tap through). Every command is answered (src/ui/shared/dispatch.ts: by its step, a refusal, a dropped
// connection, a fresh snapshot or leaving the shop), so CLAIM_ALL_NET is only a last resort against a lost answer.
export const CLAIM_ALL_NET_MS = 60_000;
let claimingAll = false;
/** The round under way (a late answer to a round the net already ended frees nothing). */
let claimRound = 0;
/** Is a "Claim all" round waiting for its answers? (tests) */
export const claimAllBusy = (): boolean => claimingAll;
export function claimAll(ids: readonly string[], send: typeof act = act): void {
  if (claimingAll || ids.length === 0) return;
  claimingAll = true;
  const round = ++claimRound;
  const net = window.setTimeout(() => { if (round === claimRound) claimingAll = false; }, CLAIM_ALL_NET_MS);
  let settled = 0;
  const got: string[] = [];
  const done = () => {
    if (++settled < ids.length) return;
    if (round === claimRound) claimingAll = false;
    window.clearTimeout(net);
    if (got.length === 0) return;
    sfx('celebrate');
    if (got.length === 1) useUI.getState().toast(got[0], 'celebrate');
    else
      useUI.getState().toast(`${got.length} rewards claimed`, 'celebrate', {
        detail: got.map((m) => m.replace(/^Reward:\s*/, '')).filter(Boolean).join(' · ') || undefined,
      });
  };
  for (const id of ids)
    send({ k: 'claimQuest', quest: id }, {
      sound: null,
      quiet: true,
      after: (r) => {
        if (r?.ok) got.push(r.message || 'Quest claimed.');
        done();
      },
    });
}

function QuestsTab({ g, quests }: { g: GameState; quests: QuestView[] }) {
  const tut = safe(() => currentTutorialStep(g), null);
  // audit 2026-11-17 (A13) — the step in the guide card's own words: the player's temperature unit, "Click" for a mouse
  const fine = useMedia(FINE_POINTER);
  const words = tut ? safe(() => currentCoachStep(g, fine), null) : null;
  const sorted = [...quests].sort((a, b) => Number(b.status === 'complete') - Number(a.status === 'complete'));
  const complete = sorted.filter((q) => q.status === 'complete');
  return (
    <div className="pn-stack pn-stack--lg">
      {/* chunk 22 (S-6): nine finished quests were nine taps: one button claims them all, in the list's order */}
      {complete.length >= 2 && (
        <div className="pn-row" style={{ justifyContent: 'flex-end' }}>
          <Button variant="primary" silent data-testid="quests-claim-all" onClick={() => claimAll(complete.map((q) => q.id))}>
            <Gift size={15} /> Claim all ({complete.length})
          </Button>
        </div>
      )}
      {tut && (
        <div className="pn-card pn-quest pn-quest--tutorial">
          <span className="pn-quest__icon">
            <GraduationCap size={18} />
          </span>
          <div className="pn-grow pn-col" style={{ gap: 6 }}>
            <div className="pn-tiny pn-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.09em', fontWeight: 650 }}>
              Guide · step {tut.index + 1} of {tut.total}
            </div>
            <b className="pn-quest__title">{words?.title ?? tut.title}</b>
            <div className="pn-small pn-dim">{words?.body ?? tut.body}</div>
            <Bar value={(tut.index / Math.max(1, tut.total)) * 100} tone="aqua" label="Guide progress" thin />
          </div>
        </div>
      )}
      {boardFullOfRewards(quests) && (
        <Callout tone="gold" icon={<Gift size={15} />}>
          <span data-testid="quests-board-full">Claim a reward to get new quests.</span>
        </Callout>
      )}
      {sorted.length === 0 ? (
        <EmptyState icon={<ScrollText size={24} />} title="The quest board is quiet">
          {tut ? 'Finish the guide to open the quest board.' : 'New quests appear as you grow — check back soon.'}
        </EmptyState>
      ) : (
        <div className="pn-col pn-gap-3">
          {sorted.map((q) => (
            <div key={q.id} className={clsx('pn-card pn-quest', q.status === 'complete' && 'is-complete')}>
              <span className="pn-quest__icon">
                <NamedIcon name={q.icon} size={18} />
              </span>
              <div className="pn-grow pn-col" style={{ gap: 6 }}>
                <div className="pn-row pn-gap-2 pn-row--wrap">
                  <b className="pn-quest__title">{q.title}</b>
                  {q.status === 'complete' && (
                    <Chip tone="gold" icon={<Check size={11} />}>
                      Complete
                    </Chip>
                  )}
                </div>
                <div className="pn-small pn-dim">{q.body}</div>
                {/* one bar per part for compound goals (below); a single overall bar otherwise */}
                {q.status !== 'complete' && !(q.steps && q.steps.length > 1) && (
                  <div className="pn-row pn-gap-2">
                    <div className="pn-grow">
                      <Bar value={Math.min(1, q.target > 1 ? q.current / q.target : q.progress) * 100} tone="aqua" label={`${q.title} progress`} />
                    </div>
                    {q.target > 1 && (
                      <span className="pn-tiny pn-muted pn-num-t">
                        {Math.floor(q.current)}/{q.target}
                      </span>
                    )}
                  </div>
                )}
                {/* compound goals: what exactly is still missing, and where */}
                {q.status !== 'complete' && q.detail && <div className="pn-small pn-quest__detail">{q.detail}</div>}
                {q.status !== 'complete' && q.steps && q.steps.length > 1 && (
                  <ul className="pn-quest__steps">
                    {q.steps.map((st) => (
                      <li key={st.label} className={clsx('pn-quest__step', st.met && 'is-met')}>
                        <span className="pn-quest__steplabel">
                          {st.met ? <Check size={12} aria-label="Done" /> : <span className="pn-quest__stepdot" aria-hidden />}
                          {st.label}
                        </span>
                        <Bar value={Math.min(1, st.target > 0 ? st.current / st.target : st.met ? 1 : 0) * 100} tone={st.met ? 'good' : 'aqua'} label={`${st.label} progress`} thin />
                        <span className="pn-tiny pn-muted pn-num-t">
                          {Math.floor(st.current)}/{st.target}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {q.status !== 'complete' && q.tankId && g.tanks[q.tankId] && (
                  <div>
                    <Button size="sm" variant="ghost" onClick={() => useUI.getState().set({ focusedTankId: q.tankId!, view: 'tank', panel: null, panelTarget: null })}>
                      <MapPin size={13} /> Go to {g.tanks[q.tankId].name}
                    </Button>
                  </div>
                )}
                <RewardChips r={q.reward} />
              </div>
              {q.status === 'complete' && (
                <Button variant="primary" silent onClick={() => act({ k: 'claimQuest', quest: q.id }, { sound: 'celebrate', kind: 'celebrate' })}>
                  <Gift size={15} /> Claim
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AchievementsTab({ g }: { g: GameState }) {
  const earned = new Set(g.progress.achievements);
  const list = [...ACHIEVEMENTS].sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id)));
  return (
    <div className="pn-stack">
      <div className="pn-small pn-muted">
        {earned.size} of {ACHIEVEMENTS.length} earned
      </div>
      <div className="pn-achgrid">
        {list.map((a) => {
          const has = earned.has(a.id);
          const st = has ? null : safe(() => evalCond(g, a.cond, {}), null);
          return (
            <div key={a.id} className={clsx('pn-ach', `pn-ach--${a.tier}`, has ? 'is-earned' : 'is-locked')}>
              <span className="pn-ach__medal">
                <NamedIcon name={a.icon} size={20} />
              </span>
              <b className="pn-ach__title">{a.title}</b>
              <span className="pn-tiny pn-muted">{a.description}</span>
              {has ? (
                <span className="pn-tiny pn-ach__state">
                  <Check size={11} /> Earned
                </span>
              ) : st && st.target > 1 ? (
                <div style={{ width: '100%' }}>
                  <Bar value={(Math.min(st.current, st.target) / st.target) * 100} tone="gold" label={a.title} thin />
                  <span className="pn-tiny pn-muted pn-num-t">
                    {Math.min(st.current, st.target).toLocaleString('en-US')}/{st.target.toLocaleString('en-US')}
                  </span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
