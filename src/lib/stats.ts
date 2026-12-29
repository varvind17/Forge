// Numbers behind the Stats page.
import { list, today } from './store';
import { doneWorkouts, e1rm, dateAdd, weekStart, weightSeries, setsByMuscle, weeklyTarget, currentLevel } from './analytics';
import { exById, MUSCLES, FOCUS_GROUPS } from './exercises';
import { dayTotals, logsFor, targets, Totals } from './nutrition';
import { cardioPlan } from './daily';
import { weekPlannedMinutes, planState } from './runplans';
import { healthSeries, MetricId } from './health';
import { getDB } from './store';

export type Range = '4w' | '12w' | '6m' | '1y';
export const RANGES: [Range, string, number][] = [['4w', '4 wk', 28], ['12w', '12 wk', 84], ['6m', '6 mo', 182], ['1y', '1 yr', 364]];
export const rangeDays = (r: Range) => RANGES.find((x) => x[0] === r)![2];
const shortDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// Monday of each week in the range, oldest first.
export function weeksIn(days: number) {
  const end = weekStart(today());
  const n = Math.ceil(days / 7);
  return Array.from({ length: n }, (_, k) => dateAdd(end, -7 * (n - 1 - k)));
}

// ---------- strength ----------
const working = (w: ReturnType<typeof doneWorkouts>[number]) => w.ex.flatMap((e) => e.sets.filter((s) => s.done && !s.warm).map((s) => ({ s, exId: e.exId })));
export function strengthWeeks(days: number) {
  const ws = weeksIn(days);
  const all = doneWorkouts();
  return ws.map((wk) => {
    const end = dateAdd(wk, 6);
    const ww = all.filter((w) => w.date >= wk && w.date <= end);
    const sets = ww.flatMap(working);
    return { week: wk, label: shortDate(wk), workouts: ww.length, sets: sets.length, volume: sets.reduce((a, x) => a + (x.s.w || 0) * (x.s.r || 0), 0), minutes: ww.reduce((a, w) => a + (w.endedAt ? (w.endedAt - w.startedAt) / 60000 : w.minutes || 0), 0) };
  });
}
// Lifts with the most sessions in the range, each with its best estimated 1RM per session.
export function liftTrends(days: number, n = 8) {
  const from = dateAdd(today(), -days);
  const per = new Map<string, { date: string; v: number; w: number; r: number }[]>();
  for (const w of doneWorkouts()) {
    if (w.date < from) continue;
    for (const e of w.ex) {
      let best = 0, bw = 0, br = 0;
      for (const s of e.sets) if (s.done && !s.warm && s.w && s.r && s.r <= 12) { const v = e1rm(s.w, s.r); if (v > best) { best = v; bw = s.w; br = s.r; } }
      if (!best) continue;
      const arr = per.get(e.exId) || per.set(e.exId, []).get(e.exId)!;
      const same = arr.find((p) => p.date === w.date);
      if (same) { if (best > same.v) Object.assign(same, { v: best, w: bw, r: br }); } else arr.push({ date: w.date, v: best, w: bw, r: br });
    }
  }
  return Array.from(per.entries()).filter(([id]) => exById(id))
    .map(([id, pts]) => {
      pts.sort((a, b) => (a.date < b.date ? -1 : 1));
      const first = pts[0].v, last = pts[pts.length - 1].v;
      return { id, name: exById(id)!.n, pts, change: first ? (last - first) / first : 0, best: Math.max(...pts.map((p) => p.v)) };
    })
    .sort((a, b) => b.pts.length - a.pts.length || b.best - a.best).slice(0, n);
}
// New estimated-1RM bests, newest first.
export function recentPRs(days: number, n = 6) {
  const from = dateAdd(today(), -days);
  const best = new Map<string, number>();
  const out: { date: string; exId: string; name: string; w: number; r: number; v: number; prev: number }[] = [];
  for (const w of doneWorkouts()) {
    for (const e of w.ex) {
      for (const s of e.sets) {
        if (!s.done || s.warm || !s.w || !s.r || s.r > 12) continue;
        const v = e1rm(s.w, s.r), prev = best.get(e.exId) || 0;
        if (v > prev) {
          best.set(e.exId, v);
          if (prev > 0 && w.date >= from && exById(e.exId)) out.push({ date: w.date, exId: e.exId, name: exById(e.exId)!.n, w: s.w, r: s.r, v, prev });
        }
      }
    }
  }
  return out.reverse().filter((p, k, a) => a.findIndex((q) => q.exId === p.exId) === k).slice(0, n);
}
// Average working sets per week per muscle over the range, against the weekly target.
export function muscleSetsPerWeek(days: number) {
  const st = getDB().settings, lvl = currentLevel().level;
  const focus = st.focus.flatMap((f) => FOCUS_GROUPS[f] || []);
  const s = setsByMuscle(dateAdd(today(), -(days - 1)));
  const weeks = days / 7;
  return MUSCLES.map((m) => ({ id: m.id, name: m.label, v: (s[m.id] || 0) / weeks, target: weeklyTarget(m.id, lvl, focus), focus: focus.includes(m.id) }))
    .sort((a, b) => b.v / b.target - a.v / a.target);
}

