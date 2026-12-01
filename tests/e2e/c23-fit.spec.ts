/**
 * chunk 23 (fit) — the main chunk was over its 4,000 kB limit, so the bell's drawer (src/ui/hud/AlertsPopover.tsx) is
 * its own chunk (src/ui/hud/TopBar.tsx). What a player sees doesn't change:
 * - its file is fetched before any press (a few seconds after the bar is up), and the bell opens it, on a computer and
 *   on a phone;
 * - after its file failed to load, the bell is as it was (closed) and the next press fetches the file again.
 * Review 1 (finding 3): the tank picker (src/ui/hud/TankPicker.tsx, its own chunk) does the same after a failed load:
 * the ⌄ isn't left "on" over nothing, the next press fetches the file again, and the picker comes up styled.
 */
import { test, expect, type Page } from '@playwright/test';
import { aq, openApp, probe, quickGame, tid } from './helpers';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const;
/** The drawer's file on the dev server and in a production build. */
const ALERTS_FILE = /(\/hud\/AlertsPopover\.tsx|\/assets\/AlertsPopover-[\w-]+\.js)(\?.*)?$/;

/** The tank picker's file on the dev server and in a production build. */
const PICKER_FILE = /(\/hud\/TankPicker\.tsx|\/assets\/TankPicker-[\w-]+\.js)(\?.*)?$/;

/** A game past the guide, paused. */
async function game(page: Page): Promise<void> {
  await openApp(page);
  await quickGame(page, 'betta', { money: 3000 });
  await aq(page, 'act', 'tutorialSkip');
  await aq(page, 'dev.setSpeed', 0);
  await expect(tid(page, 'hud-alerts')).toBeVisible();
}

test.describe('the bell’s drawer, loaded on demand', () => {
  test('fetched before any press; the bell opens and closes it', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => {
      if (ALERTS_FILE.test(r.url())) asked.push(r.url());
    });
    await game(page);
    // nobody has pressed anything: the file comes anyway, so the first press is quick
    await expect.poll(() => asked.length, { timeout: 15_000 }).toBeGreaterThan(0);
    await tid(page, 'hud-alerts').click();
    await expect(tid(page, 'alerts-body')).toBeVisible();
    await expect(tid(page, 'hud-alerts')).toHaveAttribute('aria-expanded', 'true');
    await expect(tid(page, 'alerts-events')).toBeVisible();
    await tid(page, 'alerts-close').click();
    await expect(page.locator('.ag-alerts-pop')).toHaveCount(0);
    await expect(tid(page, 'hud-alerts')).toHaveAttribute('aria-expanded', 'false');
    // again, and Escape closes it
    await tid(page, 'hud-alerts').click();
    await expect(tid(page, 'alerts-body')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.ag-alerts-pop')).toHaveCount(0);
  });

  test('after its file failed to load, the bell stays usable and the next press fetches it again', async ({ page }) => {
    let refused = 0;
    await page.route(ALERTS_FILE, (r) => {
      refused++;
      return r.abort();
    });
    await game(page);
    await tid(page, 'hud-alerts').click();
    // the bell is as it was: closed, nothing half-open
    await expect(tid(page, 'hud-alerts')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.ag-alerts-pop')).toHaveCount(0);
    expect(refused).toBeGreaterThan(0);
    // the connection is back
    await page.unroute(ALERTS_FILE);
    await tid(page, 'hud-alerts').click();
    await expect(tid(page, 'alerts-body')).toBeVisible();
    await expect(tid(page, 'hud-alerts')).toHaveAttribute('aria-expanded', 'true');
    await tid(page, 'alerts-close').click();
    await expect(page.locator('.ag-alerts-pop')).toHaveCount(0);
    await tid(page, 'hud-alerts').click();
    await expect(tid(page, 'alerts-body')).toBeVisible();
  });
});

test.describe('the tank picker, loaded on demand', () => {
  test('after its file failed to load, the ⌄ is as it was and the next press fetches it again, styled', async ({ page }) => {
    let refused = 0;
    await page.route(PICKER_FILE, (r) => {
      refused++;
      return r.abort();
    });
    await openApp(page, '/?scenario=staffed-store');
    await page.waitForFunction(() => (window as unknown as { __AQ: { summary(): { screen: string } } }).__AQ.summary().screen === 'game', null, { timeout: 60_000 });
    await aq(page, 'dev.setSpeed', 0);
    await page.addStyleTag({ content: '[data-testid="lab-badge"] { display: none !important; }' });
    const order = await probe<string[]>(page, 'g.tankOrder');
    await aq(page, 'setUI', { view: 'tank', focusedTankId: order[0] });
    const btn = tid(page, 'tank-pick');
    await btn.click();
    // nothing half-open: the button isn't left "on", and no picker
    await expect.poll(() => refused).toBeGreaterThan(0);
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(btn).not.toHaveClass(/is-on/);
    await expect(tid(page, 'tank-picker')).toHaveCount(0);
    // a second press while the file still fails: the same, not stuck
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    // the connection is back
    await page.unroute(PICKER_FILE);
    await btn.click();
    const picker = tid(page, 'tank-picker');
    await expect(picker).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(picker.locator('[data-pick-row]')).toHaveCount(order.length);
    // styled (its rules are in the main stylesheet): a dropdown under the tank bar, on screen
    expect(await picker.evaluate((el) => getComputedStyle(el).position)).toBe('absolute');
    const box = (await picker.boundingBox())!;
    const bar = (await page.locator('.ag-tankbar').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    expect(box.width).toBeLessThanOrEqual(341);
    await tid(page, `tank-pick-${order[2]}`).click();
    await expect(picker).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __AQ: { ui(): { focusedTankId: string | null } } }).__AQ.ui().focusedTankId)).toBe(order[2]);
  });
});

test.describe('on a phone (390×844, touch)', () => {
  test.use(PHONE);

  test('a tap on the bell opens the drawer; its close closes it', async ({ page }) => {
    await game(page);
    await tid(page, 'hud-alerts').tap();
    await expect(tid(page, 'alerts-body')).toBeVisible();
    await tid(page, 'alerts-close').tap();
    await expect(page.locator('.ag-alerts-pop')).toHaveCount(0);
  });
});
