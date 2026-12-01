/**
 * chunk 23 (ADR-0059), the tank lane — what a player sees, on a computer and on a phone:
 * - B-234 f (B-19): a tank in Danger names its problem once in the tank card's header (a stuck heater was three
 *   lines), with its fix link;
 * - B-234 g (B-20): the Equipment tab says at its top that a unit has failed, and its link brings the unit's row (its
 *   Repair, its switch) into view, glowing, past the Automation rows;
 * - B-234 i (B-22): the keeper line opens Staff on that keeper's card; a tank with no keeper says so and goes to the
 *   aquarist's "Change tanks";
 * - IDEAS 6 (B-6): the tank bar's picker lists every tank, by pointer, touch and keyboard, with a search from eight
 *   tanks; the arrows and [ ] are unchanged.
 */
import { test, expect, type Page, type Locator } from '@playwright/test';
import { aq, openApp, probe, tid } from './helpers';

/** A built-in scenario, paused, in the tank view, on the tank called `name`. */
async function scenario(page: Page, id: string, name?: string): Promise<string> {
  await openApp(page, `/?scenario=${id}`);
  await page.waitForFunction(() => (window as unknown as { __AQ: { summary(): { screen: string } } }).__AQ.summary().screen === 'game', null, { timeout: 60_000 });
  await aq(page, 'dev.setSpeed', 0);
  // (the scenario lab's own badge, a dev tool players never see, sits under the tank bar on a phone, over the top of the
  // picker and the tank card's header: out of the way here)
  await page.addStyleTag({ content: '[data-testid="lab-badge"] { display: none !important; }' });
  const tankId = await probe<string>(page, name ? `Object.values(g.tanks).find((t) => t.name === ${JSON.stringify(name)}).id` : 'g.tankOrder[0]');
  await aq(page, 'setUI', { view: 'tank', focusedTankId: tankId });
  await expect(tid(page, 'tank-open-card')).toBeVisible();
  return tankId;
}

const focusedTank = (page: Page) => page.evaluate(() => (window as unknown as { __AQ: { ui(): { focusedTankId: string | null } } }).__AQ.ui().focusedTankId);

/** The element is on screen (inside the viewport) and glowing. */
async function expectGlowInView(l: Locator): Promise<void> {
  await expect(l).toBeInViewport({ ratio: 0.5 });
  await expect(l).toHaveClass(/ag-glow/);
}

