/**
 * chunk 23 (fit) — the main chunk was over its 4,000 kB limit, so the bell's drawer (src/ui/hud/AlertsPopover.tsx) is
 * its own chunk (src/ui/hud/TopBar.tsx). What a player sees doesn't change:
 * - its file is fetched before any press (a few seconds after the bar is up), and the bell opens it, on a computer and
 *   on a phone;
 * - after its file failed to load, the bell is as it was (closed) and the next press fetches the file again.
 */
import { test, expect, type Page } from '@playwright/test';
import { aq, openApp, quickGame, tid } from './helpers';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const;
/** The drawer's file on the dev server and in a production build. */
const ALERTS_FILE = /(\/hud\/AlertsPopover\.tsx|\/assets\/AlertsPopover-[\w-]+\.js)(\?.*)?$/;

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
