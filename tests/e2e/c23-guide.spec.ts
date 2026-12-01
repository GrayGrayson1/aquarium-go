/**
 * chunk 23 (ADR-0059), lane "guide" — what a player sees of the guide's fixes, end to end:
 * - B-234 (a), C-3, with B-232 (a)'s ×3: a waiting step sped up with the guide's "Speed up" drops back to normal speed
 *   as soon as the starter is in trouble, says so, and its button does what its line names ("Feed", where it said
 *   "Open Tanks"), then says to pick a food once the food is open; "Speed up" isn't offered meanwhile;
 * - B-234 (o): opening Find anything calls off the guide's put-away of the tank card its button opened; a swipe that
 *   starts on a reading while the water step is still to do counts as using the card (a tap on it doesn't); the
 *   guide's timers wait while the tab is hidden;
 * - B-232 (a): the water step counts the reading only while the card shows its Water tab; the seahorse's feed button
 *   names the tool rail's "Target", as the step's words do.
 */
import { test, expect, type Page } from '@playwright/test';
import { aq, openApp, tid } from './helpers';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

const cardStep = (page: Page) => page.evaluate(() => document.querySelector('section[data-testid="tutorial-card"]')?.getAttribute('data-step') ?? null);
const tutStep = async (page: Page) => (await aq<{ tutorial: { step: number } }>(page, 'summary')).tutorial.step;
const speedOf = async (page: Page) => (await aq<{ speed: number }>(page, 'summary')).speed;

async function guideGame(page: Page, starter = 'betta'): Promise<void> {
  await openApp(page);
  await aq(page, 'newGame', starter, 'Tester', 12345);
  await page.waitForFunction(() => (window as unknown as { __AQ: { summary(): { screen: string } } }).__AQ.summary().screen === 'game');
  await expect(tid(page, 'tutorial-card')).toHaveAttribute('data-step', 'meet');
}

async function toStep(page: Page, id: string): Promise<void> {
  for (let i = 0; i < 14; i++) {
    const now = await cardStep(page);
    if (now === id) return;
    await aq(page, 'act', 'tutorialAdvance');
    await expect.poll(async () => { const s = await cardStep(page); return !!s && s !== now; }).toBe(true);
  }
  await expect(tid(page, 'tutorial-card')).toHaveAttribute('data-step', id);
}

/** chunk 22 (G-2): how long the guide leaves the tank card its button opened, after the water step (GUIDE_CARD_MS). */
const TANK_CARD_MS = 3500;

/** `sel` stays on screen for `ms` of the page's own time (checked every 100 ms in the page), then asserted once. */
async function staysFor(page: Page, sel: string, ms: number): Promise<void> {
  const key = `stay${Math.random().toString(36).slice(2)}`;
  await page.evaluate(
    ([k, s2, span]) => {
      const w = window as unknown as { __stay?: Record<string, { start: number; gone: boolean }> };
      w.__stay ??= {};
      const rec = { start: performance.now(), gone: false };
      w.__stay[k] = rec;
      const id = window.setInterval(() => {
        const el = document.querySelector(s2);
        const r = el?.getBoundingClientRect();
        if (!el || !r || r.height < 2 || getComputedStyle(el).visibility === 'hidden') rec.gone = true;
        if (performance.now() - rec.start > span + 500) window.clearInterval(id);
      }, 100);
    },
    [key, sel, ms] as const,
  );
  const elapsed = () => page.evaluate((k) => performance.now() - (window as unknown as { __stay: Record<string, { start: number }> }).__stay[k].start, key);
  await expect.poll(elapsed, { timeout: ms + 60_000 }).toBeGreaterThanOrEqual(ms);
  expect(await page.evaluate((k) => (window as unknown as { __stay: Record<string, { gone: boolean }> }).__stay[k].gone, key), `${sel} went within ${ms} ms`).toBe(false);
  await expect(page.locator(sel)).toBeVisible();
}

