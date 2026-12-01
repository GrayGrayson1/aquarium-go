/**
 * Market — the tycoon heart: shop (livestock offers with compatibility preview), supplies, my listings (bids:
 * accept/decline/counter/wait/withdraw), create-listing wizard, history & demand. OWNER: lane "ui-panels".
 *
 * Deep links via ui.panelTarget:
 *   'tab:shop' | 'tab:supplies' | 'tab:listings' | 'tab:trends' | 'offer:<offerId>' | 'listing:<listingId>'
 *   'list:creature:<id>' | 'list:tank:<id>' | 'list:group:<id,id,…>' | 'list:pair:<a,b>' | 'list:juveniles:<ids>' | 'list:frag:<fragIds>' | 'sell'
 *   'food:<foodId>' → Supplies, with that food shown, scrolled into view and highlighted (the feed picker's "Buy more")
 */
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Store, Wallet } from 'lucide-react';
import type { ListingKind } from '@/types';
import { formatMoney } from '@/ui/kit';
import { useUI } from '@/state/ui';
import { PanelLayout } from '../common/PanelLayout';
import { usePanelGame, useIsPhone, safe } from '../common/hooks';
import { useGame } from '@/state/game'; // audit B6/B21 review
import { marketAccess } from '@/sim/economy'; // audit B6 review
import { Seg } from '../common/parts';
import { ShopTab } from './Shop';
import { SuppliesTab } from './Supplies';
import { ListingsTab } from './Listings';
import { CreateListing, type WizardSeed } from './CreateListing';
import { TrendsTab } from './Trends';
import { NOT_FOUND, useNavSub, useNavTab } from '@/ui/nav/router'; // lane:ui-shell (chunk 1); audit B21: NOT_FOUND
import { wholeMoney } from '@/ui/common/moneyShort'; // audit 2026-11-17 (F11)
import { useMemberSpend } from './spendLimit'; // chunk 23 (B-234 d)
import { openSharedMoney } from '@/ui/shared/SharedMenu'; // chunk 23 (B-234 d)
import { SHARED_WORDS } from '@/ui/shared/words'; // chunk 23 (B-234 d)

export type MarketTab = 'shop' | 'supplies' | 'listings' | 'trends';
const MARKET_TABS: readonly MarketTab[] = ['shop', 'supplies', 'listings', 'trends'];

/** Are listings open in the game on screen? (audit B6 review; true when it can’t tell; exported for tests) */
export const listingsOpen = (): boolean => {
  const g = useGame.getState().game;
  return !g || safe(() => marketAccess(g).listings, true);
};

