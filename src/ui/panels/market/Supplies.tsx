/**
 * Market › Supplies — foods, salt, equipment for a tank (buy & install), decor shortcut to Build.
 * OWNER: lane "ui-panels".
 */
import { lowerName } from '@/data/speciesWords'; // Audit 2026-11-17 (J15): proper nouns keep their capitals
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Utensils, Wrench, Mountain, Lock, Check, Package, Wallet } from 'lucide-react';
import type { GameState, FoodDef, EquipmentDef, EquipmentKind } from '@/types';
import { Button, Money, formatMoney } from '@/ui/kit';
import { useUI } from '@/state/ui';
import { FOODS, eatsFood, madeForSpecies } from '@/data/catalog/foods';
import { EQUIPMENT } from '@/data/catalog/equipment';
import { isFoodAvailable, soldWithWords } from '@/sim/economy';
import { act } from '../common/act';
import { Chip, SectionHead, EmptyState, Select, Card, Callout } from '../common/parts';
import { orderedTanks, ownedCreatures, speciesOf, gallonsOf, unlocked } from '../common/derive';
import { titleCase } from '../common/format';
import { EQUIPMENT_KIND_LABEL, FOOD_DELIVERY_WORD } from '@/ui/common/format'; // Audit 2026-11-17 (J14)
import { safe, useTempText } from '../common/hooks'; // Audit 2026-11-17 (J1): useTempText
import { UNLOCK_KEYS } from '@/data/unlockKeys';
import { equipmentFit } from '@/sim/care/fit'; // lane:fit
import { foodWhoEats } from '@/ui/common/foodStock'; // lane:fit
import { FitBadge, FitLine, FoodEaters } from '@/ui/common/FitNote'; // lane:fit
import { CulturesSection, DryFoodSection, LiveFoodSection, SaltRow, foodsShownAbove } from './SuppliesAutomation'; // lane:automation (chunk 5)
import { LockedButton } from '../common/UnlockHelp'; // chunk 19 (QOL-006)
import { SearchField } from '../common/SearchField'; // chunk 19 (QOL-003)
import { matches, queryWords } from '../common/match'; // chunk 19 (QOL-003)
import { cantAffordTitle, cheapestFoodPrice, suppliesMoneyNote, CASH_LINK } from '@/ui/common/moneyShort'; // audit 2026-11-17 (F1)
import { EQUIP_CHIP, EquipIcon } from '../build/BuildPanel'; // chunk 23 (B-234 e): Build's kind chips, the same words

/** How many foods show before "Show all" — foods you own (or have owned) and foods made for your animals always show. */
const FOOD_PREVIEW = 8;

/** A food made for one of the species that eats it ("Axolotl Pellets", "Goldfish Pellets"; the catalog's madeFor, B-170). */
const madeFor = (f: FoodDef, eaters: { id: string }[]): boolean => eaters.some((sp) => madeForSpecies(f, sp.id));

