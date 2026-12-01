/**
 * chunk 23 (ADR-0059; lane market) — what a player sees of the lane's fixes, end to end:
 * - O1: "What next?" leads with young being eaten, above bids (the owner: "Dying young first");
 * - O2: every shop card shows its verdict (the offer page's, for the best of the player's tanks);
 * - B-234 (e): Market › Supplies has the equipment kind chips;
 * - B-234 (l): on a phone held sideways a counter-offer's Send opens clear of the tab bar;
 * - O3 and B-234 (d), in a shared shop on the stub server (never the live one): the phone pill says "Shared · 2" and
 *   fits beside the speed buttons with the longest time; a member on "Asks first" sees what they can spend in the
 *   Market and on an offer, and "Ask for money" opens Shop money.
 * The listing wizard's landing on the price (B-234 (k)) is friction.spec's A-4 case; Claim all's guard (B-234 (o)) is
 * tests/sim/ui-c23-market-claimall.test.ts.
 */
import { test, expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { aq, openApp, quickGame, tid } from './helpers';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const SIDEWAYS = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const SHOTS = '/Volumes/Dev/Projects/AquariumGo-captain1/c23/shots-market';

/** Build a recipe (docs/SCENARIOS.md) and play it: the game opens on it, paused. */
async function play(page: Page, recipe: Record<string, unknown>): Promise<void> {
  await openApp(page);
  const r = await aq<{ ok: boolean; issues: { level: string; message: string }[] }>(page, 'scenario.play', { format: 'aquarium-go-scenario', version: 1, ...recipe });
  expect(r.ok, JSON.stringify(r.issues)).toBe(true);
  await page.waitForFunction(() => (window as unknown as { __AQ: { summary(): { screen: string } } }).__AQ.summary().screen === 'game');
  await aq(page, 'dev.setSpeed', 0);
}
const goHash = (page: Page, h: string) => page.evaluate((x) => void (location.hash = x), h);
const shot = (page: Page, name: string, info: TestInfo) => page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()?.width ?? 0}x${page.viewportSize()?.height ?? 0}-${info.project.name}.png` });

/** Guppy fry in their parents' tank (the parents eat them), and a listing with bids. */
const YOUNG_AND_BIDS = {
  name: 'c23 young and bids',
  shop: { money: 50_000, facility: 'specialty_shop', inventory: { foods: 'plenty' } },
  tanks: [
    { name: 'Sellers', size: 'g29', water: 'freshwater_tropical', animals: [{ species: 'neon_tetra', count: 6, names: ['Nia', 'Neo', 'Nell', 'Nox', 'Nim', 'Nat'] }] },
    { name: 'Guppy Parents', size: 'g29', water: 'freshwater_tropical', animals: [{ species: 'fancy_guppy', count: 6, sex: 'mixed' }], young: [{ species: 'fancy_guppy', stage: 'fry', count: 20 }] },
  ],
  market: { listings: [{ animals: ['Nia'], bids: 2 }] },
};

/** One tank with a male betta; the shop has another male betta and neon tetras. */
const BETTA_SHOP = {
  name: 'c23 verdicts',
  shop: { money: 5_000 },
  tanks: [{ name: 'Betta Home', size: 'g10', water: 'freshwater_tropical', animals: [{ species: 'betta', sex: 'male', names: ['Ember'] }] }],
  market: { clearStock: true, offers: [{ species: 'betta', sex: 'male' }, { species: 'neon_tetra', count: 6 }] },
};

function solo(device: typeof PHONE | null) {
  if (device) test.use(device);

  test('O1: What next? leads with the young being eaten, above the bids', async ({ page }, info) => {
    await play(page, YOUNG_AND_BIDS);
    await tid(page, 'hud-next').click();
    await expect(tid(page, 'next-sheet')).toBeVisible();
    const first = tid(page, 'next-action-0');
    await expect(first).toHaveAttribute('data-next-key', /^expiring:young:/);
    await expect(first.locator('.ag-next-item__title')).toHaveText('Look after the young');
    await expect(first.locator('.ag-next-item__where')).toHaveText('Guppy Parents');
    await expect(first.locator('.ag-next-item__why')).toContainText('the young here');
    // the bids come after it, in the same group
    const keys = await tid(page, 'next-sheet').locator('[data-next-key]').evaluateAll((els) => els.map((e) => e.getAttribute('data-next-key')));
    expect(keys.indexOf('expiring:bids')).toBeGreaterThan(0);
    await shot(page, 'o1-what-next', info);
  });

  test('O2: every shop card shows its verdict, and the offer agrees', async ({ page }, info) => {
    await play(page, BETTA_SHOP);
    await goHash(page, '#/market/shop');
    await expect(tid(page, 'panel-market')).toBeVisible();
    const stock = await aq<{ market: { stock: { id: string; speciesId: string }[] } }>(page, 'game');
    const bettaAt = stock.market.stock.findIndex((o) => o.speciesId === 'betta');
    const neonAt = stock.market.stock.findIndex((o) => o.speciesId === 'neon_tetra');
    const betta = tid(page, `shop-offer-${bettaAt}-verdict`);
    await expect(betta).toBeVisible();
    await expect(betta).toHaveAttribute('data-verdict', /^(high_risk|incompatible)$/);
    await expect(betta).toHaveText(/^(High risk|Incompatible)$/);
    // a word, an icon and a colour: not colour alone
    await expect(betta.locator('svg')).toHaveCount(1);
    await expect(betta).toHaveClass(/ag-verdict--danger/);
    // and it is in the card's name for a screen reader
    await expect(tid(page, `shop-offer-${bettaAt}`)).toHaveAttribute('aria-label', /(High risk|Incompatible) in Betta Home/);
    await expect(tid(page, `shop-offer-${neonAt}-verdict`)).toBeVisible();
    await shot(page, 'o2-shop-cards', info);
    // the offer's own page says the same for that tank
    const verdict = await betta.getAttribute('data-verdict');
    await tid(page, `shop-offer-${bettaAt}`).click();
    await expect(page.locator('.ag-fitbadge').first()).toHaveAttribute('data-fit', verdict!);
  });

  test('B-234 (e): Market › Supplies has the equipment kind chips', async ({ page }, info) => {
    await openApp(page);
    await quickGame(page, 'betta', { money: 3000 });
    await aq(page, 'act', 'tutorialSkip');
    await goHash(page, '#/market/supplies');
    const kinds = tid(page, 'supplies-equip-kinds');
    await kinds.scrollIntoViewIfNeeded();
    await expect(tid(page, 'supplies-equip-kind-all')).toHaveAttribute('aria-pressed', 'true');
    const all = await page.locator('[data-equip-kind]').count();
    expect(all).toBeGreaterThan(4);
    await tid(page, 'supplies-equip-kind-heater').click();
    await expect(tid(page, 'supplies-equip-kind-heater')).toHaveAttribute('aria-pressed', 'true');
    const shown = await page.locator('[data-equip-kind]').evaluateAll((els) => els.map((e) => e.getAttribute('data-equip-kind')));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(all);
    expect(new Set(shown)).toEqual(new Set(['heater']));
    await kinds.scrollIntoViewIfNeeded();
    await shot(page, 'e-supplies-kinds', info);
    await tid(page, 'supplies-equip-kind-all').click();
    await expect(page.locator('[data-equip-kind]')).toHaveCount(all);
  });
}

test.describe('Lane market on a computer (1440×900)', () => {
  solo(null);
});

test.describe('Lane market on a phone (390×844, touch)', () => {
  solo(PHONE);
});

test.describe('Lane market on a phone held sideways (844×390, touch)', () => {
  test.use(SIDEWAYS);

  test('B-234 (l): a counter-offer’s Send opens clear of the tab bar', async ({ page }, info) => {
    await openApp(page, '/?scenario=market-bids');
    await page.waitForFunction(() => (window as unknown as { __AQ: { summary(): { screen: string } } }).__AQ.summary().screen === 'game');
    await aq(page, 'dev.setSpeed', 0);
    await goHash(page, '#/market/listings');
    await expect(tid(page, 'panel-market')).toBeVisible();
    const counter = tid(page, 'bid-counter').first();
    await counter.scrollIntoViewIfNeeded();
    await counter.tap();
    const send = tid(page, 'bid-counter-send');
    await expect(send).toBeVisible();
    // once the form has come into view: Send above the tab bar, and a tap there reaches it (nothing over it)
    await expect
      .poll(() =>
        send.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const bar = document.querySelector('.ag-tabbar')!.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + 12, r.top + r.height / 2);
          return r.bottom <= bar.top && !!hit && el.contains(hit);
        }),
      )
      .toBe(true);
    // the amount is on screen too, under the panel's header
    const amount = page.getByRole('textbox', { name: 'Counter amount' }).or(page.getByLabel('Counter amount')).first();
    await expect(amount).toBeInViewport();
    await shot(page, 'l-counter-send', info);
    await send.tap();
    await expect.poll(() => aq<{ market: { listings: { bids: { status: string }[] }[] } }>(page, 'game').then((g) => g.market.listings.some((l) => l.bids.some((b) => b.status === 'countered')))).toBe(true);
  });
});

// ───────────── O3 and B-234 (d): a shared shop on the stub server (never the live one) ─────────────
// As friction-guide.spec's G-6 to G-8: two contexts signed in to the local Social stub, on the stub shop server.

const SOCIAL_KEY = 'aquarium-go.social.v1';
const clubFor = (info: TestInfo): string => (info.project.name === 'webkit' ? 'nano-tank' : 'reef-starter');
type Visit = { you: { id: string } | null; members: { id: string; here: boolean }[]; shopName: string };
const contexts: BrowserContext[] = [];

async function player(browser: Browser, name: string, club: string, opts: { owner?: boolean; phone?: boolean } = {}): Promise<Page> {
  const ctx = await browser.newContext(opts.phone ? PHONE : { viewport: { width: 1440, height: 900 } });
  contexts.push(ctx);
  const record = { email: `${name.toLowerCase()}@example.com`, displayName: name, joinedClubIds: [club], joinedMonths: { [club]: '2026-10' }, ...(opts.owner ? { owner: true } : {}) };
  await ctx.addInitScript(
    ([key, value]) => {
      try {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value);
        localStorage.setItem('aquarium-go.notify.v1', JSON.stringify({ quietHours: false }));
        localStorage.setItem('aquarium-go.ui-prefs.v1', JSON.stringify({ calmHud: false }));
      } catch {
        /* ignore */
      }
    },
    [SOCIAL_KEY, JSON.stringify(record)] as const,
  );
  const page = await ctx.newPage();
  await openApp(page);
  await quickGame(page, 'betta');
  await aq(page, 'act', 'tutorialSkip');
  return page;
}
const visit = (page: Page) => aq<Visit>(page, 'shared.visit');

async function inShop(page: Page): Promise<void> {
  await expect(tid(page, 'shared-strip')).toBeVisible({ timeout: 90_000 });
  const ok = tid(page, 'shared-first-time-ok');
  if (await ok.isVisible().catch(() => false)) await ok.click();
}
async function openClubCard(page: Page, club: string): Promise<void> {
  await goHash(page, '#/social/clubs');
  await expect(tid(page, `shared-card-${club}`)).toBeVisible({ timeout: 30_000 });
}
async function ownerOpens(page: Page, club: string): Promise<void> {
  await openClubCard(page, club);
  const card = tid(page, `shared-card-${club}`);
  await expect(card.getByTestId('shared-create').or(card.getByTestId('shared-open'))).toBeVisible({ timeout: 30_000 });
  if (await card.getByTestId('shared-open').isVisible()) {
    await card.getByTestId('shared-open').click();
  } else {
    await card.getByTestId('shared-create').click();
    await expect(page.getByText('New shared shop').first()).toBeVisible({ timeout: 20_000 });
    await tid(page, 'starter-card-betta').click();
    await tid(page, 'starter-confirm').click();
    await tid(page, 'name-input').fill('Sapphire');
    await tid(page, 'name-confirm').click();
  }
  await inShop(page);
}
async function memberOpens(page: Page, club: string): Promise<void> {
  await openClubCard(page, club);
  const open = tid(page, `shared-card-${club}`).getByTestId('shared-open');
  await expect(open).toBeVisible({ timeout: 30_000 });
  await open.tap();
  await inShop(page);
}

test.describe('Lane market in a shared shop: a member on a phone (390×844, touch)', () => {
  test.describe.configure({ mode: 'serial' });
  test.afterEach(async () => {
    for (const c of contexts.splice(0)) await c.close().catch(() => {});
  });

  test('O3 and B-234 (d): “Shared · 2” fits the phone’s top bar; an Asks-first member sees what they can spend', async ({ browser }, info) => {
    test.setTimeout(360_000);
    const club = clubFor(info);
    const ola = await player(browser, 'Ola', club, { owner: true });
    await ownerOpens(ola, club);
    const ben = await player(browser, 'Ben', club, { phone: true });
    await memberOpens(ben, club);
    const benId = (await visit(ben)).you!.id;
    await expect.poll(async () => (await visit(ola)).members.find((m) => m.id === benId)?.here, { timeout: 20_000 }).toBe(true);

    await test.step('O3: the pill says “Shared · 2”, and fits with the longest time and a two-figure count', async () => {
      await expect(tid(ben, 'shared-pill-tag')).toHaveText('Shared · 2');
      await shot(ben, 'o3-pill', info);
      for (const width of [390, 360]) {
        await ben.setViewportSize({ width, height: 844 });
        await ben.waitForTimeout(400);
        // the narrowest case, measured in one go (React draws over these at the next tick): "Shared · 12" over "12:59 PM"
        const b = await ben.evaluate(() => {
          const tag = document.querySelector<HTMLElement>('[data-testid="shared-pill-tag"]')!;
          const time = document.querySelector<HTMLElement>('.ag-shared-pill__time .ag-tabular, .ag-shared-pill__time .ag-clock-pill__day')!;
          const text = tag.firstChild as Text;
          const oldTag = text.data;
          const oldTime = time.textContent;
          text.data = 'Shared · 12';
          const crowded = tag.classList.contains('is-crowded');
          tag.classList.add('is-crowded'); // (as the pill draws ten or more)
          time.textContent = '12:59 PM';
          const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
          const pill = r('.ag-topbar .ag-shared-pill');
          const speedL = Math.min(r('.ag-topbar .ag-speed').left, r('[data-testid="hud-speed-0"]').left);
          const tagR = tag.getBoundingClientRect();
          const speedR = Math.max(r('.ag-topbar .ag-speed').right, r('[data-testid="hud-speed-10"]').right);
          const out = { pill: pill.right, pillL: pill.left, pillH: pill.height, speedL, speedR, money: r('[data-testid="hud-money"]').left, bell: r('[data-testid="hud-alerts"]').right, tagW: tag.scrollWidth, tagCW: tag.clientWidth, tagR: tagR.right };
          text.data = oldTag;
          if (!crowded) tag.classList.remove('is-crowded');
          time.textContent = oldTime;
          return out;
        });
        expect(b.pill, `at ${width}`).toBeLessThanOrEqual(b.speedL);
        expect(b.speedR, `at ${width}`).toBeLessThanOrEqual(b.money);
        expect(b.bell, `at ${width}`).toBeLessThanOrEqual(width);
        expect(b.tagR, `at ${width}: the tag inside the pill`).toBeLessThanOrEqual(b.pill);
        expect(b.tagW, `at ${width}: the tag isn't cut`).toBeLessThanOrEqual(b.tagCW + 1);
        expect(b.pillH, `at ${width}`).toBeLessThanOrEqual(48);
      }
      await ben.setViewportSize({ width: 390, height: 844 });
    });

    await test.step('B-234 (d): on Asks first, the Market and the offer say what Ben can spend, and Ask for money opens Shop money', async () => {
      if (!(await tid(ola, 'shared-menu').isVisible().catch(() => false))) await tid(ola, 'shared-strip').click();
      await tid(ola, `shared-tier-${benId}-ask`).click();
      await expect.poll(async () => (await aq(ben, 'game')).pool?.members?.[benId]?.tier, { timeout: 10_000 }).toBe('ask');
      await ola.keyboard.press('Escape');
      await goHash(ben, '#/market/shop');
      const line = tid(ben, 'market-can-spend');
      await expect(line).toBeVisible({ timeout: 20_000 });
      await expect(line).toContainText(/You can spend \$0 of the pool’s \$[\d,]+\./);
      await shot(ben, 'd-market-can-spend', info);
      // an offer the pool can pay for: the buy bar weighs it against Ben's $0
      const g = await aq<{ finance: { money: number }; market: { stock: { id: string; price: number }[] } }>(ben, 'game');
      const at = g.market.stock.findIndex((o) => o.price <= g.finance.money);
      expect(at).toBeGreaterThanOrEqual(0);
      await tid(ben, `shop-offer-${at}`).tap();
      await expect(ben.locator('.pn-buybar')).toContainText('You can spend $0');
      await expect(tid(ben, 'buy-offer')).toBeDisabled();
      const ask = tid(ben, 'offer-ask-money');
      await expect(ask).toHaveText('Ask for money');
      await shot(ben, 'd-offer-can-spend', info);
      await ask.tap();
      await expect(tid(ben, 'shared-money-sheet')).toBeVisible();
      await expect(tid(ben, 'shared-money-can')).toHaveText('You can spend $0.');
      await ben.keyboard.press('Escape');
      // back to Spends freely: the Market says "available" again, and the line goes
      if (!(await tid(ola, 'shared-menu').isVisible().catch(() => false))) await tid(ola, 'shared-strip').click();
      await tid(ola, `shared-tier-${benId}-free`).click();
      await expect.poll(async () => (await aq(ben, 'game')).pool?.members?.[benId]?.tier ?? 'free', { timeout: 10_000 }).toBe('free');
      await expect(tid(ben, 'market-can-spend')).toHaveCount(0);
    });
  });
});
