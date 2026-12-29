// Timer sounds, spoken cues, vibration and keeping the screen awake during workouts.
// Sounds use the "ambient" audio session, so on iPhone they play over Spotify or a podcast without pausing it
// (the catch: ambient sound follows the silent switch, so the ringer has to be on to hear them).
import { getDB } from './store';

let ac: AudioContext | null = null;
function ambient() {
  try { const s = (navigator as any).audioSession; if (s && s.type !== 'ambient') s.type = 'ambient'; } catch {}
}
let speechUnlocked = false;
export function unlockAudio() {
  try {
    ambient();
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return;
    if (!ac) ac = new C();
    if (ac && ac.state === 'suspended') ac.resume();
    // play a silent blip so iOS allows later sounds
    if (ac) { const o = ac.createOscillator(), g = ac.createGain(); g.gain.value = 0; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.01); }
    // iOS only lets a page speak after it has spoken once from a tap
    if (!speechUnlocked && 'speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); speechUnlocked = true; }
  } catch {}
}
const vol = () => { const v = getDB().settings.vol; return typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 0.8; };

// One soft note with a quick attack and a smooth decay.
function note(freq: number, at: number, dur: number, peak: number, type: OscillatorType = 'sine') {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at); o.connect(g); g.connect(ac.destination);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.start(at); o.stop(at + dur + 0.03);
}
function ready() {
  try { if (!ac) unlockAudio(); if (ac && ac.state === 'suspended') ac.resume(); } catch {}
  return !!ac && vol() > 0;
}
export function beep(freq = 880, dur = 0.15, v = 0.25) {
  try { if (!ready()) return; note(freq, ac!.currentTime, dur, v * vol()); } catch {}
}
// Countdown tick for the last seconds of a timer: soft, rising a little as it gets closer (5 → 1).
export function tick(left: number) {
  try {
    if (!ready()) return;
    const f = 560 + (5 - Math.max(1, Math.min(5, left))) * 40;
    note(f, ac!.currentTime, 0.11, 0.16 * vol(), 'triangle');
  } catch {}
}
// Time's up: a gentle two-note chime.
export function chime() {
  try {
    if (!ready()) return;
    const t = ac!.currentTime, v = 0.22 * vol();
    note(784, t, 0.55, v); note(1175, t + 0.16, 0.8, v * 0.9);
  } catch {}
}
// Start of a hold or interval after a "get ready" pause.
export function goTone() { try { if (!ready()) return; note(988, ac!.currentTime, 0.3, 0.18 * vol()); } catch {} }
// Finished the whole session.
export function doneTone() {
  try {
    if (!ready()) return;
    const t = ac!.currentTime, v = 0.2 * vol();
    note(659, t, 0.5, v); note(880, t + 0.14, 0.5, v); note(1319, t + 0.28, 0.9, v * 0.9);
  } catch {}
}
// Call once per second with the seconds left on any timer: ticks in the last 5 seconds.
export function countdownCue(left: number) {
  if (left >= 1 && left <= 5 && getDB().settings.beep3) tick(left);
}

