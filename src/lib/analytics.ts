import { list, getDB, today, Workout, SetLog } from './store';
import { exById, MUSCLES, LEGS } from './exercises';

export const e1rm = (w: number | null, r: number | null) => (!w || !r ? 0 : r <= 1 ? w : w * (1 + r / 30));
export const dayMs = 86400000;
export const dateAdd = (d: string, n: number) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return today(x); };
export const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / dayMs);
export const weekStart = (d: string) => { const x = new Date(d + 'T12:00:00'); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return today(x); };

export function doneWorkouts(): Workout[] {
  return list('workouts').filter((w) => w.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
}
const working = (s: SetLog) => s.done && !s.warm && (s.r || 0) > 0;

// History of one exercise: each session's working sets.
export function exHistory(exId: string, beforeTs = Infinity) {
  const out: { date: string; ts: number; sets: SetLog[]; repHi: number; repLo: number; src: string }[] = [];
  for (const w of doneWorkouts()) {
    if (w.startedAt >= beforeTs) continue;
    for (const e of w.ex) if (e.exId === exId) {
      const sets = e.sets.filter(working);
      if (sets.length) out.push({ date: w.date, ts: w.startedAt, sets, repHi: e.repHi, repLo: e.repLo, src: w.programId });
    }
  }
  return out;
}
export function bestE1rm(exId: string, beforeTs = Infinity) {
  let best = 0;
  for (const h of exHistory(exId, beforeTs)) for (const s of h.sets) if ((s.r || 0) <= 12) best = Math.max(best, e1rm(s.w, s.r));
  return best;
}
// Personal record check for a set just completed.
export function prFor(exId: string, s: SetLog, beforeTs: number): 'e1rm' | 'rep' | null {
  if (!s.w || !s.r) return null;
  const hist = exHistory(exId, beforeTs);
  if (!hist.length) return null;
  const prevBest = bestE1rm(exId, beforeTs);
  if (s.r <= 12 && e1rm(s.w, s.r) > prevBest + 0.01) return 'e1rm';
  let repsAtWeight = 0;
  for (const h of hist) for (const x of h.sets) if ((x.w || 0) >= s.w) repsAtWeight = Math.max(repsAtWeight, x.r || 0);
  if (s.r > repsAtWeight && repsAtWeight > 0) return 'rep';
  return null;
}

// ---------- weekly sets & strain ----------
export function weeklyTarget(muscle: string, level: number, focus: string[]) {
  const big = MUSCLES.find((m) => m.id === muscle)?.big;
  const tier = level >= 10 ? 2 : level >= 5 ? 1 : 0;
  const base = big ? [10, 14, 18][tier] : [6, 8, 10][tier];
  return Math.round(base * (focus.includes(muscle) ? 1.4 : 1));
}
type MuscleCredit = { m: string; v: number };
export function creditsFor(exId: string): MuscleCredit[] {
  const e = exById(exId);
  if (!e || e.c === 'stretching' || e.c === 'yoga' || e.c === 'cardio') return [];
  return [...e.p.map((m) => ({ m, v: 1 })), ...e.s.map((m) => ({ m, v: 0.5 }))];
}
export function setsByMuscle(fromDate: string, toDate = today()) {
  const out: Record<string, number> = {};
  for (const w of doneWorkouts()) {
    if (w.date < fromDate || w.date > toDate) continue;
    for (const e of w.ex) {
      const n = e.sets.filter(working).length;
      if (!n) continue;
      for (const c of creditsFor(e.exId)) out[c.m] = (out[c.m] || 0) + n * c.v;
    }
  }
  return out;
}
const RUN_MODES = /run|treadmill|jog/i;
const RUN_CREDIT: [string, number][] = [['quadriceps', 1], ['calves', 1], ['hamstrings', 0.5], ['glutes', 0.5]];
export function strain(now = Date.now(), level = 7, focus: string[] = []) {
  const load: Record<string, number> = {};
  const since = now - 8 * dayMs;
  for (const w of list('workouts')) {
    if (w.startedAt < since) continue;
    for (const e of w.ex) for (const s of e.sets) {
      if (!working(s)) continue;
      const t = s.t || w.startedAt;
      const ageH = Math.max(0, (now - t) / 3600000);
      for (const c of creditsFor(e.exId)) {
        const half = LEGS.has(c.m) ? 72 : 48;
        load[c.m] = (load[c.m] || 0) + c.v * Math.pow(0.5, ageH / half);
      }
    }
  }
  // Runs load the legs too: about one set's worth for the quads and calves per 10 easy minutes
  // (half that for hamstrings and glutes), 1.5× for interval sessions. Bike, rower and walks aren't counted.
  for (const c of list('cardio')) {
    if (!RUN_MODES.test(c.mode || '') && !c.plan) continue;
    if (c.plan && /walk|bike|row|swim|elliptical/i.test(c.mode || '')) continue;
    const t = Math.min(c.u || Date.parse(c.date + 'T12:00:00'), Date.parse(c.date + 'T23:59:00'));
    if (t < since) continue;
    const sets = (c.minutes / 10) * (c.kind === 'intervals' ? 1.5 : 1);
    const ageH = Math.max(0, (now - t) / 3600000);
    for (const [m, v] of RUN_CREDIT) load[m] = (load[m] || 0) + sets * v * Math.pow(0.5, ageH / 72);
  }
  const out: Record<string, number> = {};
  for (const m of MUSCLES) out[m.id] = Math.min(100, Math.round(((load[m.id] || 0) / (weeklyTarget(m.id, level, focus) * 0.6)) * 100));
  return out;
}
export function overallStrain(s: Record<string, number>) {
  const big = MUSCLES.filter((m) => m.big);
  return Math.round(big.reduce((a, m) => a + (s[m.id] || 0), 0) / big.length);
}

// Strength change per muscle: best e1RM of exercises for that muscle, recent 2 weeks vs 8 weeks ago.
export function strengthByMuscle(weeks = 8) {
  const end = today(), start = dateAdd(end, -weeks * 7);
  const per: Record<string, { early: number; late: number }[]> = {};
  const byEx: Record<string, { date: string; v: number }[]> = {};
  for (const w of doneWorkouts()) {
    if (w.date < start) continue;
    for (const e of w.ex) for (const s of e.sets) if (working(s) && (s.r || 0) <= 12 && s.w) (byEx[e.exId] ||= []).push({ date: w.date, v: e1rm(s.w, s.r) });
  }
  const mid1 = dateAdd(start, 14), mid2 = dateAdd(end, -14);
  for (const [id, pts] of Object.entries(byEx)) {
    const early = Math.max(0, ...pts.filter((p) => p.date <= mid1).map((p) => p.v));
    const late = Math.max(0, ...pts.filter((p) => p.date >= mid2).map((p) => p.v));
    if (!early || !late) continue;
    const ex = exById(id); if (!ex) continue;
    for (const m of ex.p) (per[m] ||= []).push({ early, late });
  }
  const out: { m: string; pct: number }[] = [];
  for (const [m, arr] of Object.entries(per)) out.push({ m, pct: Math.round((arr.reduce((a, x) => a + x.late / x.early, 0) / arr.length - 1) * 100) });
  return out.sort((a, b) => b.pct - a.pct);
}

// ---------- weight trend & phases ----------
export function weightSeries() {
  const ws = list('weights').sort((a, b) => (a.date < b.date ? -1 : 1));
  const out: { date: string; lb: number; trend: number }[] = [];
  let t = 0;
  ws.forEach((w, i) => {
    if (i === 0) t = w.lb;
    else { const gap = Math.max(1, daysBetween(ws[i - 1].date, w.date)); const a = 1 - Math.pow(0.9, gap); t = t + a * (w.lb - t); }
    out.push({ date: w.date, lb: w.lb, trend: t });
  });
  return out;
}
// Weekly rate (% of body weight) from the trend over the last `days`.
export function trendRate(series = weightSeries(), days = 14, endDate?: string) {
  if (series.length < 2) return null;
  const end = endDate ? series.filter((p) => p.date <= endDate).slice(-1)[0] : series[series.length - 1];
  if (!end) return null;
  const startD = dateAdd(end.date, -days);
  const st = series.filter((p) => p.date >= startD)[0];
  if (!st || st === end) return null;
  const d = daysBetween(st.date, end.date);
  if (d < 5) return null;
  const lbPerWeek = ((end.trend - st.trend) / d) * 7;
  return { lbPerWeek, pctPerWeek: (lbPerWeek / end.trend) * 100 };
}
export const phaseOf = (pct: number) => (pct < -0.25 ? 'cut' : pct > 0.25 ? 'bulk' : 'maintain');
export function phases(series = weightSeries()) {
  if (series.length < 7) return [] as { phase: string; from: string; to: string; lbPerWeek: number }[];
  const out: { phase: string; from: string; to: string; lbPerWeek: number }[] = [];
  const first = series[0].date, last = series[series.length - 1].date;
  for (let d = dateAdd(first, 13); d <= last; d = dateAdd(d, 7)) {
    const r = trendRate(series, 14, d); if (!r) continue;
    const ph = phaseOf(r.pctPerWeek);
    const cur = out[out.length - 1];
    if (cur && cur.phase === ph) { cur.to = d; cur.lbPerWeek = (cur.lbPerWeek + r.lbPerWeek) / 2; }
    else out.push({ phase: ph, from: cur ? d : first, to: d, lbPerWeek: r.lbPerWeek });
  }
  if (out.length) out[out.length - 1].to = last;
  return out;
}

// ---------- XP & levels ----------
export function xpTotal() {
  const db = getDB();
  const startXp = { novice: 0, intermediate: 1500, advanced: 6750 }[db.settings.experience];
  let xp = startXp;
  xp += doneWorkouts().length * 100;
  xp += list('cardio').length * 50;
  xp += list('yoga').length * 40;
  return xp;
}
// Level n needs 75*n*(n-1) xp: L5 = 1500, L10 = 6750.
export function levelFor(xp: number) {
  let n = 1; while (75 * (n + 1) * n <= xp) n++;
  const cur = 75 * n * (n - 1), next = 75 * (n + 1) * n;
  return { level: n, into: xp - cur, need: next - cur, tier: n >= 10 ? 'Advanced' : n >= 5 ? 'Intermediate' : 'Novice', nextTier: n >= 10 ? null : n >= 5 ? 10 : 5 };
}
export const currentLevel = () => levelFor(xpTotal());
export const maxDifficulty = (level: number) => (level >= 10 ? 2 : level >= 5 ? 1 : 0);

// Current strength estimate for an exercise from its last few sessions. Reps in reserve (from
// GRAVL's effort rating) count toward the estimate; older history is scaled down for detraining.
export function currentE1rm(exId: string) {
  const hist = exHistory(exId);
  if (!hist.length) return null;
  const recent = hist.slice(-3);
  let best = 0;
  for (const h of recent) for (const s of h.sets) if (s.w && s.r && s.r <= 15) best = Math.max(best, s.w * (1 + (s.r + (s.rir || 0)) / 30));
  if (!best) return null;
  const last = hist[hist.length - 1];
  // If you lowered the weight last time, the earlier, heavier sets overstate where you are now: cap the
  // estimate at what you managed at the weight you dropped to (this also feeds similar exercises).
  const cut = last.sets.some((s) => s.tw != null && s.w != null && s.tw > 0 && s.w < s.tw - 1e-9);
  if (cut) {
    const minW = Math.min(...last.sets.map((s) => s.w || Infinity));
    const capped = Math.max(0, ...last.sets.filter((s) => s.w === minW && s.r && s.r <= 15).map((s) => s.w! * (1 + (s.r! + (s.rir || 0)) / 30)));
    if (capped) best = Math.min(best, capped);
  }
  const days = daysBetween(last.date, today());
  const f = days > 120 ? 0.85 : days > 60 ? 0.9 : days > 21 ? 0.95 : 1;
  return { e1rm: best * f, lastDate: last.date, days, sessions: hist.length, last };
}
// Weight for a target number of reps, leaving `rir` reps in reserve.
export const weightFor = (e1: number, reps: number, rir = 2) => e1 / (1 + (reps + rir) / 30);
