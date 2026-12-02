/**
 * chunk 23 (fit) — a module loaded on demand that is fetched again after a failed load, as the tour is
 * (src/ui/hud/GameHUD.tsx, B-234 o ii). After a failed fetch an engine may answer every later import of the same
 * address with the same failure, without asking the server again (Chromium always; WebKit in a production build, where
 * the chunk was also preloaded). So the next attempt imports the file's address with a query of its own: a new fetch.
 * The address is the one Chromium's error names, else the build's `modulepreload` link for the chunk; same origin, and
 * only a path `file` matches. With neither (WebKit on the dev server, which asks again by itself) it imports as before.
 * Once a load has worked, every later call gets that same module. (`importUrl` is for the tests.)
 */
export function retryingImport<M>(load: () => Promise<M>, file: RegExp, importUrl: (url: string) => Promise<M> = (url) => import(/* @vite-ignore */ url) as Promise<M>): () => Promise<M> {
  let retry: { url: string; n: number } | null = null;
  let loaded: Promise<M> | null = null;
  const isFile = (url: string | undefined): url is string => {
    try {
      return !!url && new URL(url).origin === location.origin && file.test(new URL(url).pathname);
    } catch {
      return false;
    }
  };
  return () => {
    if (loaded) return loaded;
    const p = retry ? importUrl(`${retry.url}${retry.url.includes('?') ? '&' : '?'}retry=${++retry.n}`) : load();
    return p.then(
      (m) => {
        loaded = p;
        return m;
      },
      (e: unknown) => {
        const named = /https?:\/\/[^\s'"]+/.exec(e instanceof Error ? e.message : String(e))?.[0];
        const links = typeof document === 'undefined' ? [] : [...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')];
        const url = isFile(named) ? named : links.map((l) => l.href).find(isFile);
        if (url) retry = { url: url.replace(/[?&]retry=\d+$/, ''), n: retry?.n ?? 0 };
        throw e;
      },
    );
  };
}
