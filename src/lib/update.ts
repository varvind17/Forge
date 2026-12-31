// Keeps the home-screen app on the newest version.
// iPhone keeps a home-screen web app suspended for days, so it can keep running an old build long after a
// new one is published. Each build writes version.json; when the app comes back to the screen it checks it,
// and reloads straight away unless you're mid-workout, mid-run or in a yoga flow (then it offers a button).
declare const __BUILD__: string;
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';
export const buildLabel = () => {
  const t = Date.parse(BUILD);
  return isNaN(t) ? BUILD : new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

let pending: string | null = null;
let lastCheck = 0;
const subs = new Set<() => void>();
export const updatePending = () => pending;
export const onUpdate = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

// busy(): true while reloading would interrupt something (a workout, a guided run, a yoga flow).
export async function checkForUpdate(busy: () => boolean, force = false): Promise<'new' | 'current' | 'offline'> {
  if (BUILD === 'dev') return 'current';
  if (!force && Date.now() - lastCheck < 60000) return pending ? 'new' : 'current';
  lastCheck = Date.now();
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return 'offline';
    const { v } = await r.json();
    if (!v || v === BUILD) return 'current';
    pending = v;
    if (!busy()) { reloadNow(); return 'new'; }
    subs.forEach((f) => f());
    return 'new';
  } catch { return 'offline'; }
}
export function reloadNow() {
  // Drop cached pages so the reload can't come back with the old index.html.
  const go = () => location.reload();
  if ('caches' in window) caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('forge-v')).map((k) => caches.delete(k)))).finally(go);
  else go();
}