function suite(touch: boolean) {
  const press = (l: Locator) => (touch ? l.tap() : l.click());

  test('B-19: a stuck heater is one line in the tank card’s header, with Switch it off', async ({ page }) => {
    await scenario(page, 'heater-stuck', 'Planted Tetras');
    await press(tid(page, 'tank-open-card'));
    const lines = tid(page, 'tank-card').locator('[data-testid="tank-issue"]');
    await expect(lines.first()).toBeVisible();
    // the attention list behind it still has its three heater lines: the card shows them as one
    expect(await probe<number>(page, `Object.values(g.tanks).find((t) => t.name === 'Planted Tetras').equipment.filter((e) => e.failed).length`)).toBe(1);
    await expect(lines).toHaveCount(1);
    await expect(lines.first()).toContainText(/heater stuck on/i);
    await expect(tid(page, 'tank-more-issues')).toHaveCount(0);
    const fix = tid(page, 'tank-fix-0');
    await expect(fix).toHaveText(/Switch it off/);
    await press(fix);
    // it still goes where it went: the heater's row on the Equipment tab
    const heater = await probe<string>(page, `Object.values(g.tanks).find((t) => t.name === 'Planted Tetras').equipment.find((e) => e.failed).id`);
    await expect(tid(page, 'tank-card').locator(`[data-fix="equip-${heater}"]`)).toBeInViewport({ ratio: 0.5 });
  });

  test('B-20: the Equipment tab names the failed unit at its top, and “Jump to it” brings its row into view, glowing', async ({ page }) => {
    const tankId = await scenario(page, 'heater-stuck', 'Planted Tetras');
    await page.evaluate((t) => { location.hash = `#/tanks/${t}/equipment`; }, tankId);
    await expect(tid(page, 'tank-card')).toBeVisible();
    const heater = await probe<string>(page, `g.tanks[${JSON.stringify(tankId)}].equipment.find((e) => e.failed).id`);
    const note = tid(page, 'tank-gear-failed');
    await expect(note).toBeVisible();
    await expect(note).toContainText('100 W Aquarium Heater is stuck on');
    // above the Automation rows (the approved order stays: Automation, then Equipment)
    // (both boxes read in one frame: on a phone the sheet is still sliding up)
    const order = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="tank-card"]')!;
      const note = card.querySelector('[data-testid="tank-gear-failed"]')!.getBoundingClientRect();
      const auto = card.querySelector('[data-fix="automation"]')!.getBoundingClientRect();
      return { noteBottom: note.bottom, autoTop: auto.top };
    });
    expect(order.noteBottom).toBeLessThanOrEqual(order.autoTop + 1);
    const row = tid(page, 'tank-card').locator(`[data-fix="equip-${heater}"]`);
    if (touch) await expect(row).not.toBeInViewport(); // the reason for the line: on a phone the row starts off screen
    await press(tid(page, `tank-gear-failed-jump-${heater}`));
    await expectGlowInView(row);
    await expect(row.getByTestId(`tank-equip-repair-${heater}`)).toBeInViewport();
    // once repaired, the line goes
    await press(row.getByTestId(`tank-equip-repair-${heater}`));
    await expect(note).toHaveCount(0);
  });

  test('B-22: the keeper line opens Staff on that keeper’s card; a tank with no keeper says so and goes to Change tanks', async ({ page }) => {
    await scenario(page, 'staffed-store');
    // the staffed store's last aquarist (lower on the Staff tab), and a tank of theirs
    const pick = await probe<{ keeper: string; tank: string }>(page, `(() => { const a = g.staff.roster.filter((m) => m.role === 'aquarist'); const m = a[a.length - 1]; return { keeper: m.id, tank: m.tankIds[0] }; })()`);
    await aq(page, 'setUI', { focusedTankId: pick.tank });
    await press(tid(page, 'tank-open-card'));
    const line = tid(page, 'tank-card-keeper');
    await expect(line).toBeVisible();
    await press(line);
    await expect(tid(page, 'panel-visitors')).toBeVisible();
    await expectGlowInView(tid(page, `staff-member-${pick.keeper}`));
    await expect(tid(page, 'tank-card-no-keeper')).toHaveCount(0);

    // nobody looks after it now (the player's own command, as Change tanks sends it)
    const res = await aq<{ ok: boolean } | null>(page, 'cmd', { k: 'assignTank', staff: pick.keeper, tank: pick.tank, on: false });
    expect(res?.ok).toBe(true);
    await aq(page, 'setUI', { panel: null });
    await expect(tid(page, 'panel-visitors')).toBeHidden();
    if (!(await tid(page, 'tank-card').isVisible())) await press(tid(page, 'tank-open-card'));
    await expect(tid(page, 'tank-card-keeper')).toHaveCount(0);
    const none = tid(page, 'tank-card-no-keeper');
    await expect(none).toBeVisible();
    await expect(none).toContainText('No keeper for this tank');
    await expect(none).toContainText('Assign one');
    await press(none);
    await expect(tid(page, 'panel-visitors')).toBeVisible();
    const edit = tid(page, 'panel-visitors').locator('[data-testid^="staff-edit-"].ag-glow');
    await expect(edit).toHaveCount(1);
    await expect(edit).toBeInViewport();
    await expect(edit).toHaveText(/Change tanks/);
  });

  test('IDEAS 6: the tank picker lists every tank with its status, and a pick goes there', async ({ page }) => {
    const first = await scenario(page, 'staffed-store');
    const order = await probe<string[]>(page, 'g.tankOrder');
    const btn = tid(page, 'tank-pick');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await press(btn);
    const picker = tid(page, 'tank-picker');
    await expect(picker).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(picker.locator('[data-pick-row]')).toHaveCount(order.length);
    await expect(picker).toContainText(`Your tanks · ${order.length}`);
    await expect(tid(page, `tank-pick-${first}`)).toHaveAttribute('aria-current', 'true');
    await expect(tid(page, `tank-pick-${order[4]}`)).toContainText(/Healthy|Watch|Danger/);
    await expect(tid(page, `tank-pick-${order[4]}`)).toContainText(/\d+ gal/);
    // the picker sits on screen, under the tank bar
    const box = (await picker.boundingBox())!;
    const bar = (await page.locator('.ag-tankbar').boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    expect(box.x >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height).toBe(true);
    // the fifth tank, in one pick (the arrows took four)
    await press(tid(page, `tank-pick-${order[4]}`));
    await expect(picker).toHaveCount(0);
    await expect.poll(() => focusedTank(page)).toBe(order[4]);
    await expect(tid(page, 'tank-open-card')).toContainText(await probe<string>(page, `g.tanks[${JSON.stringify(order[4])}].name`));
    // the arrows are unchanged
    await press(tid(page, 'tank-next'));
    await expect.poll(() => focusedTank(page)).toBe(order[5]);
    // a press elsewhere closes it, with nothing picked
    await press(btn);
    await expect(picker).toBeVisible();
    await press(tid(page, 'tank-picker-close'));
    await expect(picker).toHaveCount(0);
    expect(await focusedTank(page)).toBe(order[5]);
  });

  test('IDEAS 6: one tank, no picker button', async ({ page }) => {
    await scenario(page, 'ammonia-crisis');
    expect(await probe<number>(page, 'g.tankOrder.length')).toBe(1);
    await expect(tid(page, 'tank-open-card')).toBeVisible();
    await expect(tid(page, 'tank-pick')).toHaveCount(0);
  });
}

