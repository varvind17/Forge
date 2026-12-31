// Local-first data store. Every record carries an id and an update time (u) so two
// devices can be merged record by record through Dropbox. Deletes are kept as tombstones.
import { useSyncExternalStore } from 'react';

export type Rec = { id: string; u: number; del?: boolean };

export type SetLog = { tw: number | null; tr: number; w: number | null; r: number | null; done: boolean; t?: number; warm?: boolean; rir?: number };
// rir: reps in reserve. Forge's effort rating stores Easy (3+) as 3, Medium (1–2) as 1.5 and Hard (0) as 0.
// feel: your overall rating for the exercise (Easy / Medium / Hard), which also fills any sets you didn't rate.
export type ExLog = { key: string; exId: string; sets: SetLog[]; rest: number; repLo: number; repHi: number; note?: string; added?: boolean; adj?: string; feel?: 'easy' | 'medium' | 'hard' };
export type Workout = Rec & {
  date: string; startedAt: number; endedAt?: number; status: 'active' | 'done';
  programId: string; dayKey: string; title: string; gymId: string; minutes: number; ex: ExLog[]; cycleWeek?: number;
};
// plan/pw/pd: which run-plan session this was (plan id, week index, day index). feel: how it went, for the plan's progression.
export type Feel = 'easy' | 'ok' | 'hard';
export type Cardio = Rec & { date: string; kind: 'z2' | 'intervals' | 'other'; mode: string; minutes: number; avgHr?: number; note?: string; plan?: string; pw?: number; pd?: number; feel?: Feel; dist?: number; title?: string;
  // From a workout screenshot (Apple Fitness etc.): max HR, calories, pace in s/mi, minutes per HR zone, and the review.
  hrMax?: number; kcal?: number; pace?: number; zones?: number[]; review?: Review; src?: 'shot' | 'manual';
  // opt: which of the day's cardio options this was (see cardioMenu). elsewhere: logged from another app (Apple Fitness etc.).
  opt?: string; elsewhere?: boolean };
export type Review = { verdict: 'more' | 'right' | 'hard'; headline: string; points: string[]; next: string; target?: string };
// A picture you attached to an exercise, stretch or piece of equipment. The image itself lives on the device
// (IndexedDB) and in Dropbox under /images/<file>; this record syncs which file goes with which key.
export type ImageRec = Rec & { key: string; file: string };
// flowId 'manual': a session you did elsewhere (Apple Fitness+, a class) and logged or marked done.
export type YogaSession = Rec & { date: string; flowId: string; name: string; minutes: number; elsewhere?: boolean };
export type FoodLog = Rec & { date: string; meal: string; name: string; qty: number; serving: string; kcal: number; p: number; c: number; f: number; fib: number; src?: string };
export type Food = Rec & { name: string; serving: string; kcal: number; p: number; c: number; f: number; fib: number; tags: string[] };
export type Weight = Rec & { date: string; lb: number };
// A daily Apple Health value (resting HR, VO2 max, steps…), brought in through the Health import.
export type HealthDay = Rec & { date: string; metric: string; value: number };
export type MobTest = Rec & { date: string; test: string; left?: number; right?: number; value?: number };
export type CustomEx = Rec & { n: string; p: string[]; s: string[]; eq: string; c: string; i: string; m: string; needs?: string[] };
export type Gym = Rec & { name: string; equipment: string[]; custom: string[]; dbFrom: number; dbTo: number; dbStep: number; dbMissing?: number[]; plates: number[]; kbs: number[]; barLb: number };

