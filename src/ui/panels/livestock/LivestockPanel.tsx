/**
 * Livestock panel — every animal with filters/sorting, portraits, personality, health, value, tank, listed badge;
 * eggs & fry with stage + ETA and move-to-nursery; bulk list / quick sell. OWNER: lane "ui-panels".
 */
import { useGame } from '@/state/game'; // chunk 11: switches read the live game
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import clsx from 'clsx';
import { SlidersHorizontal, Fish, Search, Star, Tag, Egg, HandCoins, Heart, Mars, Venus, CircleDashed, ArrowRightLeft, Sparkles, X, Baby, HeartPulse, Check, Utensils } from 'lucide-react';
import type { Creature, GameState } from '@/types';
import { Button, Money, Modal, formatMoney } from '@/ui/kit';
import { useUI } from '@/state/ui';
import { quickSellQuote, saleWarnings } from '@/sim/economy';
import { breedingStatus, isPrismatic } from '@/sim/life';
import { PrismaticBadge } from '@/ui/common/Prismatic'; // lane:genetics
import { isCarried, youngLabel } from '@/sim/life/breeding/clutch'; // Audit 2026-11-17 (J16 review): youngLabel
import { youngSingular } from '@/sim/life/breeding/common'; // Audit 2026-11-17 (J16 review)
import { moduleFor } from '@/sim/life/breeding/registry'; // Audit 2026-11-17 (J16 review)
import { clutchStatus } from '@/sim/life/breeding'; // audit E2
import { useShell } from '../../common/shellStore';
import { PanelLayout, useSheet } from '../common/PanelLayout';
import { usePanelGame, safe } from '../common/hooks';
import { useTempText } from '../common/hooks'; // Audit 2026-11-17 (D8)
import { act, edit } from '../common/act';
import { Chip, Seg, Select, EmptyState, Bar, Checkbox, Callout, SectionHead, KV, LoadMore, usePaged } from '../common/parts';
import { CreaturePortrait, CreatureGlyph } from '../common/Portrait';
import { OffspringOdds } from '../common/Offspring';
import { orderedTanks, ownedCreatures, valueOf, isListed, speciesOf, creatureCondition, conditionWord, ageDaysOf, formatAge, wellbeing, morphName } from '../common/derive';
import { PERSONALITY_LABEL, PERSONALITY_TONE, LIFE_STAGE_LABEL, CLUTCH_STAGE_LABEL, WATER_CLASS_WORDS /* Audit 2026-11-17 (J4) */, plural, untilTime, pct, nameList } from '../common/format';
import { SpeciesCareStrip } from '../encyclopedia/SpeciesGuide'; // lane:guide
import { go, useNavSub, useNavTab } from '@/ui/nav/router'; // lane:ui-shell (chunk 1); chunk 22: go (L-1)
import { goFix } from '@/ui/common/fixLinks'; // chunk 22 (L-3)
import { ProductionTab, productionDot } from './Production'; // lane:production (chunk 4)
import { AttnDot } from '@/ui/hud/AttnDot'; // lane:automation (chunk 5)

type Tab = 'animals' | 'young' | 'past' | 'production';
type StatusFilter = 'all' | 'attention' | 'listed' | 'favorites' | 'juveniles';
type SortKey = 'value' | 'age' | 'name' | 'health';

/**
 * chunk 22 (ADR-0058, L-2) — the Animals list as it was when an animal's card opened from it: its search, filters,
 * ticked animals, how many rows were showing and where it was scrolled. The panel closes for the card, so the next
 * Livestock panel that opens on Animals in this aquarium comes back there, once. UI only: never saved.
 * chunk 23 (B-234 o i): only on the way back from that card (`placeApplies`): it had no time limit, so a Livestock
 * opened from the dock much later came back to an old search and scroll.
 */
type AnimalsPlace = { saveId: string; q: string; tankF: string; speciesF: string; status: StatusFilter; sort: SortKey; filtersOpen: boolean; picked: string[]; shown: number; top: number; /** the animal whose card opened */ creatureId: string; /** when that card closed (performance.now()) */ closedAt: number | null };
let animalsPlace: AnimalsPlace | null = null;
let stopPlaceWatch: (() => void) | null = null;

/** chunk 23 (B-234 o i) — how soon after the card closes the list may still come back (Back opens it in the same moment). */
export const PLACE_AFTER_CARD_MS = 1500;

/** The remembered place applies while its animal's card is open, or just after it closed. (pure; exported for tests) */
export function placeApplies(p: Pick<AnimalsPlace, 'creatureId' | 'closedAt'> | null, selectedId: string | null, now: number): boolean {
  if (!p) return false;
  if (selectedId === p.creatureId) return true;
  return p.closedAt !== null && now - p.closedAt <= PLACE_AFTER_CARD_MS;
}

function forgetPlace(): void {
  stopPlaceWatch?.();
  stopPlaceWatch = null;
  animalsPlace = null;
}

/** Keep the list's place for the card it opens, noting when that card closes. */
function keepPlace(place: AnimalsPlace): void {
  forgetPlace();
  animalsPlace = place;
  stopPlaceWatch = useUI.subscribe((s, prev) => {
    if (animalsPlace && animalsPlace.closedAt === null && prev.selectedCreatureId === animalsPlace.creatureId && s.selectedCreatureId !== animalsPlace.creatureId) animalsPlace.closedAt = performance.now();
  });
}