// ---------- spoken cues ----------
// iPhone speaks with the voices installed on the phone. The defaults sound robotic; Enhanced and Premium
// voices (Settings → Accessibility → Spoken Content → Voices) sound much more natural, so those are picked first.
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|ralph|fred|junior|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
const NICE = /ava|zoe|evan|samantha|allison|susan|tom|nathan|noelle|joelle|serena|daniel|karen|moira|tessa|siri/i;
export function englishVoices(): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en') && !NOVELTY.test(v.name));
}
const score = (v: SpeechSynthesisVoice) => (/premium/i.test(v.name) ? 40 : 0) + (/enhanced/i.test(v.name) ? 30 : 0) + (NICE.test(v.name) ? 8 : 0) + (/en[-_]us/i.test(v.lang) ? 3 : 0) + (v.localService ? 1 : 0);
export function bestVoice(): SpeechSynthesisVoice | null {
  const vs = englishVoices();
  if (!vs.length) return null;
  const want = getDB().settings.voiceName;
  return (want && vs.find((v) => v.name === want)) || vs.slice().sort((a, b) => score(b) - score(a))[0];
}
export const voiceQuality = (v: SpeechSynthesisVoice | null) => (!v ? 'none' : /premium|enhanced/i.test(v.name) ? 'natural' : 'basic');
try { if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {}; } catch {}
export function say(text: string, force = false) {
  try {
    if (!('speechSynthesis' in window)) return;
    if (!force && !getDB().settings.voice) return;
    if (vol() === 0) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = bestVoice(); if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = 1; u.pitch = 1; u.volume = Math.min(1, 0.4 + vol() * 0.6);
    speechSynthesis.speak(u);
  } catch {}
}
// "90 seconds", "2 minutes", "2 and a half minutes"
export function spokenTime(sec: number) {
  if (sec < 90) return `${Math.round(sec)} seconds`;
  const m = sec / 60;
  if (Math.abs(m - Math.round(m)) < 0.05) return `${Math.round(m)} minute${Math.round(m) === 1 ? '' : 's'}`;
  if (Math.abs(m - Math.floor(m) - 0.5) < 0.05) return `${Math.floor(m)} and a half minutes`;
  return `${Math.round(m)} minutes`;
}

export function buzz(ms: number | number[] = 200) {
  if (getDB().settings.vibrate && 'vibrate' in navigator) try { navigator.vibrate(ms); } catch {}
}

// ---------- keep the screen on ----------
// iOS drops the wake lock whenever the app leaves the screen, so it is asked for again when the app comes back.
let lock: any = null;
let wanted = false;
async function acquire() {
  try {
    if (!wanted || lock || document.visibilityState !== 'visible') return;
    if (!getDB().settings.keepAwake || !('wakeLock' in navigator)) return;
    lock = await (navigator as any).wakeLock.request('screen');
    lock.addEventListener?.('release', () => { lock = null; });
  } catch { lock = null; }
}
export async function keepAwake(on: boolean) {
  wanted = on;
  if (on) await acquire();
  else if (lock) { try { await lock.release(); } catch {} lock = null; }
}
try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') acquire(); }); } catch {}

// ---------- rest timer ----------
// Lives outside React so it keeps counting across screens.
type Rest = { endsAt: number; total: number; label: string } | null;
let rest: Rest = null;
try { rest = JSON.parse(localStorage.getItem('forge.rest') || 'null'); } catch {}
const subs = new Set<() => void>();
let lastCue = -1;
export const getRest = () => rest;
export const onRest = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
const save = () => { try { localStorage.setItem('forge.rest', JSON.stringify(rest)); } catch {} subs.forEach((f) => f()); };
export function startRest(seconds: number, label: string) { rest = { endsAt: Date.now() + seconds * 1000, total: seconds, label }; lastCue = -1; save(); }
export function adjustRest(delta: number) { if (!rest) return; rest = { ...rest, endsAt: Math.max(Date.now(), rest.endsAt + delta * 1000), total: Math.max(rest.total, rest.total + delta) }; lastCue = -1; save(); }
export function stopRest() { rest = null; save(); }
setInterval(() => {
  if (!rest) return;
  const left = Math.ceil((rest.endsAt - Date.now()) / 1000);
  const st = getDB().settings;
  if (left <= 5 && left > 0 && left !== lastCue) { lastCue = left; countdownCue(left); }
  if (left <= 0 && lastCue !== 0) {
    // Skip the end cue if the timer ran out long ago (app was in the background).
    const late = Date.now() - rest.endsAt > 5000;
    lastCue = 0;
    if (!late) {
      if (st.beepEnd) chime();
      if (st.voice) setTimeout(() => say(`Go. ${rest?.label || 'Next set'}`), 700);
      buzz([200, 100, 200]);
    }
  }
  subs.forEach((f) => f());
}, 250);
