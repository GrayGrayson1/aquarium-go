/**
 * chunk 23 (ADR-0059, BACKLOG B-234 b, c and n) — Build › Tanks' "Buy & place" on a phone (390×844, touch), where the
 * play-test met it (finding C-4, C-9):
 * - the placement starts on a free spot (Place here at once) instead of the first tank, where every spot was "Too
 *   close"; the bar says the room moves with two fingers; the room's "Facility map" (which left the placement for
 *   Operations › Map) is "Free spot" while placing;
 * - Build reached from a shop offer says the size its animals need and marks the sizes that fit them; the placed tank
 *   goes back to the offer, as Quick buy does;
 * - the ghost's label draws under an open sheet (as the room's dots do since chunk 22).
 * On a computer (1440×900) the placement starts on a free spot too, with the camera on it; a mouse then clicks it.
 */
import { test, expect, type Page, type Locator } from '@playwright/test';
import { aq, openApp, probe, quickGame, tid } from './helpers';

/** A new game past the guide, paused, with money for a second tank. */
async function freshGame(page: Page): Promise<void> {
  await openApp(page);
  await quickGame(page, 'betta', { unlockAll: false, money: 300 });
  await aq(page, 'act', 'tutorialSkip');
  await aq(page, 'dev.setSpeed', 0);
  await expect(tid(page, 'tank-open-card')).toBeVisible();
}

/** Build › Tanks › the 10 gallon's Buy & place. */
async function buyAndPlace(page: Page): Promise<void> {
  const b = tid(page, 'build-tank-g10');
  await b.scrollIntoViewIfNeeded();
  await b.tap();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __AQ: { ui(): { tool: string } } }).__AQ.ui().tool)).toBe('tank_place');
}

/**
 * Wait for the camera's glide to the free spot to end (about 1.2 s, longer on a loaded machine), then tap: the ghost's
 * label and its Place here ride with the room until then, and Playwright won't tap a moving button ("element is not
 * stable"; review 1, finding 9). Settled: the same place, to half a pixel, 250 ms apart.
 */
