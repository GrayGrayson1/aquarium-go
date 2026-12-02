/**
 * chunk 23 (ADR-0059, BACKLOG B-234), the "misc" lane, end to end:
 * - (h) B-21: over an open phone sheet the toasts come one at a time (two covered the last 110 px of its list), and
 *   the one held back is not lost, however long the first stays up;
 * - (j) B-17: Settings › Play & access lists the keyboard shortcuts on a computer (not on a phone);
 * - (l) A-7/B-1: on a phone held sideways the creature card's header is the name alone; the portrait, the species
 *   and the chips lead the scrolling body, which gets the room;
 * - (o i) the Livestock list's remembered place applies on the way back from an animal's card, not to a Livestock
 *   opened much later;
 * - (o ii) after the tour's file failed to load once, the next "Show me around" fetches it again.
 */
import { test, expect, type Page } from '@playwright/test';
import { aq, openApp, probe, quickGame, tid } from './helpers';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const;
const SIDEWAYS = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const;

/** A game past the guide, paused. */
async function game(page: Page): Promise<void> {
  await openApp(page);
  await quickGame(page, 'betta', { money: 3000 });
  await aq(page, 'act', 'tutorialSkip');
  await aq(page, 'dev.setSpeed', 0);
  await expect(tid(page, 'tank-open-card')).toBeVisible();
}

const goHash = (page: Page, h: string) => page.evaluate((x) => void (location.hash = x), h);
const starterId = (page: Page) => probe<string>(page, `Object.values(g.creatures).find((c) => c.status === 'alive').id`);
const uiToast = (page: Page, text: string, kind: string) =>
  page.evaluate(([t, k]) => (window as unknown as { __AQ: { ui(): { toast(t: string, k: string): void } } }).__AQ.ui().toast(t, k), [text, kind] as const);
const toasts = (page: Page) => page.locator('[data-testid="toast"]');
/** The new game's own toasts ("Welcome home…") gone, so the count is ours. */
const quiet = (page: Page) => expect(toasts(page)).toHaveCount(0, { timeout: 30_000 });

test.describe('B-21: toasts over a phone sheet (390×844, touch)', () => {
  test.use(PHONE);

  test('one at a time over the open sheet; the next comes when it goes', async ({ page }) => {
    await game(page);
    await goHash(page, '#/livestock');
    await expect(tid(page, 'panel-livestock')).toBeVisible();
    await quiet(page);
    await uiToast(page, 'Kofi dropped by and left a twelve dollar tip', 'info');
    await uiToast(page, 'Sold two java ferns for eight dollars', 'info');
    await expect(toasts(page)).toHaveCount(1);
    await page.waitForTimeout(600); // (the second would have come at once)
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page)).toContainText('Kofi dropped by');
    // the toast stands over the foot of the sheet's list, clear of the tab bar
    const r = await page.evaluate(() => {
      const t = document.querySelector('[data-testid="toast"]')!.getBoundingClientRect();
      const bar = document.querySelector('[data-testid="nav-tabbar"]')!.getBoundingClientRect();
      const sheet = document.querySelector('[data-testid="panel-livestock"]')!.getBoundingClientRect();
      return { bottom: t.bottom, bar: bar.top, sheetTop: sheet.top, top: t.top };
    });
    expect(r.bottom).toBeLessThanOrEqual(r.bar);
    expect(r.top).toBeGreaterThan(r.sheetTop);
    await toasts(page).getByRole('button', { name: 'Dismiss' }).tap();
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page)).toContainText('Sold two java ferns');
    // with the sheet closed, two again
    await page.getByRole('button', { name: /^Close/ }).first().tap();
    await expect(tid(page, 'panel-livestock')).toBeHidden();
    await uiToast(page, 'Fed the tank', 'info');
    await expect(toasts(page)).toHaveCount(2);
  });

  test('news held back by the sheet is not lost while the first toast stays up', async ({ page }) => {
    await game(page);
    await goHash(page, '#/livestock');
    await expect(tid(page, 'panel-livestock')).toBeVisible();
    await quiet(page);
    // danger news, and routine news behind it
    await uiToast(page, 'The heater in the Starter tank has stopped working. The water will cool towards the room’s temperature until it is fixed or replaced.', 'danger');
    await uiToast(page, 'Kofi dropped by and left a twelve dollar tip', 'info');
    await expect(toasts(page)).toHaveCount(1);
    // (the pointer rests on the danger toast, which holds it up however long the wait below takes on a busy machine:
    // its own lifetime, about 11.3 s, left Playwright under 2 s; review 1, finding 9)
    await toasts(page).hover();
    // past the 9 s after which routine news that never showed is dropped (it is in the log)
    await page.waitForTimeout(9_600);
    await expect(toasts(page)).toContainText('heater');
    await expect(toasts(page).filter({ hasText: 'Kofi dropped by' })).toHaveCount(0);
    await toasts(page).getByRole('button', { name: 'Dismiss' }).tap();
    await expect(toasts(page).filter({ hasText: 'Kofi dropped by' })).toHaveCount(1);
  });
});

