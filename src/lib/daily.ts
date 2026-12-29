// Daily rings, cardio plan and the "up next" queue.
import { getDB, list, today } from './store';
import { weekStart, daysBetween, dateAdd, strain, currentLevel } from './analytics';
import { dayTotals, dietRing, targets } from './nutrition';
import { FOCUS_GROUPS } from './exercises';
import { FLOWS } from '../data/yoga';

export function cardioMinutes(date: string) {
  return list('cardio').filter((c) => c.date === date).reduce((a, c) => a + c.minutes, 0);
}
export function yogaMinutes(date: string) {
  return list('yoga').filter((y) => y.date === date).reduce((a, y) => a + y.minutes, 0);
}
export const liftOn = (date: string) => list('workouts').some((w) => w.status === 'done' && w.date === date);
// Cardio that counts as the day's session: 15+ min, not counting walks brought in from Apple Health or GRAVL.
const mainCardio = (c: { kind: string; mode: string; minutes: number }) => c.minutes >= 15 && !(c.kind === 'other' && /walk/i.test(c.mode));
export const cardioOn = (date: string) => list('cardio').some((c) => c.date === date && mainCardio(c));

// ---------- weekly rhythm: lift and cardio alternate day by day ----------
// The day after a lift is a cardio day and the day after cardio is a lift day; missing a day doesn't
// skip anything, the next session is just the other kind. You can pick a different session (or rest) for any day.
export type DayKind = 'lift' | 'cardio' | 'rest';
function autoKind(date: string): 'lift' | 'cardio' {
  let lastLift = '', lastCardio = '';
  for (const w of list('workouts')) if (w.status === 'done' && w.date < date && w.date > lastLift) lastLift = w.date;
  for (const c of list('cardio')) if (c.date < date && mainCardio(c) && c.date > lastCardio) lastCardio = c.date;
  if (!lastLift && !lastCardio) return 'lift';
  return lastLift >= lastCardio ? 'cardio' : 'lift';
}
export function dayKind(date = today()): { kind: DayKind; picked: boolean; auto: 'lift' | 'cardio' } {
  const auto = autoKind(date);
  const p = (getDB().settings.dayPlan || {})[date];
  if (p) return { kind: p, picked: true, auto };
  if (liftOn(date)) return { kind: 'lift', picked: false, auto };
  if (cardioOn(date)) return { kind: 'cardio', picked: false, auto };
  return { kind: auto, picked: false, auto };
}
// What tomorrow looks like if today's session gets done as planned.
export function tomorrowKind(date = today()): 'lift' | 'cardio' {
  const k = dayKind(date).kind;
  return k === 'rest' ? dayKind(date).auto : k === 'lift' ? 'cardio' : 'lift';
}

// ---------- rings ----------
// Session: today's lift, or cardio toward the cardio-day target (either one counts, as does 15+ min of
// yoga on a recovery day; a rest day you picked counts as done). Mobility: 5 min of yoga or balance,
// optional, so it isn't needed to close the day. Diet: macro rings.
export const MOBILITY_MIN = 5;
export function rings(date = today()) {
  const st = getDB().settings;
  const rest = (st.dayPlan || {})[date] === 'rest';
  const yoga = yogaMinutes(date);
  const planRun = list('cardio').some((c) => c.date === date && !!c.plan); // a run-plan session counts in full, whatever its length
  const session = rest || liftOn(date) || yoga >= 15 || planRun ? 1 : Math.min(1, cardioMinutes(date) / st.cardio.dailyTarget);
  const mobility = Math.min(1, yoga / MOBILITY_MIN);
  const diet = dietRing(dayTotals(date));
  return { session, mobility, diet, rest, closed: session >= 1 && diet >= 1 };
}
export function streak() {
  let n = 0, d = today();
  if (!rings(d).closed) d = dateAdd(d, -1);
  while (rings(d).closed && n < 400) { n++; d = dateAdd(d, -1); }
  return n;
}

// ---------- daily mobility (5–10 min, morning or evening, optional) ----------
// Alternates balance/proprioception work with mobility so each gets done every other day.
const BALANCE = ['balance', 'prop_mix'];
export function dailyMobility(date = today(), hour = new Date().getHours()) {
  const done = yogaMinutes(date);
  const slot: 'AM' | 'PM' = hour < 14 ? 'AM' : 'PM';
  const balanceRecently = list('yoga').some((y) => BALANCE.includes(y.flowId) && y.date <= date && daysBetween(y.date, date) <= 1);
  const lifted = liftOn(date);
  const id = slot === 'AM' ? (balanceRecently ? 'morning' : 'balance') : balanceRecently ? (lifted ? 'cooldown' : 'evening') : 'prop_mix';
  const flow = FLOWS.find((f) => f.id === id) || FLOWS[0];
  const alt = FLOWS.filter((f) => f.id !== flow.id && f.short);
  return { flow, alt, slot, done, doneToday: done >= MOBILITY_MIN, balanceRecently };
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