/** The page reports itself hidden or visible (another tab), as a browser does. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/** C-3: the nursery step sped up by the guide, then the starter starving. */
async function starvingOnSpeedUp(page: Page): Promise<void> {
  await guideGame(page);
  await toStep(page, 'upgrade');
  await expect(tid(page, 'tutorial-card')).toContainText('Open Tanks'); // the step's own button while all is well
  await page.getByRole('button', { name: /Speed up/ }).click();
  await expect.poll(() => speedOf(page)).toBe(3);
  await expect(tid(page, 'tutorial-card')).toContainText('×3 until done');
  await aq(page, 'dev.setAllStats', { hunger: 96 });
}

test.describe('The guide’s waiting steps (1440×900)', () => {
  test('B-234 (a), C-3: the starter starving mid-step: ×3 ends, the line says why, and the button feeds', async ({ page }) => {
    await starvingOnSpeedUp(page);
    // ×3 dropped as soon as the tank said so (it used to run on while the betta starved), and the guide says so
    await expect.poll(() => speedOf(page), { timeout: 15_000 }).toBe(1);
    await expect(tid(page, 'coach-wait')).toContainText('Friends won’t visit until Tester is doing better. Tester is starving');
    await expect(tid(page, 'tutorial-card')).toContainText('Back to normal speed.');
    await expect(tid(page, 'tutorial-card')).not.toContainText('×3 until done');
    await expect(page.getByRole('button', { name: /Speed up/ })).toHaveCount(0);
    // the button does what the line names (it said "Open Tanks")
    const fix = tid(page, 'coach-wait-fix');
    await expect(fix).toHaveText('Feed');
    await expect(tid(page, 'tutorial-card')).not.toContainText('Open Tanks');
    await fix.click();
    await expect(page.locator('.ag-popover__title')).toHaveText('Feed the tank'); // the food picker, on Tester's tank
    await expect(tid(page, 'tutorial-hint')).toHaveText('Pick a food');
    await expect(fix).toHaveCount(0);
    await page.screenshot({ path: '/Volumes/Dev/Projects/AquariumGo-captain1/c23/shots-guide/c3-desktop-feed.png' });
  });

  test('B-234 (o): opening Find anything calls off the guide’s put-away of the tank card', async ({ page }) => {
    await guideGame(page);
    await toStep(page, 'water');
    await page.locator('[data-guide-showme]').click(); // "Open the tank card"
    await expect(tid(page, 'tank-card')).toBeVisible();
    await expect(page.locator('.ag-coach-pill')).toContainText('A leaf to lounge on'); // the reading counted: done
    await tid(page, 'hud-find').click();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    await staysFor(page, '[data-testid="tank-card"]', TANK_CARD_MS + 2000);
    await page.keyboard.press('Escape');
    await staysFor(page, '[data-testid="tank-card"]', 1500);
  });

  test('B-234 (o): the guide’s timers wait while the tab is hidden', async ({ page }) => {
    await guideGame(page);
    await toStep(page, 'water');
    await page.locator('[data-guide-showme]').click(); // "Open the tank card"
    await expect(tid(page, 'tank-card')).toBeVisible();
    await setHidden(page, true);
    // hidden past the reading's 2.5 s and the card's 3.5 s: neither counted (they used to run on unseen)
    await page.waitForTimeout(7000);
    expect(await tutStep(page)).toBe(3);
    await expect(tid(page, 'tank-card')).toBeVisible();
    await setHidden(page, false);
    // back on screen: the reading counts, then the card goes, and the next step shows
    await expect.poll(() => tutStep(page), { timeout: 15_000 }).toBe(4);
    await expect(tid(page, 'tank-card')).toBeHidden({ timeout: 15_000 });
    await expect(tid(page, 'tutorial-card')).toHaveAttribute('data-step', 'habitat');
  });

  test('B-232 (a): the water step counts the reading only while the card shows its Water tab', async ({ page }) => {
    await guideGame(page);
    await toStep(page, 'water');
    await page.locator('[data-guide-showme]').click(); // "Open the tank card"
    await expect(tid(page, 'tank-card')).toBeVisible();
    await page.locator('[data-testid="tank-card"] [role="tab"][data-tab="gear"]').click();
    await page.waitForTimeout(4500); // past the reading's 2.5 s, on Equipment
    expect(await tutStep(page)).toBe(3);
    // the spotlight shows where the readings are
    await expect(tid(page, 'guide-spotlight-ring')).toBeVisible();
    await page.locator('[data-testid="tank-card"] [role="tab"][data-tab="water"]').click();
    await expect.poll(() => tutStep(page), { timeout: 15_000 }).toBe(4);
  });

  test('B-232 (a): the seahorse’s feed step names the tool rail’s “Target”, and its button opens it', async ({ page }) => {
    await guideGame(page, 'lined_seahorse');
    await toStep(page, 'feed');
    await expect(tid(page, 'tutorial-card')).toContainText('Click Target and offer frozen mysis');
    await expect(tid(page, 'tool-target-feed')).toContainText('Target');
    const btn = page.locator('[data-guide-showme]');
    await expect(btn).toHaveText('Open Target');
    await btn.click();
    await expect(tid(page, 'tutorial-hint')).toHaveText('Pick a food');
  });
});