test.describe('B-21: a computer keeps three (1440×900)', () => {
  test('two toasts with a panel open are both on screen', async ({ page }) => {
    await game(page);
    await goHash(page, '#/livestock');
    await expect(tid(page, 'panel-livestock')).toBeVisible();
    await quiet(page);
    await uiToast(page, 'Kofi dropped by and left a twelve dollar tip', 'info');
    await uiToast(page, 'Sold two java ferns for eight dollars', 'info');
    await expect(toasts(page)).toHaveCount(2);
  });
});

test.describe('B-17: the keyboard shortcuts in Settings', () => {
  test('a computer: Play & access lists the keys, from Space to the decorating arrows', async ({ page }) => {
    await game(page);
    await goHash(page, '#/settings/play');
    const keys = tid(page, 'settings-keys');
    await keys.scrollIntoViewIfNeeded();
    await expect(keys).toBeVisible();
    await expect(keys).toContainText('Pause or play');
    await expect(keys).toContainText('Open or close the tank card');
    await expect(keys).toContainText('Find anything');
    await expect(keys.locator('kbd', { hasText: /^Space$/ }).first()).toBeVisible();
    await expect(keys.locator('kbd', { hasText: /^(⌘K|Ctrl\+K)$/ })).toHaveCount(1);
    await expect(keys.locator('kbd', { hasText: /^T$/ }).first()).toBeVisible();
    // and the keys do what the list says
    await page.keyboard.press('Escape');
    await expect(tid(page, 'panel-settings')).toBeHidden();
    await page.keyboard.press('t');
    await expect(tid(page, 'tank-card')).toBeVisible();
  });

  test.describe('a phone', () => {
    test.use(PHONE);
    test('has no keyboard list', async ({ page }) => {
      await game(page);
      await goHash(page, '#/settings/play');
      await expect(tid(page, 'settings-tab-display')).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('Camera sensitivity').first()).toBeAttached();
      await expect(tid(page, 'settings-keys')).toHaveCount(0);
    });
  });
});

/** The creature card's header and scrolling body, once the sheet rests. */
async function cardParts(page: Page) {
  const card = tid(page, 'creature-card');
  await expect(card).toBeVisible();
  await expect.poll(async () => { const a = (await card.boundingBox())!.y; await page.waitForTimeout(150); return Math.abs((await card.boundingBox())!.y - a); }).toBeLessThan(0.5);
  return page.evaluate(() => {
    const card = document.querySelector('[data-testid="creature-card"]')!;
    const head = card.querySelector('.ag-sheet__head')!.getBoundingClientRect();
    const body = card.querySelector('.ag-sheet__body')!.getBoundingClientRect();
    const bar = document.querySelector('[data-testid="nav-tabbar"]')?.getBoundingClientRect();
    // the body's room on screen: from its top to the tab bar (which floats over a phone sheet's foot)
    const floor = bar && bar.height > 0 ? Math.min(body.bottom, bar.top) : body.bottom;
    return { head: head.height, body: floor - body.top, portraitInHead: !!card.querySelector('.ag-sheet__head .ag-chead__art'), detailsInBody: !!card.querySelector('.ag-sheet__body [data-testid="creature-card-details"] .ag-chead__art') };
  });
}