export function LivestockPanel() {
  const g = usePanelGame(900);
  const target = useUI((s) => s.panelTarget);
  const selectedId = useUI((s) => s.selectedCreatureId);
  // (read once, as the panel mounts; a link to another tab or a filter drops it)
  const [back] = useState(() => {
    const ui = useUI.getState();
    const t = ui.panelTarget;
    return animalsPlace && animalsPlace.saveId === useGame.getState().game?.saveId && (!t || t === 'tab:animals') && placeApplies(animalsPlace, ui.selectedCreatureId, performance.now()) ? animalsPlace : null;
  });
  useEffect(() => {
    forgetPlace();
  }, []);
  const [tab, setTab] = useState<Tab>('animals');
  const [q, setQ] = useState(back?.q ?? '');
  const [tankF, setTankF] = useState<string>(back?.tankF ?? 'all');
  const [speciesF, setSpeciesF] = useState<string>(back?.speciesF ?? 'all');
  const [status, setStatus] = useState<StatusFilter>(back?.status ?? 'all');
  const [sort, setSort] = useState<SortKey>(back?.sort ?? 'value');
  const [picked, setPicked] = useState<Set<string>>(() => new Set(back?.picked));
  const [confirmSell, setConfirmSell] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(back?.filtersOpen ?? false);
  // L-2: the list's scroll comes back after PanelLayout's own (its layout effect runs first and goes to the top)
  const listRef = useRef<HTMLUListElement>(null);
  const restoreTop = useRef<number | null>(back?.top ?? null);
  useLayoutEffect(() => {
    if (!g || restoreTop.current === null) return;
    const body = listRef.current?.closest('.pn-body');
    if (body) body.scrollTop = restoreTop.current;
    restoreTop.current = null;
  });
  /** lane:production — the line on show ('new' while setting one up); null = the first line. */
  const [lineSel, setLineSel] = useState<string | null>(null);
  useNavTab('livestock', tab); // lane:ui-shell (chunk 1)
  useNavSub('livestock', tab === 'production' && lineSel ? `line:${lineSel}` : null); // lane:production (chunk 4)

  useEffect(() => {
    if (!target) return;
    // lane:ui-shell (chunk 1) — the router's explicit sections; lane:production (chunk 4) adds Production and its lines
    if (target.startsWith('tab:')) {
      setTab(target === 'tab:young' ? 'young' : target === 'tab:past' ? 'past' : target === 'tab:production' ? 'production' : 'animals');
      if (target === 'tab:production') setLineSel(null);
    } else if (target.startsWith('line:')) {
      setTab('production');
      setLineSel(target.slice(5));
    } else if (target.startsWith('tank:')) setTankF(target.slice(5));
    else if (target === 'young' || target === 'clutches') setTab('young');
    else if (target.startsWith('creature:')) useUI.getState().set({ selectedCreatureId: target.slice(9) });
    else if (target.startsWith('sell:')) {
      // lane:guide — "Sell" on a creature card before the marketplace opens: this animal, ready for the shop's quick sale
      // (audit 2026-11-17, F21: or several, comma-separated, from the listing wizard's "Quick sell")
      setTab('animals');
      setPicked(new Set(target.slice(5).split(',').filter(Boolean)));
      setConfirmSell(true);
    }
    useUI.getState().set({ panelTarget: null });
  }, [target]);

  const data = useMemo(() => {
    if (!g) return null;
    const alive = ownedCreatures(g);
    const values = new Map<string, number>();
    for (const c of alive) values.set(c.id, valueOf(g, c));
    const tanks = orderedTanks(g);
    const tankName = new Map(tanks.map((t) => [t.id, t.name]));
    const speciesIds = [...new Set(alive.map((c) => c.speciesId))];
    const clutches = Object.values(g.clutches);
    const past = Object.values(g.creatures).filter((c) => c.status === 'dead' || c.status === 'sold');
    // lane:fix-panels — residents of a tank listed as a whole aquarium are spoken for too (the sim refuses to list or
    // sell them separately), even though their own status stays 'alive'
    const listedTanks = new Set(g.market.listings.filter((l) => l.status === 'active' && l.kind === 'tank' && l.tankId).map((l) => l.tankId as string));
    const listed = new Set(alive.filter((c) => isListed(g, c.id) || (c.tankId && listedTanks.has(c.tankId))).map((c) => c.id));
    // Detailed welfare for a reasonable number of animals; very large collections use the quick summary.
    const well = new Map<string, { status: 'good' | 'watch' | 'danger'; headline: string; note?: string }>();
    for (const c of alive) {
      if (alive.length <= 160) {
        const w = wellbeing(g, c);
        well.set(c.id, { status: w.status, headline: w.headline, note: w.notes[0] });
      } else well.set(c.id, { status: creatureCondition(c), headline: conditionWord(c) });
    }
    return { alive, values, tanks, tankName, speciesIds, clutches, past, well, listed };
  }, [g]);

  const list = useMemo(() => {
    if (!g || !data) return [];
    const needle = q.trim().toLowerCase();
    let arr = data.alive.filter((c) => {
      if (tankF !== 'all' && c.tankId !== tankF) return false;
      if (speciesF !== 'all' && c.speciesId !== speciesF) return false;
      if (status === 'attention' && (data.well.get(c.id)?.status ?? creatureCondition(c)) === 'good') return false;
      if (status === 'listed' && !data.listed.has(c.id)) return false;
      if (status === 'favorites' && !c.favorite && !c.isStarter) return false;
      if (status === 'juveniles' && !(c.lifeStage === 'juvenile' || c.lifeStage === 'fry' || c.lifeStage === 'larva')) return false;
      if (needle) {
        const sp = speciesOf(c.speciesId);
        const hay = `${c.name} ${sp?.commonName ?? ''} ${c.morphName} ${c.personality.join(' ')}${isPrismatic(c) ? ' prismatic' : ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    arr = [...arr].sort((a, b) => {
      if (sort === 'value') return (data.values.get(b.id) ?? 0) - (data.values.get(a.id) ?? 0);
      if (sort === 'age') return a.bornHour - b.bornHour;
      if (sort === 'health') return a.stats.health - b.stats.health;
      return a.name.localeCompare(b.name);
    });
    return arr;
  }, [g, data, q, tankF, speciesF, status, sort]);

  if (!g || !data) return null;

  const pickedList = [...picked].map((id) => g.creatures[id]).filter((c): c is Creature => !!c && c.status === 'alive' && !data.listed.has(c.id));
  const pickedValue = pickedList.reduce((a, c) => a + (data.values.get(c.id) ?? 0), 0);
  const pickedStarter = pickedList.find((c) => c.isStarter);
  const quote = confirmSell ? safe(() => quickSellQuote(g, pickedList.map((c) => c.id)), null) : null;
  // lane:fix-panels — the sim's own sale warnings (starter, brood, bonded pair, favourite, sick) shown before the
  // instant sale too, not only in the auction wizard; `quote.warnings` when the quote has them, else the helper
  const sellWarnings: string[] = confirmSell ? (quote?.ok && quote.warnings ? quote.warnings : safe(() => saleWarnings(g, pickedList.map((c) => c.id)), [])) : [];
  const attention = data.alive.filter((c) => (data.well.get(c.id)?.status ?? creatureCondition(c)) !== 'good').length;
  const togglePick = (id: string, on: boolean) => {
    if (on && data.listed.has(id)) return; // lane:fix-panels — a listed animal can't be sold twice; its box is disabled too
    const n = new Set(picked);
    if (on) n.add(id);
    else n.delete(id);
    setPicked(n);
  };

  const listPicked = () => {
    const ids = pickedList.map((c) => c.id);
    if (!ids.length) return;
    // lane:fix-panels — the same rules the listing sim applies (one species; a pair is a male and a female, or any two
    // of a sex-changing species), so the wizard opens on a step it can accept instead of a disabled Next
    const species = new Set(pickedList.map((c) => c.speciesId));
    if (species.size > 1) {
      useUI.getState().toast('Pick animals of one species to list them together — or list them one at a time.', 'warning');
      return;
    }
    const sp = speciesOf(pickedList[0].speciesId);
    const sexed = pickedList.filter((c) => c.sex !== 'unknown');
    const pairOk = ids.length === 2 && (sp?.sexSystem === 'gonochoristic' ? sexed.length === 2 && pickedList[0].sex !== pickedList[1].sex : ['protandrous', 'protogynous', 'simultaneous_hermaphrodite'].includes(sp?.sexSystem ?? ''));
    const young = pickedList.every((c) => c.lifeStage !== 'adult' && c.lifeStage !== 'elder');
    const kind = ids.length === 1 ? 'creature' : young ? 'juveniles' : pairOk ? 'pair' : 'group';
    useUI.getState().set({ panel: 'market', panelTarget: `list:${kind}:${ids.join(',')}` });
  };

  return (
    <PanelLayout
      title="Livestock"
      icon={<Fish size={20} />}
      subtitle={`${plural(data.alive.length, 'animal')} · ${plural(data.clutches.length, 'clutch', 'clutches')} growing${attention ? ` · ${attention} need attention` : ''}`}
      scrollKey={tab}
      toolbar={
        <div className="pn-col pn-gap-2" style={{ width: '100%' }}>
          <Seg<Tab>
            label="Livestock view"
            testIdPrefix="livestock-tab-"
            tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'animals', label: <>Animals <span className="pn-seg__count">{data.alive.length}</span></> },
              { id: 'young', label: <>Eggs & fry <span className={clsx('pn-seg__count', data.clutches.length > 0 && 'pn-seg__count--hot')}>{data.clutches.length}</span></> },
              { id: 'past', label: 'Past residents' },
              { id: 'production', label: <>Production{productionDot(g) && <AttnDot inline level="watch" label="A line is held up" testId="livestock-production-dot" />}</> }, // lane:automation (chunk 5)
            ]}
          />
          {tab === 'animals' && (
            <>
              <div className={clsx('pn-filters', filtersOpen && 'is-open')}>
                <label className="pn-search">
                  <Search size={15} />
                  <input className="pn-input" placeholder="Search animals" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search livestock by name, species, morph or trait" />
                </label>
                <button type="button" className={clsx('pn-chip pn-chip--btn pn-filtertoggle', (filtersOpen || tankF !== 'all' || speciesF !== 'all' || sort !== 'value') && 'is-on')} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
                  <SlidersHorizontal size={14} /> Filters
                </button>
                <Select<string> className="pn-select--compact" label="Tank" value={tankF} onChange={setTankF} options={[{ id: 'all', label: 'All tanks' }, ...data.tanks.map((t) => ({ id: t.id, label: t.name }))]} />
                <Select<string> className="pn-select--compact" label="Species" value={speciesF} onChange={setSpeciesF} options={[{ id: 'all', label: 'All species' }, ...data.speciesIds.map((id) => ({ id, label: speciesOf(id)?.commonName ?? id }))]} />
                <Select<SortKey> className="pn-select--compact" label="Sort by" value={sort} onChange={setSort} options={[{ id: 'value', label: 'By value' }, { id: 'age', label: 'Oldest first' }, { id: 'name', label: 'By name' }, { id: 'health', label: 'Lowest health' }]} />
              </div>
              <div className="pn-chips pn-chips--scroll">
                {(
                  [
                    ['all', 'Everyone'],
                    ['attention', `Needs attention${attention ? ` (${attention})` : ''}`],
                    ['favorites', 'Favourites'],
                    ['juveniles', 'Young'],
                    ['listed', 'Listed for sale'],
                  ] as [StatusFilter, string][]
                ).map(([id, label]) => (
                  <Chip key={id} onClick={() => setStatus(id)} pressed={status === id}>
                    {label}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </div>
      }
      footer={
        tab === 'animals' && pickedList.length > 0 ? (
          // Audit 2026-11-17 (review of D2): one wrapping row, so a phone's narrow sheet never cuts off a button
          <div className="pn-footpick">
            <span className="pn-footpick__sum pn-small">
              <b>{pickedList.length}</b> selected · worth about <Money value={pickedValue} />
            </span>
            <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
              <X size={14} /> Clear
            </Button>
            {/* Audit 2026-11-17 (D2): a school, colony or brood moves in one go (one species, as List for sale asks) */}
            {new Set(pickedList.map((c) => c.speciesId)).size === 1 && g.tankOrder.length > 1 && (
              <Button size="sm" data-testid="move-picked" onClick={() => useShell.getState().set(pickedList.length === 1 ? { moveCreatureId: pickedList[0].id } : { moveCreatureIds: pickedList.map((c) => c.id) })}>
                <ArrowRightLeft size={14} /> Move
              </Button>
            )}
            <Button size="sm" onClick={() => setConfirmSell(true)}>
              <HandCoins size={14} /> Quick sell
            </Button>
            <Button size="sm" variant="coral" onClick={listPicked}>
              <Tag size={14} /> List for sale
            </Button>
          </div>
        ) : undefined
      }
    >
      {/* lane:guide — filtering to one species shows how to keep it (diet by food type, autofeeder, temperature, flow) */}
      {tab === 'animals' && speciesF !== 'all' && speciesOf(speciesF) && <SpeciesCareStrip sp={speciesOf(speciesF)!} />}
      {tab === 'animals' && (
        <AnimalList
          g={g}
          list={list}
          values={data.values}
          tankName={data.tankName}
          well={data.well}
          listedIds={data.listed}
          picked={picked}
          onPick={togglePick}
          selectedId={selectedId}
          totalAlive={data.alive.length}
          resetKey={`${q}|${tankF}|${speciesF}|${status}|${sort}`}
          listRef={listRef}
          initialShown={back?.shown}
          onLeave={(shown, top, creatureId) => keepPlace({ saveId: g.saveId, q, tankF, speciesF, status, sort, filtersOpen, picked: [...picked], shown, top, creatureId, closedAt: null })}
          onlyAttention={status === 'attention' && !q.trim() && tankF === 'all' && speciesF === 'all'}
          onReset={() => {
            setQ('');
            setTankF('all');
            setSpeciesF('all');
            setStatus('all');
          }}
        />
      )}
      {tab === 'young' && <YoungView g={g} />}
      {tab === 'past' && <PastView g={g} past={data.past} />}
      {tab === 'production' && <ProductionTab g={g} sel={lineSel} onSelect={setLineSel} />}

      <Modal
        open={confirmSell}
        onClose={() => setConfirmSell(false)}
        title="Quick sell to the local fish store?"
        subtitle="Instant cash, no auction"
        actions={
          <>
            <Button onClick={() => setConfirmSell(false)}>{pickedList.length === 1 ? 'Don’t sell' : 'Keep them'}</Button>
            <Button
              variant="coral"
              silent
              disabled={pickedList.length === 0}
              onClick={() => {
                const ids = pickedList.map((c) => c.id);
                act({ k: 'quickSell', creatures: ids }, { sound: 'coin', after: (r) => r?.ok && setPicked(new Set()) });
                setConfirmSell(false);
              }}
            >
              <HandCoins size={15} /> Sell {plural(pickedList.length, 'animal')}
            </Button>
          </>
        }
      >
        <div className="pn-col pn-gap-3">
          {quote && quote.ok ? (
            <>
              <div className="pn-pricehero">
                <span className="pn-tiny pn-muted">The local fish store offers</span>
                <span className="pn-pricehero__v">
                  <Money value={quote.total} />
                </span>
                <span className="pn-small pn-muted">Market value about {formatMoney(pickedValue)}</span>
              </div>
              {quote.perCreature.length > 1 && (
                <div>
                  {quote.perCreature.map((p) => (
                    <KV key={p.id} label={p.name}>
                      {formatMoney(p.offer)}
                    </KV>
                  ))}
                </div>
              )}
              <p className="pn-p">Instant cash, no waiting. Listing them on the market takes longer but usually earns more.</p>
            </>
          ) : quote && !quote.ok ? (
            <Callout tone="watch" icon={<HandCoins size={16} />}>
              {quote.message}
            </Callout>
          ) : (
            <p className="pn-p">
              The local shop buys {nameList(pickedList.map((c) => c.name))} right away — usually for well under their market value of about <b>{formatMoney(pickedValue)}</b>. Listing them on the market takes longer but often earns more.
            </p>
          )}
          {sellWarnings.length > 0
            ? sellWarnings.map((w) => (
                <Callout key={w} tone={sellWarningTone(w)} icon={sellWarningIcon(w)}>
                  {w}
                </Callout>
              ))
            : pickedStarter && (
                <Callout tone="watch" icon={<Heart size={16} />} title={`${pickedStarter.name} is your starter`}>
                  Your very first companion is in this selection. Selling means saying goodbye for good.
                </Callout>
              )}
        </div>
      </Modal>
    </PanelLayout>
  );
}

function AnimalList({ g, list, values, tankName, well, listedIds, picked, onPick, selectedId, totalAlive, resetKey, onReset, listRef, initialShown, onLeave, onlyAttention }: { g: GameState; list: Creature[]; values: Map<string, number>; tankName: Map<string, string>; well: Map<string, { status: 'good' | 'watch' | 'danger'; headline: string; note?: string }>; listedIds: Set<string>; picked: Set<string>; onPick: (id: string, on: boolean) => void; selectedId: string | null; totalAlive: number; resetKey: string; onReset: () => void; listRef: RefObject<HTMLUListElement | null>; initialShown?: number; onLeave: (shown: number, top: number, creatureId: string) => void; onlyAttention: boolean }) {
  const { phone, close } = useSheet();
  const { t } = useTempText(); // Audit 2026-11-17 (D8): condition notes carry the sim's °C
  // lane:fix-panels — rows mount a page at a time (every row asks for a portrait render; 337 at once stuttered the tank)
  const { shown, more } = usePaged(list.length, resetKey, initialShown); // chunk 22 (L-2): as many as before a card opened
  if (totalAlive === 0)
    return (
      <EmptyState icon={<Fish size={26} />} title={Object.keys(g.creatures).length ? 'No animals right now' : 'No animals yet'} /* lane:qa-play: "yet" read oddly after a loss or a sale */ action={<Button variant="primary" onClick={() => useUI.getState().set({ panel: 'market', panelTarget: 'tab:shop' })}>Visit the market</Button>}>
        Browse the market for captive-bred animals that suit your tanks.
      </EmptyState>
    );
  if (list.length === 0)
    // chunk 22 (L-4): with only Needs attention narrowing the list, an empty list is good news, not a search miss
    return onlyAttention ? (
      <EmptyState icon={<HeartPulse size={24} />} title="Every animal is doing well" action={<Button onClick={onReset}>Clear filters</Button>} />
    ) : (
      <EmptyState icon={<Search size={24} />} title="Nobody matches" action={<Button onClick={onReset}>Clear filters</Button>}>
        Try a different search or filter.
      </EmptyState>
    );
  return (
    <ul ref={listRef} className="pn-lsrows" role="list">
      {list.slice(0, shown).map((c) => {
        const w = well.get(c.id) ?? { status: creatureCondition(c), headline: conditionWord(c) };
        const cond = w.status;
        const listed = listedIds.has(c.id);
        const status = activeBreeding(safe(() => breedingStatus(g, c.id), null));
        const open = () => {
          onLeave(shown, listRef.current?.closest('.pn-body')?.scrollTop ?? 0, c.id); // chunk 22 (L-2)
          useUI.getState().set({ selectedCreatureId: c.id, ...(c.tankId ? { focusedTankId: c.tankId, view: 'tank' as const } : {}) });
          // lane:qa-play — on desktop too: the creature card never shows while a panel is open (one docked card, see
          // hud/cardDock.ts), so "Open X's card" used to only highlight the row. Livestock reopens from the dock.
          close();
        };
        return (
          <li key={c.id} className={clsx('pn-lsrow', selectedId === c.id && 'is-selected', picked.has(c.id) && 'is-picked', isPrismatic(c) && 'ag-prismatic-row' /* lane:genetics (0.5 §7.7) */)}>
            <Checkbox checked={picked.has(c.id)} onChange={(v) => onPick(c.id, v)} label={`Select ${c.name}`} hideLabel disabled={listed} title={listed ? 'Already listed for sale — withdraw the listing first' : undefined} />
            <button type="button" className="pn-lsrow__main" onClick={open} aria-label={`Open ${c.name}’s card`}>
              <CreaturePortrait creature={c} size={phone ? 48 : 56} ring={c.isStarter ? 'gold' : c.favorite ? 'aqua' : null} />
              <span className="pn-lsrow__id">
                <span className="pn-lsrow__name">
                  <span className="pn-lsrow__nametext" title={c.name}>
                    {c.name}
                  </span>
                  <SexIcon sex={c.sex} />
                  {c.isStarter && <Sparkles size={13} className="pn-gold" aria-label="Starter" />}
                  <PrismaticBadge creature={c} compact />
                </span>
                <span className="pn-lsrow__species pn-ellipsis" title={`${morphName(c)} · ${c.lifeStage === 'adult' ? formatAge(ageDaysOf(g, c)) : LIFE_STAGE_LABEL[c.lifeStage]}`}>
                  {morphName(c)} · {c.lifeStage === 'adult' ? formatAge(ageDaysOf(g, c)) : LIFE_STAGE_LABEL[c.lifeStage]}
                </span>
                <span className="pn-chips pn-lsrow__chips">
                  {c.personality.slice(0, 3).map((p) => (
                    <Chip key={p} tone={PERSONALITY_TONE[p] ?? 'neutral'}>
                      {PERSONALITY_LABEL[p] ?? p}
                    </Chip>
                  ))}
                  {listed && (
                    <Chip tone="gold" icon={<Tag size={11} />}>
                      Listed
                    </Chip>
                  )}
                  {status && (
                    <Chip tone="violet" icon={<Baby size={11} />} title={t(status.detail) /* Audit 2026-11-17 (J1 review): the sim writes °C */}>
                      {t(status.label)}
                    </Chip>
                  )}
                </span>
              </span>
              <span className="pn-lsrow__health">
                <span className={clsx('pn-lsrow__cond', `pn-tone-${cond}`)} title={t(w.note)}>
                  <HeartPulse size={12} aria-hidden /> {t(w.headline)}
                </span>
                <Bar value={c.stats.health} label={`${c.name} health`} thin />
              </span>
              <span className="pn-lsrow__value">
                <Money value={values.get(c.id) ?? 0} />
                {/* with a single tank the tank name says nothing new — leave the room to the animal's name */}
                {(tankName.size > 1 || !c.tankId) && (
                  <span className="pn-lsrow__tank pn-ellipsis" title={c.tankId ? tankName.get(c.tankId) ?? undefined : undefined}>
                    {c.tankId ? tankName.get(c.tankId) ?? 'Unknown tank' : 'Resting in a holding container' /* E9, ADR-0030 decision 8 */}
                  </span>
                )}
              </span>
            </button>
            <button
              type="button"
              className={clsx('pn-fav', (c.favorite || c.isStarter) && 'is-on')}
              aria-pressed={!!c.favorite}
              aria-label={c.favorite ? `Unfavourite ${c.name}` : `Favourite ${c.name}`}
              title={c.favorite ? 'Favourite' : 'Mark as favourite'}
              onClick={() => edit({ k: 'setFavorite', creature: c.id, on: !useGame.getState().game?.creatures[c.id]?.favorite })}
            >
              <Star size={17} />
            </button>
          </li>
        );
      })}
      {list.length > shown && (
        <li role="presentation">
          <LoadMore remaining={list.length - shown} onMore={more} noun="animal" />
        </li>
      )}
    </ul>
  );
}

/** lane:fix-panels — tone/icon for a sim sale warning in the quick-sell dialog (brood loss is the irreversible one). */
function sellWarningTone(w: string): 'watch' | 'danger' | 'gold' {
  const t = w.toLowerCase();
  if (t.includes('carrying') || t.includes('guarding') || t.includes('spawning') || t.includes('expecting')) return 'danger';
  if (t.includes('first animal')) return 'gold';
  return 'watch';
}
function sellWarningIcon(w: string) {
  const t = w.toLowerCase();
  if (t.includes('carrying') || t.includes('guarding') || t.includes('spawning') || t.includes('expecting')) return <Egg size={16} />;
  if (t.includes('first animal')) return <Sparkles size={16} />;
  if (t.includes('pair') || t.includes('favourite')) return <Heart size={16} />;
  return <HeartPulse size={16} />;
}

/** audit E25: how a clutch's losses read ("12 eaten, 3 to poor water"). */
const LOSS_WORDS: Record<string, string> = { predation: 'eaten', starvation: 'starved', water: 'to poor water', crowding: 'to crowding', fungus: 'to fungus' };

/** Only surface breeding states worth attention (hide idle / too young / not bred here). */
function activeBreeding<T extends { label: string; detail?: string } | null>(s: T): T | null {
  if (!s) return null;
  // audit E22: an anemone is listed only when a split is near, so the empty state can show
  if (/^splits by itself/i.test(s.label) && /^not splitting/i.test(s.detail ?? '')) return null;
  return /^(not breeding|not bred here|too young|conditioning|getting into breeding shape)/i.test(s.label) ? null : s;
}

function SexIcon({ sex }: { sex: Creature['sex'] }) {
  if (sex === 'male') return <Mars size={13} className="pn-sex pn-sex--m" aria-label="Male" />;
  if (sex === 'female') return <Venus size={13} className="pn-sex pn-sex--f" aria-label="Female" />;
  return <CircleDashed size={12} className="pn-sex" aria-label="Sex not yet visible" />;
}

export function YoungView({ g }: { g: GameState }) { // (exported for tests/sim/audit-2026-11-17-j1.test.ts)
  const { close } = useSheet();
  const { t } = useTempText(); // Audit 2026-11-17 (J1 review): breeding lines carry the sim's °C
  const tanks = orderedTanks(g);
  const clutches = Object.values(g.clutches).sort((a, b) => a.nextStageHour - b.nextStageHour);
  const breeders = Object.values(g.creatures)
    .filter((c) => c.status === 'alive')
    .map((c) => ({ c, s: activeBreeding(safe(() => breedingStatus(g, c.id), null)) }))
    .filter((x): x is { c: Creature; s: NonNullable<ReturnType<typeof breedingStatus>> } => !!x.s);
  const young = Object.values(g.creatures).filter((c) => c.status === 'alive' && (c.lifeStage === 'juvenile' || c.lifeStage === 'fry'));

  if (clutches.length === 0 && breeders.length === 0)
    return (
      <EmptyState icon={<Egg size={26} />} title="No eggs or fry right now">
        Healthy, well-fed animals in the right conditions will court and spawn. Watch for bubble nests, egg clusters and pregnant pouches — they’ll appear here with a countdown.
        {young.length > 0 && <div style={{ marginTop: 8 }}>You’re raising {plural(young.length, 'juvenile')} — find them in Animals › Young.</div>}
      </EmptyState>
    );

  return (
    <div className="pn-stack pn-stack--lg">
      {clutches.length > 0 && (
        <section>
          <SectionHead title="Clutches" icon={<Egg size={14} />} />
          <div className="pn-col pn-gap-3">
            {clutches.map((cl) => {
              const tank = g.tanks[cl.tankId];
              const sp = speciesOf(cl.speciesId);
              const guard = cl.guardedById ? g.creatures[cl.guardedById] : undefined;
              const since = cl.stageSinceHour ?? cl.laidHour;
              const total = Math.max(1, cl.nextStageHour - since);
              const prog = Math.max(0, Math.min(1, (g.clock.hour - since) / total));
              const losses = cl.losses ? Object.entries(cl.losses).filter(([, n]) => n >= 1) : [];
              const suits = (t: (typeof tanks)[number]) => t.id !== cl.tankId && (sp ? sp.waterClasses.includes(t.waterClass) : t.environment === tank?.environment);
              const inNursery = tank?.purpose === 'nursery';
              const nurseries = tanks.filter((t) => suits(t) && t.purpose === 'nursery');
              // without a nursery, only an empty tank (no tank mates to eat them) is a real alternative — never a busy display
              const others = tanks.filter((t) => suits(t) && t.purpose !== 'nursery' && !Object.values(g.creatures).some((c) => c.tankId === t.id && c.status === 'alive'));
              // lane:fix-panels — a brood in a pouch or under a berried tail travels with its parent: the sim refuses
              // to move the clutch on its own, so offer to move the carrier instead of a button that always fails
              const carried = isCarried(cl);
              // audit E2: the sim's own view of this clutch (who eats it here, room when it grows up, the per-clutch cap)
              const st = safe(() => clutchStatus(g, cl.id), null);
              const carrierEats = (sp?.breeding.predationWithoutNursery ?? 0) > 0;
              const carrierPron = guard?.sex === 'female' || guard?.reproRole === 'female' ? 'her' : 'him';
              // chunk 22 (L-3): hungry young get the tank's food picker, as a Feed fix link opens it (sim's "Hungry — offer …")
              const hungry = !!st?.warnings.some((w) => w.startsWith('Hungry'));
              return (
                <div key={cl.id} className="pn-card pn-clutch">
                  <div className="pn-row pn-gap-3 pn-row--top">
                    <span className="pn-clutch__glyph">
                      <CreatureGlyph speciesId={cl.speciesId} size={46} />
                      <span className="pn-clutch__count">{cl.count}</span>
                    </span>
                    <div className="pn-grow">
                      <div className="pn-card__title" style={{ fontSize: 16 }}>
                        {/* audit E25: a Banggai father holds them in his mouth, not a pouch */}
                        {sp?.commonName ?? cl.speciesId} · {cl.stage === 'in_pouch' && sp?.parentalCare === 'male_mouth' ? 'In his mouth' : CLUTCH_STAGE_LABEL[cl.stage]}
                      </div>
                      <div className="pn-card__sub">
                        {cl.visual === 'egg_case' ? plural(cl.count, 'egg case') : cl.stage === 'eggs' ? plural(cl.count, 'egg') : sp ? plural(cl.count, youngSingular(youngLabel(cl, moduleFor(sp))), youngLabel(cl, moduleFor(sp))) /* Audit 2026-11-17 (J16 review): the brood's own word, never "1 young" */ : plural(cl.count, 'fry', 'fry')} in {tank?.name ?? 'a tank'}
                        {guard ? ` · guarded by ${guard.name}` : ''}
                      </div>
                    </div>
                    <div className="pn-clutch__eta">
                      <span className="pn-tiny pn-muted">Next stage</span>
                      <b className="pn-num-t">{cl.nextStageHour <= g.clock.hour ? (st?.waitsForDark ? 'after lights-out' : 'any moment') : untilTime(cl.nextStageHour, g.clock.hour)}</b>
                    </div>
                  </div>
                  <div className="pn-row pn-gap-3" style={{ marginTop: 12 }}>
                    <div className="pn-grow">
                      <Bar value={prog * 100} tone="aqua" label="Stage progress" />
                    </div>
                    <span className="pn-small pn-dim pn-num-t">Survival {pct(cl.survival)}</span>
                  </div>
                  {(cl.stage === 'larvae' || cl.stage === 'fry') && typeof cl.fed === 'number' && (
                    <div className="pn-metric" style={{ marginTop: 10 }}>
                      <div className="pn-metric__row">
                        <span>Fed with suitable first foods</span>
                        <span className="pn-metric__val">{pct(cl.fed)}</span>
                      </div>
                      <Bar value={cl.fed * 100} label="Fry feeding" thin />
                    </div>
                  )}
                  {losses.length > 0 && (
                    <div className="pn-tiny pn-muted" style={{ marginTop: 8 }}>
                      {/* audit E25: plain causes ("12 eaten, 3 to poor water"), not the sim's keys */}
                      Lost so far: {losses.map(([k, n]) => `${Math.round(n)} ${LOSS_WORDS[k] ?? `to ${k}`}`).join(', ')}
                      {cl.initialCount ? ` (from ${cl.initialCount})` : ''}
                    </div>
                  )}
                  {cl.infertile && (
                    <Callout tone="watch" icon={<Egg size={15} />}>
                      {/* chunk 17: an empty shark egg case says so (its card line), and can be lifted out below */}
                      {cl.visual === 'egg_case' && cl.notes ? t(cl.notes) : 'These eggs can’t hatch here — they’ll dissolve naturally over time.'}
                    </Callout>
                  )}
                  {/* audit E2: still being laid, and what a torch shows through a shark's egg case */}
                  {!cl.infertile && (cl.pendingEggs || cl.visual === 'egg_case') && st?.detail && <div className="pn-tiny pn-muted" style={{ marginTop: 8 }}>{t(st.detail)}</div>}
                  {/* audit E1/E2/E12: what threatens these young here (the sim's rule, not a head count of tank mates), and
                      whether they will fit when they grow up — before it matters, not when they are rehomed */}
                  {st && st.warnings.length > 0 && (
                    <Callout tone="watch" icon={<Egg size={15} />}>
                      {st.warnings.map((w) => (
                        <div key={w}>{t(w)}.</div>
                      ))}
                    </Callout>
                  )}
                  {st?.keepNote && <div className="pn-tiny pn-muted" style={{ marginTop: 8 }}>{t(st.keepNote)}</div>}
                  <div className="pn-row pn-gap-2 pn-row--wrap" style={{ marginTop: 10 }}>
                    {hungry && tank && (
                      <Button size="sm" variant="primary" data-testid="clutch-feed" onClick={() => goFix({ kind: 'feed', tankId: cl.tankId })}>
                        <Utensils size={14} /> Feed in {tank.name}
                      </Button>
                    )}
                    {cl.infertile && cl.visual === 'egg_case' ? (
                      <Button size="sm" variant="primary" onClick={() => act({ k: 'liftOutClutch', clutch: cl.id, from: cl.tankId }, { sound: 'splash' })}>
                        <X size={14} /> Lift out
                      </Button>
                    ) : carried ? (
                      <>
                        <span className="pn-small pn-muted">
                          {guard ? `Safe with ${guard.name} until they’re released` : 'Carried by the parent until they’re released'}
                          {/* audit E1: the carrier eats the young once they are out, in the nursery too: say to move it back */}
                          {guard && !inNursery && nurseries.length > 0
                            ? ` — move ${guard.name} to a nursery so the young hatch somewhere safe${carrierEats ? `, then move ${carrierPron} back out as soon as the young are out — adults eat them` : ''}.`
                            : guard && inNursery && carrierEats
                              ? `. Move ${guard.name} back out as soon as the young are out — adults eat them.`
                              : '.'}
                        </span>
                        {guard && !inNursery && nurseries.length > 0 && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              // the carrier's card with its Move dialog open (the card never shows over a panel)
                              useUI.getState().set({ selectedCreatureId: guard.id, ...(guard.tankId ? { focusedTankId: guard.tankId, view: 'tank' as const } : {}) });
                              close();
                              useShell.getState().set({ moveCreatureId: guard.id });
                            }}
                          >
                            <ArrowRightLeft size={14} /> Move {guard.name}
                          </Button>
                        )}
                      </>
                    ) : inNursery ? (
                      <>
                        {/* audit E1: "safe" only when nothing in the nursery eats them (a parent moved in with them does) */}
                        {st?.safe !== false ? (
                          <span className="pn-small pn-tone-good pn-row pn-gap-1">
                            <Check size={14} aria-hidden /> Growing up safely in {tank && /nursery/i.test(tank.name) ? tank.name : `the ${tank?.name ?? ''} nursery`}
                            {nurseries.length > 0 ? ' · or move them to:' : '.'}
                          </span>
                        ) : (
                          <>
                            {/* review E (E1): the adult that eats them here gets the creature card's Move dialog */}
                            {st?.moveOut && (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  const out = st.moveOut!;
                                  const who = g.creatures[out.id];
                                  useUI.getState().set({ selectedCreatureId: out.id, ...(who?.tankId ? { focusedTankId: who.tankId, view: 'tank' as const } : {}) });
                                  close();
                                  useShell.getState().set({ moveCreatureId: out.id });
                                }}
                              >
                                <ArrowRightLeft size={14} /> Move {st.moveOut.name}
                              </Button>
                            )}
                            {nurseries.length > 0 && <span className="pn-small pn-muted">Or move them to:</span>}
                          </>
                        )}
                        {nurseries.slice(0, 2).map((t) => (
                          <Button key={t.id} size="sm" onClick={() => act({ k: 'moveClutch', clutch: cl.id, to: t.id, from: cl.tankId }, { sound: 'splash' })}>
                            <ArrowRightLeft size={14} /> {t.name}
                          </Button>
                        ))}
                      </>
                    ) : nurseries.length > 0 ? (
                      nurseries.slice(0, 3).map((t) => (
                        <Button key={t.id} size="sm" variant="primary" onClick={() => act({ k: 'moveClutch', clutch: cl.id, to: t.id, from: cl.tankId }, { sound: 'splash' })}>
                          <ArrowRightLeft size={14} /> Move to {t.name}
                        </Button>
                      ))
                    ) : (
                      <span className="pn-small pn-muted">
                        No suitable nursery yet. Mark a spare {sp ? sp.waterClasses.map((w) => WATER_CLASS_WORDS[w]).join(' or ') : tank?.environment ?? ''} tank as <b>Nursery</b> in{' '}
                        {/* chunk 22 (L-1): "Tanks" opens Tanks, where a tank's purpose is set */}
                        <button type="button" className="pn-inline-link" data-testid="clutch-open-tanks" onClick={() => go({ kind: 'panel', panel: 'tanks' })}>
                          Tanks
                        </button>
                        {others.length ? ', or move them to an empty tank:' : '.'}
                      </span>
                    )}
                    {!(cl.infertile && cl.visual === 'egg_case') && !carried && !inNursery && nurseries.length === 0 &&
                      others.slice(0, 2).map((t) => (
                        <Button key={t.id} size="sm" onClick={() => act({ k: 'moveClutch', clutch: cl.id, to: t.id, from: cl.tankId }, { sound: 'splash' })}>
                          <ArrowRightLeft size={14} /> {t.name}
                        </Button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {/* chunk 22 (ADR-0058, L-1): the clutches first (an alert’s "Open Eggs & fry" lands on the young that need the player), then what the adults are up to */}
      {breeders.length > 0 && (
        <section>
          <SectionHead title="Breeding activity" icon={<Heart size={14} />} />
          <div className="pn-col pn-gap-2">
            {breeders.map(({ c, s }) => (
              <div key={c.id} className="pn-card pn-breedrow">
                <CreaturePortrait creature={c} size={44} />
                <div className="pn-grow">
                  <div className="pn-row pn-gap-2">
                    <b className="pn-serif">{c.name}</b>
                    <span className="pn-muted pn-small">{speciesOf(c.speciesId)?.commonName}</span>
                  </div>
                  <div className="pn-small pn-dim">
                    {t(s.label)}
                    {s.detail ? ` — ${t(s.detail)}` : ''}
                  </div>
                  {/* chunk 22 (L-6): a line that says to move this animal ("Move her to her own tank to recover", "Move
                      Sapphire out — his job is done") opens its card with the Move dialog, as a clutch card's Move does */}
                  {/^Move /.test(s.detail ?? '') && (
                    <Button
                      size="sm"
                      variant="primary"
                      data-testid="breeding-move"
                      style={{ marginTop: 8 }}
                      onClick={() => {
                        useUI.getState().set({ selectedCreatureId: c.id, ...(c.tankId ? { focusedTankId: c.tankId, view: 'tank' as const } : {}) });
                        close();
                        useShell.getState().set({ moveCreatureId: c.id });
                      }}
                    >
                      <ArrowRightLeft size={14} /> Move {c.name}
                    </Button>
                  )}
                  {typeof s.progress === 'number' && (
                    <div style={{ marginTop: 8 }}>
                      <Bar value={s.progress * 100} tone="gold" label={`${c.name} breeding progress`} thin />
                    </div>
                  )}
                  {c.repro.partnerId && g.creatures[c.repro.partnerId] && c.sex !== 'male' && <OffspringOdds a={c} b={g.creatures[c.repro.partnerId]} max={3} />}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PastView({ g, past }: { g: GameState; past: Creature[] }) {
  const { shown, more } = usePaged(past.length, past.length);
  const { close } = useSheet(); // Audit 2026-11-17 (D11): a past resident's row opens its card (cause, lineage, history)
  const { t } = useTempText(); // Audit 2026-11-17 (D8)
  if (past.length === 0)
    return (
      <EmptyState icon={<Heart size={24} />} title="No past residents">
        Animals you sell — and any you lose — are remembered here.
      </EmptyState>
    );
  const sorted = [...past].sort((a, b) => (b.history.at(-1)?.hour ?? 0) - (a.history.at(-1)?.hour ?? 0));
  return (
    <ul className="pn-lsrows" role="list">
      {sorted.slice(0, shown).map((c) => {
        const sp = speciesOf(c.speciesId);
        const last = c.history.at(-1);
        return (
          <li key={c.id} className="pn-lsrow pn-lsrow--past">
            <button
              type="button"
              className="pn-lsrow__main"
              aria-label={`Open ${c.name}’s card`}
              onClick={() => {
                useUI.getState().set({ selectedCreatureId: c.id });
                close();
              }}
            >
              <CreaturePortrait creature={c} size={44} />
              <span className="pn-lsrow__id">
                <span className="pn-lsrow__name">
                  <span className="pn-lsrow__nametext" title={c.name}>
                    {c.name}
                  </span>
                </span>
                <span className="pn-lsrow__species">
                  {sp?.commonName ?? c.speciesId}
                  {c.morphName && c.morphName.toLowerCase() !== 'wild type' ? ` · ${c.morphName}` : ''}
                </span>
                <span className="pn-small pn-muted">{c.status === 'sold' ? last?.text ?? 'Sold to a new home.' : c.deathCause ? `Lost — ${t(c.deathCause)}` : 'Passed away.'}</span>
              </span>
              <Chip tone={c.status === 'sold' ? 'gold' : 'neutral'}>{c.status === 'sold' ? 'Rehomed' : 'In memory'}</Chip>
            </button>
          </li>
        );
      })}
      {sorted.length > shown && (
        <li role="presentation">
          <LoadMore remaining={sorted.length - shown} onMore={more} noun="resident" />
        </li>
      )}
    </ul>
  );
}