export function MarketPanel() {
  const g = usePanelGame(700);
  const phone = useIsPhone(); // lane:qa-final
  const target = useUI((s) => s.panelTarget);
  const [tab, setTab] = useState<MarketTab>('shop');
  const [offerId, setOfferId] = useState<string | null>(null);
  const [wizard, setWizardRaw] = useState<WizardSeed | null>(null);
  const [wizardKey, setWizardKey] = useState(0);
  const setWizard = (w: WizardSeed | null) => {
    setWizardRaw(w);
    if (w) setWizardKey((k) => k + 1);
  };
  const [focusListing, setFocusListing] = useState<string | null>(null);
  const [focusFood, setFocusFood] = useState<{ id: string; n: number } | null>(null);
  const limit = useMemberSpend(g); // chunk 23 (B-234 d, C-5): a shared shop's member with a limit
  /** lane:ui-shell (B-115) — a section switch closes whatever was open in the old one (an offer, a focused row, the wizard). */
  const switchTab = (t: MarketTab) => {
    setTab(t);
    setOfferId(null);
    setWizard(null);
    setFocusListing(null);
    setFocusFood(null);
  };
  // lane:ui-shell (chunk 1) — the address follows the section and the open offer / focused food / focused listing
  useNavTab('market', tab);
  // audit B6: the wizard is `sell` (#/market/listings/new), so Back closes it and stays in the Market
  useNavSub('market', wizard ? 'sell' : tab === 'shop' && offerId ? `offer:${offerId}` : tab === 'supplies' && focusFood ? `food:${focusFood.id}` : tab === 'listings' && focusListing ? `listing:${focusListing}` : null);

  useEffect(() => {
    if (!target) return;
    if (target.startsWith('tab:')) {
      const t = target.slice(4) as MarketTab;
      switchTab(MARKET_TABS.includes(t) ? t : 'shop');
    } else if (target.startsWith('food:')) {
      setTab('supplies');
      setWizard(null);
      setOfferId(null);
      const id = target.slice(5);
      setFocusFood((f) => ({ id, n: (f?.n ?? 0) + 1 }));
    } else if (target.startsWith('offer:')) {
      setTab('shop');
      setOfferId(target.slice(6));
      setWizard(null);
    } else if (target.startsWith('listing:')) {
      setTab('listings');
      setOfferId(null);
      setWizard(null);
      // audit B21: a link to a listing the market no longer keeps says so (the router does for addresses; the Log's
      // and the bell's "View listing" come here directly)
      // (review: the store's game, not the panel's copy, which can be 0.7 s old: a listing just made is there)
      const id = target.slice(8);
      const now = useGame.getState().game;
      if (now && !now.market.listings.some((l) => l.id === id)) {
        setFocusListing(null);
        useUI.getState().toast(NOT_FOUND.listing.title, 'info', { detail: NOT_FOUND.listing.detail });
      } else setFocusListing(id);
    } else if ((target === 'sell' || target === 'list' || target.startsWith('list:')) && !listingsOpen()) {
      // audit B6 review: before listings open, a link to the wizard (#/market/listings/new) opens My listings and says
      // when they open, instead of a wizard whose every kind is "Not unlocked yet"
      switchTab('listings');
      const hint = safe(() => marketAccess(useGame.getState().game!).hint, undefined);
      if (hint) useUI.getState().toast(hint, 'info');
    } else if (target === 'sell' || target === 'list') {
      setTab('listings');
      setWizard({});
    } else if (target.startsWith('list:')) {
      const [, kind, ids] = target.split(':');
      setTab('listings');
      if (kind === 'tank') setWizard({ kind: 'tank', tankId: ids || undefined });
      else if (kind === 'frag') setWizard({ kind: 'frag', fragIds: ids ? ids.split(',').filter(Boolean) : [] }); // lane:frags
      else setWizard({ kind: kind as ListingKind, creatureIds: ids ? ids.split(',').filter(Boolean) : [] });
    }
    useUI.getState().set({ panelTarget: null });
  }, [target]);

  if (!g) return null;
  const active = g.market.listings.filter((l) => l.status === 'active');
  const openBids = active.reduce((a, l) => a + l.bids.filter((b) => b.status === 'open').length, 0);
  const stock = g.market.stock.length;

  // chunk 23 (B-234 d, C-5) — a shared shop's member who can't spend the whole pool sees what they can spend of it
  const funds = `${wholeMoney(g.finance.money) /* audit 2026-11-17 (F11) */} ${limit === null ? 'available' : 'in the pool'}`;
  const subtitle = wizard ? 'Create a listing' : `${funds} · ${stock} offer${stock === 1 ? '' : 's'} in stock${active.length ? ` · ${active.length} active listing${active.length === 1 ? '' : 's'}` : ''}`;

  return (
    <PanelLayout
      title="Market"
      icon={<Store size={20} />}
      subtitle={subtitle}
      scrollKey={`${tab}:${offerId ?? ''}:${wizard ? 'w' : ''}`}
      listKey={tab /* audit B7: back from an offer, the shop is where it was */}
      subOpen={!!offerId || !!wizard}
      toolbar={
        wizard ? undefined : (
          <Seg<MarketTab>
            label="Market section"
            tabs
            size={phone ? 'sm' : 'md' /* lane:qa-final — "History & demand" was clipped on a 390 px phone */}
            value={tab}
            onChange={switchTab}
            items={[
              { id: 'shop', label: 'Shop' },
              { id: 'supplies', label: 'Supplies' },
              {
                id: 'listings',
                label: (
                  <>
                    {phone ? 'Listings' : 'My listings'}
                    {(active.length > 0 || openBids > 0) && <span className={clsx('pn-seg__count', openBids > 0 && 'pn-seg__count--hot')}>{openBids > 0 ? `${openBids} bid${openBids === 1 ? '' : 's'}` : active.length}</span>}
                  </>
                ),
              },
              { id: 'trends', label: phone ? 'Trends' : 'History & demand' },
            ]}
          />
        )
      }
    >
      {!wizard && limit !== null && (
        // chunk 23 (B-234 d, C-5) — what this member can spend, on every tab (a phone hides the subtitle), with the way to ask
        <p className="pn-small pn-muted pn-canspend" data-testid="market-can-spend">
          <Wallet size={13} aria-hidden /> You can spend <b className="pn-dim">{wholeMoney(limit)}</b> of the pool’s {wholeMoney(g.finance.money)}.{' '}
          <button type="button" className="pn-inline-link" data-testid="market-ask-money" onClick={openSharedMoney}>
            {SHARED_WORDS.askForMoney}
          </button>
        </p>
      )}
      {wizard ? (
        <CreateListing
          key={wizardKey}
          g={g}
          seed={wizard}
          onCancel={() => setWizard(null)}
          onDone={(listingId) => {
            setWizard(null);
            setTab('listings');
            setFocusListing(listingId ?? null);
          }}
        />
      ) : tab === 'shop' ? (
        <ShopTab g={g} offerId={offerId} setOfferId={setOfferId} />
      ) : tab === 'supplies' ? (
        <SuppliesTab g={g} focusFood={focusFood} />
      ) : tab === 'listings' ? (
        <ListingsTab g={g} focusId={focusListing} onCreate={() => setWizard({})} />
      ) : (
        <TrendsTab g={g} />
      )}
    </PanelLayout>
  );
}
