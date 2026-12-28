// Beeps, vibration and keeping the screen awake during workouts.
import { getDB } from './store';

let ac: AudioContext | null = null;
export function unlockAudio() {
  try {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return;
    if (!ac) ac = new C();
    if (ac && ac.state === 'suspended') ac.resume();
    // play a silent blip so iOS allows later sounds
    if (ac) { const o = ac.createOscillator(), g = ac.createGain(); g.gain.value = 0; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.01); }
  } catch {}
}
export function beep(freq = 880, dur = 0.15, vol = 0.25) {
  try {
    if (!ac) unlockAudio();
    if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq; o.connect(g); g.connect(ac.destination);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}
export function buzz(ms: number | number[] = 200) {
  if (getDB().settings.vibrate && 'vibrate' in navigator) try { navigator.vibrate(ms); } catch {}
}
let lock: any = null;
export async function keepAwake(on: boolean) {
  try {
    if (on && getDB().settings.keepAwake && 'wakeLock' in navigator && !lock) { lock = await (navigator as any).wakeLock.request('screen'); lock.addEventListener?.('release', () => (lock = null)); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch {}
}

// Rest timer lives outside React so it keeps counting across screens.
type Rest = { endsAt: number; total: number; label: string } | null;
let rest: Rest = null;
try { rest = JSON.parse(localStorage.getItem('forge.rest') || 'null'); } catch {}
const subs = new Set<() => void>();
let lastBeep = -1;
export const getRest = () => rest;
export const onRest = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
const save = () => { try { localStorage.setItem('forge.rest', JSON.stringify(rest)); } catch {} subs.forEach((f) => f()); };
export function startRest(seconds: number, label: string) { rest = { endsAt: Date.now() + seconds * 1000, total: seconds, label }; lastBeep = -1; save(); }
export function adjustRest(delta: number) { if (!rest) return; rest = { ...rest, endsAt: Math.max(Date.now(), rest.endsAt + delta * 1000), total: Math.max(rest.total, rest.total + delta) }; save(); }
export function stopRest() { rest = null; save(); }
setInterval(() => {
  if (!rest) return;
  const left = Math.ceil((rest.endsAt - Date.now()) / 1000);
  const st = getDB().settings;
  if (left <= 3 && left > 0 && left !== lastBeep) { lastBeep = left; if (st.beep3) beep(660, 0.12); }
  if (left <= 0 && lastBeep !== 0) {
    lastBeep = 0;
    if (st.beepEnd) { beep(990, 0.35, 0.3); setTimeout(() => beep(990, 0.35, 0.3), 450); }
    buzz([200, 100, 200]);
  }
  subs.forEach((f) => f());
}, 250);