// ---------- cardio ----------
export function cardioWeeks(days: number) {
  const ws = weeksIn(days);
  const all = list('cardio');
  const ex = healthSeries('exercise');
  return ws.map((wk) => {
    const end = dateAdd(wk, 6);
    const c = all.filter((x) => x.date >= wk && x.date <= end);
    const m = (k: string) => c.filter((x) => x.kind === k).reduce((a, x) => a + x.minutes, 0);
    const asOf = end > today() ? today() : end;
    const plan = cardioPlan(asOf);
    return { week: wk, label: shortDate(wk), z2: m('z2'), intervals: m('intervals'), other: m('other'), sessions: c.length, target: weekPlannedMinutes(asOf) ?? plan.z2Target,
      apple: ex.filter((h) => h.date >= wk && h.date <= end).reduce((a, h) => a + h.value, 0), appleDays: ex.filter((h) => h.date >= wk && h.date <= end).length };
  });
}
export function healthPoints(metric: MetricId, days: number) {
  return healthSeries(metric, dateAdd(today(), -days)).map((h) => ({ x: h.date, y: h.value }));
}
// Weekly averages for long ranges so a year of daily points stays readable.
export function weeklyAverage(points: { x: string; y: number }[]) {
  const by = new Map<string, number[]>();
  for (const p of points) { const k = weekStart(p.x); (by.get(k) || by.set(k, []).get(k)!).push(p.y); }
  return Array.from(by.entries()).sort().map(([x, v]) => ({ x, y: v.reduce((a, b) => a + b, 0) / v.length }));
}

// ---------- diet ----------
export type DietDay = Totals & { date: string; logged: boolean };
export function dietDays(days: number): DietDay[] {
  const out: DietDay[] = [];
  for (let k = days - 1; k >= 0; k--) { const d = dateAdd(today(), -k); out.push({ date: d, ...dayTotals(d), logged: logsFor(d).length > 0 }); }
  return out;
}
export function dietWeeks(days: number) {
  return weeksIn(days).map((wk) => {
    const dd = Array.from({ length: 7 }, (_, j) => dateAdd(wk, j)).filter((d) => d <= today() && logsFor(d).length);
    const t = dd.map((d) => dayTotals(d));
    const avg = (k: keyof Totals) => (t.length ? t.reduce((a, x) => a + x[k], 0) / t.length : 0);
    return { date: wk, label: shortDate(wk), kcal: avg('kcal'), p: avg('p'), c: avg('c'), f: avg('f'), fib: avg('fib'), logged: t.length > 0, n: t.length };
  });
}
export { targets };

// ---------- body ----------
export function weightPoints(days: number) {
  const from = dateAdd(today(), -days);
  const s = weightSeries().filter((p) => p.date >= from);
  return { daily: s.map((p) => ({ x: p.date, y: p.lb })), trend: s.map((p) => ({ x: p.date, y: p.trend })) };
}

// This week's cardio target: the run plan's key sessions, or the base plan's Zone 2 minutes.
export function cardioTarget() {
  const ps = planState();
  if (!ps) { const p = cardioPlan(today()); return { label: 'Zone 2 plan', target: p.z2Target, sub: `Zone 2 ${p.z2Done} of ${p.z2Target} min planned` }; }
  const key = ps.sessions.filter((s) => !s.opt).length;
  const done = Array.from(ps.done).filter((i) => !ps.sessions[i]?.opt).length;
  return { label: `${ps.plan.short} plan`, target: weekPlannedMinutes() || 0, sub: `${ps.plan.name}: ${done} of ${key} sessions this week` };
}