export type Settings = {
  u: number;
  name: string;
  units: 'lb' | 'kg'; dist: 'mi' | 'km'; energy: 'kcal' | 'kJ';
  heightCm: number | null; birthYear: number | null; sex: 'male' | 'female' | null;
  programId: string; experience: 'novice' | 'intermediate' | 'advanced'; autoLevel: boolean; warmups: boolean;
  defaultLength: number; focus: string[]; focusMonth: string; activeGymId: string;
  slotPrefs: Record<string, string>;
  rest: { compound: number; isolation: number }; autoRest: boolean; beep3: boolean; beepEnd: boolean; vibrate: boolean; keepAwake: boolean;
  // Sound: vol 0–1; beep3 = soft ticks in the last 5 s of every timer; voice = spoken cues (voiceName '' = best installed voice).
  vol: number; voice: boolean; voiceName: string;
  // Yoga: hold length per pose ('auto' = the flow's time, capped at 45 s) and an optional second round of long stretches.
  yogaHold: 'auto' | 30 | 45; yogaRepeat: boolean;
  diet: { type: 'all' | 'pesc' | 'veg' | 'lacto' | 'vegan'; avoid: string[]; goal: 'cut' | 'maintain' | 'bulk'; rate: number; gkg: number; fiber: number; fatPct: number; maintenance: number | null; adaptive: boolean };
  cardio: { startMinutes: number; dailyTarget: number; maxHr: number | null; planStart: string; capMinutes: number; plan: string };
  yogaSuggest: boolean; strainThreshold: number;
  // Days where you picked the session yourself (otherwise lift and cardio alternate). Date → kind.
  dayPlan: Record<string, 'lift' | 'cardio' | 'rest'>;
  ai: { model: string; voice: boolean; swaps: boolean; food: boolean; tuning: boolean; coach: boolean };
  tm531: Record<string, number>;
  startDate: string;
};

export type DB = {
  settings: Settings;
  weights: Record<string, Weight>;
  workouts: Record<string, Workout>;
  cardio: Record<string, Cardio>;
  yoga: Record<string, YogaSession>;
  foodLogs: Record<string, FoodLog>;
  foods: Record<string, Food>;
  customEx: Record<string, CustomEx>;
  gyms: Record<string, Gym>;
  tests: Record<string, MobTest>;
  health: Record<string, HealthDay>;
  images: Record<string, ImageRec>;
};
export type Coll = Exclude<keyof DB, 'settings'>;
export const COLLS: Coll[] = ['weights', 'workouts', 'cardio', 'yoga', 'foodLogs', 'foods', 'customEx', 'gyms', 'tests', 'health', 'images'];

export const today = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const APARTMENT: Omit<Gym, 'id' | 'u'> = {
  name: 'Apartment gym',
  equipment: ['Dumbbells', 'Adjustable bench', 'Flat bench', 'Pull-up bar', 'Cable stack (single)', 'Lat pulldown', 'Seated cable row', 'Leg press', 'Treadmill', 'Upright bike', 'Rower', 'Loop bands', 'Mini bands', 'Yoga mat', 'Foam roller', 'Stability ball'],
  custom: [], dbFrom: 5, dbTo: 75, dbStep: 5, plates: [45, 25, 10, 5, 2.5], kbs: [], barLb: 45,
};
function defaultGyms(): Record<string, Gym> {
  const t = Date.now();
  const g = (id: string, x: Omit<Gym, 'id' | 'u'>): Gym => ({ id, u: t, ...x });
  return {
    g_apartment: g('g_apartment', APARTMENT),
    g_travel: g('g_travel', { name: 'Travel / hotel', equipment: ['Dumbbells', 'Adjustable bench', 'Treadmill', 'Upright bike', 'Yoga mat'], custom: [], dbFrom: 5, dbTo: 50, dbStep: 5, plates: [], kbs: [], barLb: 45 }),
    g_bands: g('g_bands', { name: 'Bands only', equipment: ['Loop bands', 'Mini bands', 'Tube bands + handles', 'Door anchor', 'Yoga mat'], custom: [], dbFrom: 0, dbTo: 0, dbStep: 5, plates: [], kbs: [], barLb: 45 }),
    g_body: g('g_body', { name: 'Bodyweight', equipment: ['Yoga mat'], custom: [], dbFrom: 0, dbTo: 0, dbStep: 5, plates: [], kbs: [], barLb: 45 }),
  };
}

export function defaultSettings(): Settings {
  const d = today();
  return {
    u: 0, name: '', units: 'lb', dist: 'mi', energy: 'kcal', heightCm: null, birthYear: null, sex: null,
    programId: 'afb', experience: 'intermediate', autoLevel: true, warmups: true,
    defaultLength: 45, focus: [], focusMonth: '', activeGymId: 'g_apartment', slotPrefs: {},
    rest: { compound: 120, isolation: 75 }, autoRest: true, beep3: true, beepEnd: true, vibrate: true, keepAwake: true,
    vol: 0.8, voice: true, voiceName: '', yogaHold: 'auto', yogaRepeat: false,
    diet: { type: 'veg', avoid: [], goal: 'maintain', rate: 0.5, gkg: 1.0, fiber: 30, fatPct: 0.3, maintenance: null, adaptive: true },
    cardio: { startMinutes: 90, dailyTarget: 30, maxHr: null, planStart: d, capMinutes: 180, plan: 'base' },
    yogaSuggest: true, strainThreshold: 70, dayPlan: {},
    ai: { model: 'claude-sonnet-5-6', voice: true, swaps: true, food: true, tuning: true, coach: false },
    tm531: {}, startDate: d,
  };
}