export function SuppliesTab({ g, focusFood }: { g: GameState; /** Deep link (`food:<id>` → Market): show, scroll to and highlight this food. */ focusFood?: { id: string; n: number } | null }) {
  const focused = useUI((s) => s.focusedTankId);
  const tanks = orderedTanks(g);
  const [tankId, setTankId] = useState<string>(() => (focused && g.tanks[focused] ? focused : tanks[0]?.id ?? ''));
  const tank = g.tanks[tankId];
  const hasMarine = tanks.some((t) => t.environment === 'marine' || t.environment === 'brackish'); // lane:brackish: brackish tanks use marine salt too

  const ownedSpecies = useMemo(() => [...new Set(ownedCreatures(g).map((c) => c.speciesId))].map((id) => speciesOf(id)).filter((x): x is NonNullable<typeof x> => !!x), [g]);
  const [allFoods, setAllFoods] = useState(false);
  // chunk 19 (ADR-0055 decision 3, QOL-003) — search food and gear; a search lists every food that matches
  const [q, setQ] = useState('');
  const searching = queryWords(q).length > 0;

  // lane:automation (chunk 5, INTAKE C-65) — foods the new sections above show keep that one row; the list leaves them out
  const above = useMemo(() => foodsShownAbove(g), [g]);
  const foods = useMemo(() => {
    const eaters = (f: FoodDef) => ownedSpecies.filter((sp) => eatsFood(sp, f));
    const rows = FOODS.filter((f) => (searching ? matches(q, f.name, f.description, 'food') : !above.has(f.id))).map((f) => {
      const e = eaters(f);
      const known = f.id in g.inventory.foods; // owned now, or bought/used before (the key stays at 0 when it runs out)
      const specific = e.length > 0 && madeFor(f, e);
      return { f, eaters: e, have: g.inventory.foods[f.id] ?? 0, known, specific, pinned: known || specific };
    });
    // your animals' foods first — the ones made for them and the ones you already use at the very top — then the rest
    return rows.sort(
      (a, b) =>
        Number(b.eaters.length > 0) - Number(a.eaters.length > 0) ||
        Number(b.pinned) - Number(a.pinned) ||
        Number(b.specific) - Number(a.specific) ||
        b.eaters.length - a.eaters.length ||
        b.have - a.have ||
        a.f.price - b.f.price,
    );
  }, [ownedSpecies, g.inventory.foods, above, searching, q]);
  const shownFoods = useMemo(() => {
    if (allFoods || searching) return foods;
    const forced = (r: (typeof foods)[number]) => r.pinned || r.f.id === focusFood?.id;
    let extra = Math.max(0, FOOD_PREVIEW - foods.filter(forced).length);
    return foods.filter((r) => {
      if (forced(r)) return true;
      if (r.eaters.length === 0 || extra <= 0) return false;
      extra--;
      return true;
    });
  }, [foods, allFoods, focusFood?.id, searching]);

  // deep link: bring the requested food into view and flash it (after the panel's own scroll-to-top on tab switch)
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!focusFood) return;
    setQ(''); // audit B11: a search typed earlier ("pellet") hid the food the bell or Find asked for
    setFlash(focusFood.id);
    const t1 = window.setTimeout(() => {
      document.querySelector<HTMLElement>(`[data-food-row="${CSS.escape(focusFood.id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
    const t2 = window.setTimeout(() => setFlash(null), 2600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusFood]);

  // lane:fit — who you keep that eats each shown food (named by tank when you have several)
  const fitById = useMemo(() => new Map(shownFoods.map(({ f }) => [f.id, foodWhoEats(g, f.id)])), [shownFoods, g]);

  const equipment = useMemo(() => {
    if (!tank) return [];
    const gal = gallonsOf(tank);
    return EQUIPMENT.filter((e) => e.environments.includes(tank.environment) && matches(q, e.name, titleCase(e.kind), e.description)).map((e) => ({ e, fits: gal >= e.gallonsRange.min * 0.6 && gal <= e.gallonsRange.max * 1.4, installed: tank.equipment.some((x) => x.defId === e.id) }));
  }, [tank, q]);

  const byKindAll = useMemo(() => {
    const m = new Map<EquipmentKind, typeof equipment>();
    for (const row of equipment) {
      const k = row.e.kind;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(row);
    }
    return [...m.entries()];
  }, [equipment]);
  // chunk 23 (B-234 e, finding C-15) — kind chips, as Build › Equipment has: one kind at a time instead of every unit.
  // A kind this tank's list doesn't have (another tank, a search) shows everything.
  const [kindPick, setKind] = useState<EquipmentKind | 'all'>('all');
  const kind = kindPick !== 'all' && byKindAll.some(([k]) => k === kindPick) ? kindPick : 'all';
  const byKind = kind === 'all' ? byKindAll : byKindAll.filter(([k]) => k === kind);

  // audit 2026-11-17 (F1) — greyed "Buy" buttons say why, and how to raise the money (in debt, short of the cheapest
  // food on sale, or animals with no food and not enough for a pack)
  const cheapestFood = useMemo(() => cheapestFoodPrice(g), [g]);
  const short = useMemo(() => suppliesMoneyNote(g, cheapestFood), [g, cheapestFood]);

  return (
    <div className="pn-stack pn-stack--lg">
      {short && (
        <div data-testid="supplies-money-short">
          <Callout
            tone={g.finance.money < 0 ? 'danger' : 'watch'}
            icon={<Wallet size={16} />}
            title={short.title}
            action={
              <Button size="sm" data-testid="supplies-raise-cash" onClick={() => useUI.getState().set({ ...CASH_LINK })}>
                Ways to raise cash
              </Button>
            }
          >
            {short.text} {short.tip}
          </Callout>
        </div>
      )}
      <div className="pn-findbar">
        <SearchField value={q} onChange={setQ} placeholder="Search food and equipment" label="Search food and equipment" testId="supplies-search" />
        {searching && <span className="pn-findbar__count" data-testid="supplies-count">{foods.length + equipment.length} found</span>}
      </div>
      {/* lane:automation (chunk 5, DESIGN-S3D §8.5) — Live food, For the cultures, Dry food and Marine salt mix first */}
      {!searching && <LiveFoodSection g={g} flash={flash} />}
      {!searching && <CulturesSection g={g} flash={flash} />}
      {!searching && <DryFoodSection g={g} flash={flash} />}
      {(hasMarine || g.inventory.salt > 0 || !!g.facility.water) && (!searching || matches(q, 'marine salt mix')) && <SaltRow g={g} flash={flash} />}
      <section>
        <SectionHead title="Food" icon={<Utensils size={14} />} />
        {foods.length === 0 && searching ? (
          <p className="pn-small pn-muted" data-testid="supplies-food-none">No food matches.</p>
        ) : foods.length === 0 ? (
          <EmptyState icon={<Utensils size={22} />} title="Food catalogue coming soon">
            Your supplier is still unpacking.
          </EmptyState>
        ) : (
          <div className="pn-col pn-gap-2">
            {shownFoods.map(({ f, eaters, specific }) => {
              const have = g.inventory.foods[f.id] ?? 0;
              // chunk 17 (ADR-0053 decision 5): a food sold with certain animals is locked until one of them can be bought
              const locked = !unlocked(g, f.unlock) || !safe(() => isFoodAvailable(g, f), true);
              return (
                <div key={f.id} className={clsx('pn-supply', flash === f.id && 'is-flash', have <= 0 && f.id in g.inventory.foods && eaters.length > 0 && 'is-out')} data-food-row={f.id} data-testid={`supplies-row-${f.id}`}>
                  <span className="pn-supply__swatch" style={{ background: `radial-gradient(circle at 35% 35%, #fff8, ${f.color})` }} aria-hidden />
                  <div className="pn-grow">
                    <div className="pn-row pn-gap-2 pn-row--wrap">
                      <b>{f.name}</b>
                      {specific && <Chip tone="aqua">Made for {eaters.length === 1 ? lowerName(eaters[0].commonName) : 'your animals'}</Chip>}
                      <Chip>{FOOD_DELIVERY_WORD[f.delivery] ?? titleCase(f.delivery) /* Audit 2026-11-17 (J14): the feed picker's words */}</Chip>
                    </div>
                    <div className="pn-small pn-muted">
                      {f.description} · {f.servingsPerPack} servings per pack
                    </div>
                    {/* lane:fit — who you keep that eats it, and whether an autofeeder can drop it */}
                    <FoodEaters fit={fitById.get(f.id)} />
                  </div>
                  <div className="pn-supply__side">
                    <span className={clsx('pn-tiny pn-num-t', have <= 0 && f.id in g.inventory.foods && eaters.length > 0 ? 'pn-tone-watch' : 'pn-muted')}>{have <= 0 && f.id in g.inventory.foods ? 'Out of stock' : `${have} serving${have === 1 ? '' : 's'}`}</span>
                    {locked ? (
                      f.unlock && !unlocked(g, f.unlock) ? (
                        // chunk 19 (ADR-0055 decision 5, QOL-006) — what it waits for, and how to get there
                        <LockedButton title={f.name} keys={[f.unlock]} testId={`supplies-food-locked-${f.id}`}>
                          {UNLOCK_KEYS[f.unlock as keyof typeof UNLOCK_KEYS] ?? 'Locked'}
                        </LockedButton>
                      ) : (
                        <span className="pn-tiny pn-muted">
                          <Lock size={11} /> {f.soldWith ? `Comes with ${safe(() => soldWithWords(f), 'its animals')}` : 'Locked'}
                        </span>
                      )
                    ) : (
                      <Button size="sm" silent onClick={() => act({ k: 'buyFood', food: f.id, packs: 1 }, { sound: 'coin' })} disabled={g.finance.money < f.price} title={cantAffordTitle(g.finance.money, f.price)}>
                        Buy · {formatMoney(f.price)}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            {foods.length > shownFoods.length && (
              <button type="button" className="pn-link" onClick={() => setAllFoods(true)}>
                Show all {foods.length} foods
              </button>
            )}
          </div>
        )}
      </section>

      <section>
        <SectionHead title="Equipment" icon={<Wrench size={14} />}>
          {tanks.length > 1 && <Select<string> label="Tank" value={tankId} onChange={setTankId} options={tanks.map((t) => ({ id: t.id, label: t.name }))} />}
        </SectionHead>
        {!tank ? (
          <EmptyState icon={<Wrench size={22} />} title="No tank to equip" />
        ) : byKind.length === 0 && searching ? (
          <p className="pn-small pn-muted" data-testid="supplies-equip-none">No equipment matches.</p>
        ) : byKind.length === 0 ? (
          <EmptyState icon={<Package size={22} />} title="Equipment catalogue coming soon">
            Filters, heaters and lights will appear here.
          </EmptyState>
        ) : (
          <div className="pn-col pn-gap-3">
            <p className="pn-small pn-muted" style={{ margin: 0 }}>
              For <b className="pn-dim">{tank.name}</b> · {gallonsOf(tank)} gallons. Manage installed gear in{' '}
              {/* chunk 22 (C-15): the pointer is a link (Build has the search, the kind chips and the tank picker) */}
              <button type="button" className="pn-inline-link" data-testid="supplies-open-build-equipment" onClick={() => useUI.getState().set({ panel: 'build', panelTarget: 'tab:equipment' })}>
                Build › Equipment
              </button>
              .
            </p>
            {byKindAll.length > 1 && (
              <div className="pn-chips pn-chips--scroll" role="group" aria-label="Equipment kind" data-testid="supplies-equip-kinds">
                <Chip onClick={() => setKind('all')} pressed={kind === 'all'} testId="supplies-equip-kind-all">
                  Everything
                </Chip>
                {byKindAll.map(([k]) => (
                  <Chip key={k} onClick={() => setKind(k)} pressed={kind === k} icon={<EquipIcon kind={k} />} testId={`supplies-equip-kind-${k}`}>
                    {EQUIP_CHIP[k] ?? titleCase(k)}
                  </Chip>
                ))}
              </div>
            )}
            {byKind.map(([kind, rows]) => (
              <div key={kind} className="pn-col pn-gap-2">
                <div className="pn-tiny pn-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  {EQUIPMENT_KIND_LABEL[kind as keyof typeof EQUIPMENT_KIND_LABEL] ?? titleCase(kind) /* Audit 2026-11-17 (J14): screen readers read "Ato", "Uv" */}
                </div>
                {rows.map(({ e, fits, installed }) => (
                  <EquipRow key={e.id} g={g} e={e} fits={fits} installed={installed} tankId={tank.id} />
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionHead title="Decor & plants" icon={<Mountain size={14} />} />
        <Card onClick={() => useUI.getState().set({ panel: 'build', panelTarget: 'tab:decor' })} label="Open decor in Build">
          <div className="pn-row pn-gap-3">
            <span className="pn-head__icon">
              <Mountain size={18} />
            </span>
            <div className="pn-grow">
              <b>Rocks, wood, plants and corals</b>
              <div className="pn-small pn-muted">Choose and place decor directly in your tank from the Build panel.</div>
            </div>
            <Chip tone="aqua">Open Build</Chip>
          </div>
        </Card>
      </section>
    </div>
  );
}

export function EquipRow({ g, e, fits, installed, tankId }: { g: GameState; e: EquipmentDef; fits: boolean; installed: boolean; tankId: string }) {
  const locked = !unlocked(g, e.unlock);
  // lane:fit — will it help the animals in THIS tank? Shown before the purchase, and repeated in the purchase toast.
  const fit = useMemo(() => safeFit(() => equipmentFit(g, tankId, e.id)), [g, tankId, e.id]);
  const { t: tempText } = useTempText(); // Audit 2026-11-17 (J1): "suffer above about 21 °C", "about 1–2 °C of cooling"
  const poor = !!fit && !fit.soft && (fit.level === 'useless' || fit.level === 'harmful'); // lane:qa-r3 — "Already fitted" is no warning
  // lane:qa-r3 — buyEquipment keeps the install's heads-up after the receipt (a caution result toasts as a warning)
  const buy = () => act({ k: 'buyEquipment', tank: tankId, def: e.id }, { sound: 'coin' });
  return (
    <div className={clsx('pn-supply', poor && 'is-poorfit', fit?.level === 'harmful' && 'is-harmful')} data-testid={`shop-equip-${e.id}`} data-fit={fit?.level} data-equip-kind={e.kind /* chunk 19 (QOL-002): a tank card's "Buy a heater" points here */}>
      <div className="pn-grow">
        <div className="pn-row pn-gap-2 pn-row--wrap">
          <b>{e.name}</b>
          {e.kind === 'water_changer' && <Chip tone="aqua">New</Chip> /* chunk 6 (DES-011, desk-supplies.png): new in 0.5 */}
          <Chip tone={e.tier === 3 ? 'gold' : e.tier === 2 ? 'aqua' : 'neutral'}>Tier {e.tier}</Chip>
          {installed && (
            <Chip tone="good" icon={<Check size={11} />}>
              Installed
            </Chip>
          )}
          {!fits && !(fit && /undersized|oversized/i.test(fit.text)) && <Chip tone="watch">Sized for {e.gallonsRange.min}–{e.gallonsRange.max} gal</Chip>}
          <FitBadge verdict={fit} />
        </div>
        {e.kind === 'water_changer' ? (
          // lane:automation (0.5 §10.3, §16 "Build/Supplies line") — what it unlocks, then its running cost
          <>
            <div className="pn-small pn-muted">{tempText(e.description)}</div>
            <div className="pn-small pn-muted" data-testid={`shop-equip-unlocks-${e.id}`}>
              Unlocks the Auto-clean switch on the tank card · upkeep {formatMoney(e.upkeep, { cents: e.upkeep < 10 })}/day
            </div>
          </>
        ) : (
          <div className="pn-small pn-muted">
            {tempText(e.description)} · upkeep {formatMoney(e.upkeep, { cents: e.upkeep < 10 })}/day
          </div>
        )}
        <FitLine verdict={fit} testId={`shop-equip-fit-${e.id}`} />
      </div>
      <div className="pn-supply__side">
        <Money value={e.price} />
        {locked ? (
          // chunk 19 (ADR-0055 decision 5, QOL-006) — what it waits for, and how to get there
          <LockedButton title={e.name} keys={[e.unlock]} testId={`supplies-equip-locked-${e.id}`}>
            {e.unlock ? UNLOCK_KEYS[e.unlock as keyof typeof UNLOCK_KEYS] ?? 'Locked' : 'Locked'}
          </LockedButton>
        ) : (
          <Button
            size="sm"
            variant={installed || poor ? 'default' : 'primary'}
            silent
            disabled={g.finance.money < e.price || !!fit?.blocked}
            title={fit?.blocked ? fit.text : cantAffordTitle(g.finance.money, e.price) ?? (poor ? `${fit?.label}: ${fit?.text}` : undefined)}
            onClick={buy}
          >
            {fit?.blocked ? fit.label : poor ? 'Buy anyway' : installed ? 'Buy another' : 'Buy & install'}
          </Button>
        )}
      </div>
    </div>
  );
}

/** A fit hint must never break the shop: no verdict rather than an error. */
function safeFit<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