test.describe('A-7/B-1: the creature card on a phone held sideways (844×390, touch)', () => {
  test.use(SIDEWAYS);

  test('only the name stays in the header; the rest scrolls with the body, which gets the room', async ({ page }) => {
    await game(page);
    await goHash(page, `#/livestock/animal/${await starterId(page)}`);
    const p = await cardParts(page);
    expect(p.portraitInHead).toBe(false);
    expect(p.detailsInBody).toBe(true);
    await expect(tid(page, 'creature-card').locator('.ag-sheet__head [data-testid="creature-name"]')).toHaveText(/.+/);
    // it was a 111 px header over about 125 px of body
    expect(p.head, 'header').toBeLessThanOrEqual(64);
    expect(p.body, 'body').toBeGreaterThanOrEqual(170);
    // the details are the body's first lines, and the card's actions follow them
    await expect(tid(page, 'creature-card-details')).toBeInViewport();
    await expect(tid(page, 'creature-card').locator('.ag-cactions')).toBeAttached();
  });
});

test.describe('A-7/B-1: upright and on a computer the creature card is unchanged', () => {
  for (const [name, use] of [['390×844', PHONE], ['1440×900', { viewport: { width: 1440, height: 900 } }]] as const) {
    test.describe(name, () => {
      test.use(use);
      test('the portrait and chips stay in the header', async ({ page }) => {
        await game(page);
        await goHash(page, `#/livestock/animal/${await starterId(page)}`);
        const p = await cardParts(page);
        expect(p.portraitInHead).toBe(true);
        expect(p.detailsInBody).toBe(false);
        await expect(tid(page, 'creature-card-details')).toHaveCount(0);
      });
    });
  }
});

test.describe('B-234 o (i): the Livestock list comes back only from an animal’s card', () => {
  test.use(PHONE);
  const search = (page: Page) => page.getByRole('textbox', { name: 'Search livestock by name, species, morph or trait' });

  test('Back from the card restores the search; a Livestock opened later starts fresh', async ({ page }) => {
    await game(page);
    await goHash(page, '#/livestock');
    await expect(tid(page, 'panel-livestock')).toBeVisible();
    await search(page).fill('betta');
    const row = page.locator('.pn-lsrow__main').first();
    await row.tap();
    await expect(tid(page, 'creature-card')).toBeVisible();
    await expect(tid(page, 'panel-livestock')).toHaveCount(0);
    // Back from the card: the list as it was
    await page.goBack();
    await expect(tid(page, 'panel-livestock')).toBeVisible();
    await expect(search(page)).toHaveValue('betta');
    // again, but this time the card is closed with its X, and Livestock opened from the dock a while later
    await page.locator('.pn-lsrow__main').first().tap();
    await expect(tid(page, 'creature-card')).toBeVisible();
    await page.getByRole('button', { name: 'Close Creature card' }).tap();
    await expect(tid(page, 'creature-card')).toBeHidden();
    await page.waitForTimeout(2_000);
    await tid(page, 'dock-livestock').tap();
    await expect(tid(page, 'panel-livestock')).toBeVisible();
    await expect(search(page)).toHaveValue('');
  });
});

/** The tour's file on the dev server and in a production build (as friction.spec). */
const TOUR_FILE = /(\/tutorial\/Tour\.tsx|\/assets\/Tour-[\w-]+\.js)(\?.*)?$/;

test.describe('B-234 o (ii): the tour after a failed load', () => {
  test('the next “Show me around” fetches the tour again', async ({ page }) => {
    let refused = 0;
    await page.route(TOUR_FILE, (r) => {
      refused++;
      return r.abort();
    });
    await game(page);
    const start = async () => {
      await goHash(page, '#/settings/play');
      await page.getByRole('button', { name: 'Show me around' }).click();
    };
    await start();
    await expect(tid(page, 'toast').filter({ hasText: 'The tour didn’t load. Check your connection, then try again.' }).first()).toBeVisible();
    await expect.poll(() => aq<boolean>(page, 'tourRunning')).toBe(false);
    expect(refused).toBeGreaterThan(0);
    // the connection is back
    await page.unroute(TOUR_FILE);
    await start();
    await expect(tid(page, 'tour-card')).toBeVisible();
    expect(await aq<boolean>(page, 'tourRunning')).toBe(true);
  });
});