async function tapWhenSettled(page: Page, l: Locator): Promise<void> {
  const at = () => l.evaluate((el: HTMLElement) => { const r = el.getBoundingClientRect(); return [r.x, r.y]; }).catch(() => null);
  await expect
    .poll(
      async () => {
        const a = await at();
        await page.waitForTimeout(250);
        const b = await at();
        return !!a && !!b && Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  await l.tap();
}

/** Is the element what a tap at its centre would land on? (it may take no taps: let it, for the question) */
function onTop(l: Locator): Promise<boolean> {
  return l.evaluate((el: HTMLElement) => {
    const was = el.style.pointerEvents;
    el.style.pointerEvents = 'auto';
    const r = el.getBoundingClientRect();
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    el.style.pointerEvents = was;
    return !!h && (h === el || el.contains(h));
  });
}

test.describe('Buy & place on a phone (390×844, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test('C-4: the placement starts on a free spot, says how the room moves, and Place here buys the tank', async ({ page }) => {
    await freshGame(page);
    await tid(page, 'dock-build').tap();
    await expect(tid(page, 'panel-build')).toBeVisible();
    await buyAndPlace(page);
    const hint = tid(page, 'placement-hint');
    await expect(hint).toContainText('10 Gallon fits here');
    await expect(tid(page, 'placement-confirm')).toBeVisible();
    const bar = page.locator('.ag-toolhint');
    await expect(bar).toContainText('two fingers move the room');
    // "Free spot" takes the place of "Facility map", which led away to Operations › Map
    await expect(tid(page, 'room-free-spot')).toBeVisible();
    await expect(tid(page, 'room-free-spot')).toHaveText('Free spot');
    await expect(tid(page, 'room-facility-map')).toHaveCount(0);
    await tapWhenSettled(page, tid(page, 'placement-confirm'));
    await expect.poll(() => probe<number>(page, 'g.tankOrder.length')).toBe(2);
    // the map is back once the placement is over
    await aq(page, 'setUI', { panel: null, view: 'facility' });
    await expect(tid(page, 'room-facility-map')).toHaveCount(1);
    await expect(tid(page, 'room-free-spot')).toHaveCount(0);
  });

  test('C-4: Free spot brings the ghost back to a spot that fits after a tap elsewhere', async ({ page }) => {
    await freshGame(page);
    await tid(page, 'dock-build').tap();
    await buyAndPlace(page);
    const hint = tid(page, 'placement-hint');
    await expect(hint).toContainText('fits here');
    // a tap on the floor near the bottom of the room: the ghost goes there (whatever that spot says, it's the tap's)
    await page.touchscreen.tap(80, 560);
    await expect(hint).not.toContainText('fits here');
    await tid(page, 'room-free-spot').tap();
    await expect(hint).toContainText('10 Gallon fits here');
    await expect(tid(page, 'placement-confirm')).toBeVisible();
  });

  test('C-9 and C-4: from an offer, Build says the size the animals need, and the placed tank goes back to the offer', async ({ page }) => {
    await freshGame(page);
    await aq(page, 'dev.addShopOffer', 'white_cloud_minnow', { count: 6, price: 20 });
    const offerId = await probe<string>(page, 'g.market.stock[0].id');
    await tid(page, 'dock-market').tap();
    await tid(page, 'shop-offer-0').tap();
    const link = page.getByText('Set up a cool-water tank').first();
    await link.scrollIntoViewIfNeeded();
    await link.tap();
    await expect(tid(page, 'panel-build')).toBeVisible();
    const line = tid(page, 'build-tanks-need');
    await expect(line).toContainText(/White Cloud Mountain \w+ need at least \d+ gallons as adults\./);
    const min = Number((await line.innerText()).match(/at least (\d+) gallons/)![1]);
    for (const [tier, gal] of [['g5', 5], ['g10', 10], ['g20L', 20]] as const) {
      const fits = tid(page, `build-tank-fits-${tier}`);
      if (gal >= min) await expect(fits).toHaveText('Big enough');
      else await expect(fits).toHaveCount(0);
    }
    await buyAndPlace(page);
    await expect(tid(page, 'placement-confirm')).toBeVisible();
    await tapWhenSettled(page, tid(page, 'placement-confirm'));
    await expect.poll(() => probe<number>(page, 'g.tankOrder.length')).toBe(2);
    await expect(tid(page, 'panel-market')).toBeVisible();
    await expect.poll(() => page.evaluate(() => location.hash)).toContain(offerId);
    const newTank = await probe<string>(page, 'g.tankOrder[1]');
    expect(await page.evaluate(() => (window as unknown as { __AQ: { ui(): { focusedTankId: string } } }).__AQ.ui().focusedTankId)).toBe(newTank);
  });

  test('B-234 (n): the ghost’s label draws under an open sheet', async ({ page }) => {
    await freshGame(page);
    await tid(page, 'dock-build').tap();
    await buyAndPlace(page);
    const hint = tid(page, 'placement-hint');
    await expect(hint).toBeVisible();
    await expect.poll(() => onTop(hint)).toBe(true); // over the room, it shows (and Place here takes the tap)
    await aq(page, 'setUI', { panel: 'tanks' });
    await expect(tid(page, 'panel-tanks')).toBeVisible();
    await expect(hint).toBeAttached(); // (the placement is still on: the sheet is over it)
    await expect.poll(() => onTop(hint)).toBe(false);
  });
});

test.describe('Buy & place on a computer (1440×900)', () => {
  test('C-4: the placement starts on a free spot there too, before the pointer reaches the room; Free spot is the chip', async ({ page }) => {
    await freshGame(page);
    await tid(page, 'dock-build').click();
    await expect(tid(page, 'panel-build')).toBeVisible();
    const b = tid(page, 'build-tank-g10');
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __AQ: { ui(): { tool: string } } }).__AQ.ui().tool)).toBe('tank_place');
    // the pointer is still on the panel: the ghost is on the spot the game picked, and it fits
    const hint = tid(page, 'placement-hint');
    await expect(hint).toContainText('10 Gallon — click to buy kit');
    await expect(hint).toContainText('✓');
    await expect(tid(page, 'placement-confirm')).toHaveCount(0); // (a mouse clicks the spot: no Place here button)
    await expect(tid(page, 'room-free-spot')).toBeVisible();
    await expect(tid(page, 'room-facility-map')).toHaveCount(0);
    await tid(page, 'room-free-spot').click();
    await expect(hint).toContainText('10 Gallon — click to buy kit');
    // Escape ends it with nothing bought, and the map chip is back
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __AQ: { ui(): { tool: string } } }).__AQ.ui().tool)).toBe('none');
    expect(await probe<number>(page, 'g.tankOrder.length')).toBe(1);
  });
});
