// @vitest-environment node
/**
 * chunk 23 (fit) — the main chunk was over its 4,000 kB limit, so the bell's drawer (src/ui/hud/AlertsPopover.tsx)
 * became its own chunk, loaded through `retryingImport` (src/ui/common/lazyRetry.ts): after a failed fetch the next
 * press fetches the file again under a new address, and once it has loaded every later call gets that same module.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { retryingImport } from '@/ui/common/lazyRetry';

const ORIGIN = 'http://127.0.0.1:5206';
const FILE = /\/AlertsPopover[^/]*$/;
const ROOT = join(__dirname, '../..');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('chunk 23 (fit): a chunk loaded on demand that can be fetched again', () => {
  it('a load that worked is kept: later calls never fetch again', async () => {
    const mod = { name: 'drawer' };
    const load = vi.fn(() => Promise.resolve(mod));
    const get = retryingImport(load, FILE);
    expect(await get()).toBe(mod);
    expect(await get()).toBe(mod);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('after a failure the next call fetches the file Chromium’s error names, under a new address each time', async () => {
    vi.stubGlobal('location', { origin: ORIGIN });
    const load = vi.fn(() => Promise.reject(new TypeError(`Failed to fetch dynamically imported module: ${ORIGIN}/assets/AlertsPopover-AbC12.js`)));
    const asked: string[] = [];
    const mod = { name: 'drawer' };
    let fail = true;
    const importUrl = vi.fn((url: string) => {
      asked.push(url);
      return fail ? Promise.reject(new TypeError(`Failed to fetch dynamically imported module: ${url}`)) : Promise.resolve(mod);
    });
    const get = retryingImport(load, FILE, importUrl);
    await expect(get()).rejects.toThrow(/Failed to fetch/);
    await expect(get()).rejects.toThrow(/Failed to fetch/);
    fail = false; // the connection is back
    expect(await get()).toBe(mod);
    expect(await get()).toBe(mod);
    expect(load).toHaveBeenCalledTimes(1);
    expect(asked).toEqual([`${ORIGIN}/assets/AlertsPopover-AbC12.js?retry=1`, `${ORIGIN}/assets/AlertsPopover-AbC12.js?retry=2`]);
  });

  it('with no address in the error it takes the build’s modulepreload link for that file, never another file’s', async () => {
    vi.stubGlobal('location', { origin: ORIGIN });
    const links = [{ href: `${ORIGIN}/assets/PanelHost-x1.js` }, { href: 'https://elsewhere.example/assets/AlertsPopover-zz.js' }, { href: `${ORIGIN}/assets/AlertsPopover-Q9.js` }];
    vi.stubGlobal('document', { querySelectorAll: () => links });
    const importUrl = vi.fn(() => Promise.resolve({}));
    const get = retryingImport(() => Promise.reject(new Error('Importing a module script failed.')), FILE, importUrl);
    await expect(get()).rejects.toThrow('Importing a module script failed.');
    await get();
    expect(importUrl).toHaveBeenCalledWith(`${ORIGIN}/assets/AlertsPopover-Q9.js?retry=1`);
  });

  it('with neither (WebKit on the dev server) it simply loads again', async () => {
    vi.stubGlobal('location', { origin: ORIGIN });
    vi.stubGlobal('document', { querySelectorAll: () => [] });
    const mod = {};
    const load = vi.fn().mockRejectedValueOnce(new Error('Importing a module script failed.')).mockResolvedValueOnce(mod);
    const importUrl = vi.fn();
    const get = retryingImport(load, FILE, importUrl);
    await expect(get()).rejects.toThrow();
    expect(await get()).toBe(mod);
    expect(load).toHaveBeenCalledTimes(2);
    expect(importUrl).not.toHaveBeenCalled();
  });

  it('nothing imports the drawer statically (it would pull it back into the main chunk); the count and focusTank stay there', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : []));
    const statics = files(join(ROOT, 'src')).filter((f) => /^\s*(import|export)\b[^;]*from\s+'[^']*\/AlertsPopover'/m.test(readFileSync(f, 'utf8')));
    expect(statics).toEqual([]);
    const src = (p: string) => readFileSync(join(ROOT, p), 'utf8');
    expect(src('src/ui/hud/TopBar.tsx')).toMatch(/import\('\.\/AlertsPopover'\)/);
    expect(src('src/ui/hud/TopBar.tsx')).toMatch(/import \{ useAlertCount \} from '\.\/alertsCommon'/);
    expect(src('src/ui/hud/Toasts.tsx')).toMatch(/import \{ focusTank \} from '\.\/alertsCommon'/);
  });
});