test.describe('The guide on a phone (390×844, touch)', () => {
  test.use(PHONE);

  test('B-234 (a), C-3: on a phone too, ×3 ends and the button feeds', async ({ page }) => {
    await guideGame(page);
    await toStep(page, 'upgrade');
    await page.getByRole('button', { name: /Speed up/ }).tap();
    await expect.poll(() => speedOf(page)).toBe(3);
    await aq(page, 'dev.setAllStats', { hunger: 96 });
    await expect.poll(() => speedOf(page), { timeout: 15_000 }).toBe(1);
    await expect(tid(page, 'coach-wait-fix')).toHaveText('Feed');
    await page.screenshot({ path: '/Volumes/Dev/Projects/AquariumGo-captain1/c23/shots-guide/c3-phone-feed.png' });
    await tid(page, 'coach-wait-fix').tap();
    await expect(tid(page, 'tutorial-hint')).toHaveText('Pick a food');
    await page.screenshot({ path: '/Volumes/Dev/Projects/AquariumGo-captain1/c23/shots-guide/c3-phone-picker.png' });
  });

  test('B-234 (o): a swipe that starts on a reading while the water step is still to do is use: the card stays', async ({ page }) => {
    await guideGame(page);
    await toStep(page, 'water');
    await page.locator('[data-guide-showme]').tap(); // "Open the tank card"
    await expect(tid(page, 'tank-card')).toBeVisible();
    // a finger down on the reading, moving up the card (the browser takes it for a scroll), all while the step is to do
    const stepAtSwipe = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('[data-testid="tank-card"] [data-param]')!;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const at = (type: string, dy: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y + dy }));
      at('pointerdown', 0);
      at('pointermove', -6);
      at('pointermove', -40);
      at('pointercancel', -40);
      return (window as unknown as { __AQ: { summary(): { tutorial: { step: number } } } }).__AQ.summary().tutorial.step;
    });
    expect(stepAtSwipe, 'the swipe landed while the water step was still to do').toBe(3);
    await expect(page.locator('.ag-coach-pill')).toContainText('A leaf to lounge on'); // the reading counted: done
    await staysFor(page, '[data-testid="tank-card"]', TANK_CARD_MS + 2000);
  });

  test('B-234 (o): a tap on the reading (no move) is still the step, not use: the card goes', async ({ page }) => {
    await guideGame(page);
    await toStep(page, 'water');
    await page.locator('[data-guide-showme]').tap();
    await expect(tid(page, 'tank-card')).toBeVisible();
    const stepAtTap = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('[data-testid="tank-card"] [data-param]')!;
      const r = el.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, composed: true, pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      el.dispatchEvent(new PointerEvent('pointerdown', o));
      el.dispatchEvent(new PointerEvent('pointermove', { ...o, clientY: o.clientY + 3 }));
      el.dispatchEvent(new PointerEvent('pointerup', { ...o, clientY: o.clientY + 3 }));
      return (window as unknown as { __AQ: { summary(): { tutorial: { step: number } } } }).__AQ.summary().tutorial.step;
    });
    expect(stepAtTap).toBe(3);
    await expect(page.locator('.ag-coach-pill')).toContainText('A leaf to lounge on');
    await expect(tid(page, 'tank-card')).toBeHidden({ timeout: 15_000 });
    await expect(tid(page, 'tutorial-card')).toHaveAttribute('data-step', 'habitat');
  });
});