function emptyDB(): DB {
  return { settings: defaultSettings(), weights: {}, workouts: {}, cardio: {}, yoga: {}, foodLogs: {}, foods: {}, customEx: {}, gyms: defaultGyms(), tests: {}, health: {}, images: {} };
}

const KEY = 'forge.db.v1';
let db: DB = load();
let version = 0;
const listeners = new Set<() => void>();
const changeHooks = new Set<() => void>();

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const x = JSON.parse(raw);
      const base = emptyDB();
      const out: any = { ...base, ...x, settings: deepMerge(base.settings, x.settings || {}) };
      for (const c of COLLS) out[c] = x[c] || (base as any)[c];
      return out;
    }
  } catch (e) { console.warn('load failed', e); }
  return emptyDB();
}
function deepMerge(a: any, b: any): any {
  const o: any = { ...a };
  for (const k of Object.keys(b || {})) {
    o[k] = a && typeof a[k] === 'object' && a[k] !== null && !Array.isArray(a[k]) && typeof b[k] === 'object' && b[k] !== null && !Array.isArray(b[k]) ? deepMerge(a[k], b[k]) : b[k];
  }
  return o;
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn('save failed', e); }
}
function emit(local = true) {
  version++;
  persist();
  listeners.forEach((l) => l());
  if (local) changeHooks.forEach((h) => h());
}

export const getDB = () => db;
export function useDB(): DB {
  useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => version);
  return db;
}
export function onLocalChange(fn: () => void) { changeHooks.add(fn); return () => changeHooks.delete(fn); }

export function put<C extends Coll>(c: C, rec: DB[C][string]) {
  const r: any = { ...rec, u: Date.now() };
  db = { ...db, [c]: { ...db[c], [r.id]: r } };
  emit();
  return r as DB[C][string];
}
export function remove(c: Coll, id: string) {
  const cur: any = db[c][id];
  if (!cur) return;
  db = { ...db, [c]: { ...db[c], [id]: { id, u: Date.now(), del: true } } };
  emit();
}
export function setSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  const p = typeof patch === 'function' ? patch(db.settings) : patch;
  db = { ...db, settings: { ...db.settings, ...p, u: Date.now() } };
  emit();
}
export function list<C extends Coll>(c: C): DB[C][string][] {
  return Object.values(db[c]).filter((r: any) => !r.del) as any;
}

// Merge another copy (from Dropbox) into this one: newest record wins.
export function mergeDB(local: DB, remote: any): DB {
  const out: any = { ...local };
  out.settings = remote?.settings && remote.settings.u > local.settings.u ? deepMerge(defaultSettings(), remote.settings) : local.settings;
  for (const c of COLLS) {
    const a: any = local[c] || {}, b: any = (remote && remote[c]) || {};
    const m: any = { ...a };
    for (const id of Object.keys(b)) if (!m[id] || (b[id].u || 0) > (m[id].u || 0)) m[id] = b[id];
    out[c] = m;
  }
  return out;
}
export function replaceDB(next: DB, local = false) { db = next; emit(local); }
export function exportJSON() { return JSON.stringify({ app: 'forge', v: 1, exportedAt: new Date().toISOString(), ...db }); }
export function resetAll() { db = emptyDB(); emit(); }

// Secrets live only on this device and are never synced.
const SKEY = 'forge.secrets.v1';
export type Secrets = { claudeKey?: string; dbxAppKey?: string; dbxRefresh?: string; dbxAccess?: string; dbxExp?: number; dbxVerifier?: string; lastSync?: number; lastBackup?: string; healthHash?: string; healthAt?: number };
export function getSecrets(): Secrets { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch { return {}; } }
export function setSecrets(p: Partial<Secrets>) { try { localStorage.setItem(SKEY, JSON.stringify({ ...getSecrets(), ...p })); } catch {} version++; listeners.forEach((l) => l()); }
