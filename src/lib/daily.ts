// Daily rings, cardio plan and the "up next" queue.
import { getDB, list, today } from './store';
import { weekStart, daysBetween, dateAdd, strain, currentLevel } from './analytics';
import { dayTotals, dietRing, targets } from './nutrition';
import { FOCUS_GROUPS } from './exercises';
import { FLOWS } from '../data/yoga';

export function cardioMinutes(date: string) {
  return list('cardio').filter((c) => c.date === date).reduce((a, c) => a + c.minutes, 0);
}
export function trainDone(date: string) {
  const w = list('workouts').some((w) => w.status === 'done' && w.date === date);
  const y = list('yoga').filter((y) => y.date === date).reduce((a, y) => a + y.minutes, 0) >= 15;
  return w || y;
}
export function rings(date = today()) {
  const st = getDB().settings;
  const train = trainDone(date) ? 1 : 0;
  const cardio = Math.min(1, cardioMinutes(date) / st.cardio.dailyTarget);
  const diet = dietRing(dayTotals(date));
  return { train, cardio, diet, closed: train >= 1 && cardio >= 1 && diet >= 1 };
}
export function streak() {
  let n = 0, d = today();
  if (!rings(d).closed) d = dateAdd(d, -1);
  while (rings(d).closed && n < 400) { n++; d = dateAdd(d, -1); }
  return n;
}

// ---------- cardio plan ----------
export function maxHr() {
  const st = getDB().settings;
  if (st.cardio.maxHr) return st.cardio.maxHr;
  if (st.birthYear) return Math.round(208 - 0.7 * (new Date().getFullYear() - st.birthYear));
  return null;
}
export function cardioPlan(date = today()) {
  const st = getDB().settings;
  const week = Math.max(0, Math.floor(daysBetween(st.cardio.planStart, date) / 7));
  const z2Target = Math.min(st.cardio.capMinutes, Math.round((st.cardio.startMinutes * Math.pow(1.1, week)) / 5) * 5);
  const ws = weekStart(date);
  const thisWeek = list('cardio').filter((c) => c.date >= ws && c.date <= date);
  const z2Done = thisWeek.filter((c) => c.kind === 'z2').reduce((a, c) => a + c.minutes, 0);
  const intervalsDone = thisWeek.filter((c) => c.kind === 'intervals').length;
  const intervalTarget = week >= 2 ? 1 : 0;
  const hr = maxHr();
  const daysLeft = 7 - ((new Date(date + 'T12:00:00').getDay() + 6) % 7);
  const remaining = Math.max(0, z2Target - z2Done);
  const sessionsLeft = Math.max(1, Math.min(3, Math.ceil(daysLeft / 2)));
  const nextMinutes = remaining ? Math.max(20, Math.min(60, Math.round(remaining / sessionsLeft / 5) * 5)) : 0;
  return {
    week: week + 1, z2Target, z2Done, intervalTarget, intervalsDone, nextMinutes,
    z2Hr: hr ? [Math.round(hr * 0.6), Math.round(hr * 0.7)] : null,
    hardHr: hr ? [Math.round(hr * 0.85), Math.round(hr * 0.95)] : null,
    nextKind: intervalsDone < intervalTarget && daysLeft <= 5 ? 'intervals' : 'z2',
  };
}

// ---------- strain-driven yoga suggestion ----------
export function yogaSuggestion() {
  const st = getDB().settings;
  const lvl = currentLevel().level;
  const focus = st.focus.flatMap((f) => FOCUS_GROUPS[f] || []);
  const s = strain(Date.now(), lvl, focus);
  const high = Object.entries(s).filter(([, v]) => v >= st.strainThreshold).sort((a, b) => b[1] - a[1]);
  if (!high.length || !st.yogaSuggest) return { high, flow: null as null | typeof FLOWS[number], strain: s };
  const top = high.map(([m]) => m);
  const flow = FLOWS.map((f) => ({ f, sc: f.for.filter((m) => top.includes(m)).length })).sort((a, b) => b.sc - a.sc)[0];
  return { high, flow: flow && flow.sc > 0 ? flow.f : FLOWS[0], strain: s };
}
export { targets };