test.describe('Chunk 23, tank lane, on a computer (1440×900)', () => {
  suite(false);

  test('IDEAS 6: the picker by keyboard: focus on the tank in view, arrows, Enter; Escape; the focus comes back', async ({ page }) => {
    const first = await scenario(page, 'staffed-store');
    const order = await probe<string[]>(page, 'g.tankOrder');
    await tid(page, 'tank-pick').focus();
    await page.keyboard.press('Enter');
    await expect(tid(page, 'tank-picker')).toBeVisible();
    await expect(tid(page, `tank-pick-${first}`)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(tid(page, `tank-pick-${order[2]}`)).toBeFocused();
    await page.keyboard.press('End');
    await expect(tid(page, `tank-pick-${order[order.length - 1]}`)).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(tid(page, 'tank-picker')).toHaveCount(0);
    await expect.poll(() => focusedTank(page)).toBe(order[1]);
    await expect(tid(page, 'tank-pick')).toBeFocused();
    // Escape closes it with nothing picked, and the focus comes back
    await page.keyboard.press('Enter');
    await expect(tid(page, 'tank-picker')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(tid(page, 'tank-picker')).toHaveCount(0);
    expect(await focusedTank(page)).toBe(order[1]);
    await expect(tid(page, 'tank-pick')).toBeFocused();
    // [ and ] still step through the tanks
    await page.locator('body').click({ position: { x: 720, y: 600 } });
    await page.keyboard.press(']');
    await expect.poll(() => focusedTank(page)).toBe(order[2]);
    await page.keyboard.press('[');
    await expect.poll(() => focusedTank(page)).toBe(order[1]);
  });

  test('IDEAS 6: from eight tanks the picker has a search; typing on the list starts it, Enter picks the first match', async ({ page }) => {
    await scenario(page, 'grand-hall', 'Great Reef');
    const grotto = await probe<string>(page, `Object.values(g.tanks).find((t) => t.name === 'Axolotl Grotto').id`);
    await tid(page, 'tank-pick').click();
    await expect(tid(page, 'tank-picker-search')).toBeVisible();
    await expect(tid(page, 'tank-picker').locator('[data-pick-row]')).toHaveCount(8);
    // [ and ] on the list aren't typed into the search: they step through the tanks, as everywhere (review 1, finding 8)
    const order = await probe<string[]>(page, 'g.tankOrder');
    const at = order.indexOf((await focusedTank(page))!);
    await expect(tid(page, `tank-pick-${order[at]}`)).toBeFocused();
    await page.keyboard.press(']');
    await expect.poll(() => focusedTank(page)).toBe(order[(at + 1) % order.length]);
    await page.keyboard.press('[');
    await expect.poll(() => focusedTank(page)).toBe(order[at]);
    await expect(tid(page, 'tank-picker-search')).toHaveValue('');
    await expect(tid(page, 'tank-picker-search')).not.toBeFocused();
    await expect(tid(page, 'tank-picker').locator('[data-pick-row]')).toHaveCount(8);
    await expect(tid(page, 'tank-picker')).not.toContainText('No tank called');
    // the focus is on the list (a phone's keyboard stays down); a letter moves it to the search
    await page.keyboard.press('g');
    await page.keyboard.press('r');
    await page.keyboard.press('o');
    await expect(tid(page, 'tank-picker-search')).toBeFocused();
    await expect(tid(page, 'tank-picker-search')).toHaveValue('gro');
    await expect(tid(page, 'tank-picker').locator('[data-pick-row]')).toHaveCount(3); // Grouper, Mangrove, Axolotl Grotto
    await page.keyboard.type('tto');
    await expect(tid(page, 'tank-picker').locator('[data-pick-row]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(tid(page, 'tank-picker')).toHaveCount(0);
    await expect.poll(() => focusedTank(page)).toBe(grotto);
    // a name that isn't there says so
    await tid(page, 'tank-pick').click();
    await tid(page, 'tank-picker-search').fill('Kelp');
    await expect(tid(page, 'tank-picker')).toContainText('No tank called “Kelp”.');
    await page.keyboard.press('Escape');
    await expect(tid(page, 'tank-picker')).toHaveCount(0);
  });
});

test.describe('Chunk 23, tank lane, on a phone (390×844, touch)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  suite(true);
});

test.describe('Chunk 23, tank lane, on a phone held sideways (844×390, touch)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test('IDEAS 6: the picker fits between the tank bar and the tab bar, and a pick goes there', async ({ page }) => {
    await scenario(page, 'grand-hall', 'Great Reef');
    const order = await probe<string[]>(page, 'g.tankOrder');
    await tid(page, 'tank-pick').tap();
    const picker = tid(page, 'tank-picker');
    await expect(picker).toBeVisible();
    const r = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return { pick: box('[data-testid="tank-picker"]'), bar: box('.ag-tankbar'), tabs: box('[data-testid="nav-tabbar"]'), w: innerWidth };
    });
    expect(r.pick.top).toBeGreaterThanOrEqual(r.bar.bottom - 1);
    expect(r.pick.bottom).toBeLessThanOrEqual(r.tabs.top + 1);
    expect(r.pick.right).toBeLessThanOrEqual(r.w);
    // the last tank scrolls into reach and is picked
    const last = tid(page, `tank-pick-${order[order.length - 1]}`);
    await last.scrollIntoViewIfNeeded();
    await last.tap();
    await expect.poll(() => focusedTank(page)).toBe(order[order.length - 1]);
  });
});
