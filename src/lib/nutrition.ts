import { FOODS, MEALS, BaseFood } from '../data/foods';
import { getDB, list, today, FoodLog, put } from './store';
import { weightSeries, trendRate, dateAdd } from './analytics';

export const DIET_TYPES: { id: string; label: string; excl: string[]; sources: string }[] = [
  { id: 'all', label: 'Everything', excl: [], sources: 'chicken, fish, eggs, Greek yogurt, lentils, whey' },
  { id: 'pesc', label: 'Pescatarian', excl: ['meat'], sources: 'salmon, tuna, shrimp, eggs, Greek yogurt, lentils' },
  { id: 'veg', label: 'Vegetarian — eggs & dairy', excl: ['meat', 'fish'], sources: 'Greek yogurt, eggs, paneer, cottage cheese, tofu, tempeh, lentils, whey' },
  { id: 'lacto', label: 'Vegetarian — dairy, no eggs', excl: ['meat', 'fish', 'egg'], sources: 'Greek yogurt, paneer, cottage cheese, tofu, lentils, whey' },
  { id: 'vegan', label: 'Vegan', excl: ['meat', 'fish', 'egg', 'dairy'], sources: 'tofu, tempeh, seitan, lentils, edamame, pea protein' },
];
export function dietAllows(tags: string[]) {
  const d = getDB().settings.diet;
  const ex = DIET_TYPES.find((x) => x.id === d.type)?.excl || [];
  return !tags.some((t) => ex.includes(t));
}
const avoided = (name: string) => getDB().settings.diet.avoid.some((a) => a && name.toLowerCase().includes(a.toLowerCase()));

export function allFoods(): BaseFood[] {
  const custom = list('foods').map((f) => ({ id: f.id, name: f.name, serving: f.serving, kcal: f.kcal, p: f.p, c: f.c, f: f.f, fib: f.fib, tags: f.tags || [] }));
  return [...custom, ...FOODS];
}
export const foodById = (id: string) => allFoods().find((f) => f.id === id);

export const lbToKg = (lb: number) => lb / 2.20462;
export function currentWeightLb() {
  const s = weightSeries();
  return s.length ? s[s.length - 1].trend : null;
}

// Estimated calories to maintain weight.
export function maintenanceEstimate() {
  const st = getDB().settings;
  if (st.diet.maintenance) return { kcal: st.diet.maintenance, source: 'set by you' };
  const lb = currentWeightLb() || 170;
  let base = lb * 15, source = 'estimate from body weight';
  if (st.heightCm && st.birthYear && st.sex) {
    const kg = lbToKg(lb), age = new Date().getFullYear() - st.birthYear;
    base = (10 * kg + 6.25 * st.heightCm - 5 * age + (st.sex === 'male' ? 5 : -161)) * 1.55;
    source = 'estimate from height, age and weight';
  }
  if (st.diet.adaptive) {
    const end = today(), start = dateAdd(end, -21);
    const logs = list('foodLogs').filter((f) => f.date >= start && f.date < end);
    const days = new Set(logs.map((l) => l.date));
    const r = trendRate(weightSeries(), 21);
    if (days.size >= 14 && r) {
      const avg = logs.reduce((a, l) => a + l.kcal * l.qty, 0) / days.size;
      const observed = avg - (r.lbPerWeek * 3500) / 7;
      base = 0.5 * base + 0.5 * observed;
      source = `adapted from ${days.size} days of logs and your weight trend`;
    }
  }
  return { kcal: Math.round(base / 10) * 10, source };
}

export function targets() {
  const st = getDB().settings;
  const lb = currentWeightLb() || 170;
  const m = maintenanceEstimate();
  const lbWk = (st.diet.rate * lb) / 100;
  const delta = st.diet.goal === 'maintain' ? 0 : Math.round((lbWk * 500) / 10) * 10 * (st.diet.goal === 'cut' ? -1 : 1);
  const kcal = m.kcal + delta;
  const p = Math.round(lbToKg(lb) * st.diet.gkg);
  const f = Math.round((kcal * st.diet.fatPct) / 9);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { kcal, p, c, f, fib: st.diet.fiber, maintenance: m.kcal, maintenanceSource: m.source, delta, lbWk };
}

export type Totals = { kcal: number; p: number; c: number; f: number; fib: number };
export function dayTotals(date = today()): Totals {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  for (const l of list('foodLogs')) if (l.date === date) { t.kcal += l.kcal * l.qty; t.p += l.p * l.qty; t.c += l.c * l.qty; t.f += l.f * l.qty; t.fib += l.fib * l.qty; }
  return t;
}
export const logsFor = (date = today()) => list('foodLogs').filter((l) => l.date === date).sort((a, b) => a.u - b.u);

// Diet ring: protein 40%, fiber/carbs/fat 20% each, each capped at 100%; >10% over calories caps the ring at 90%.
export function dietRing(t: Totals, tg = targets()) {
  const cap = (x: number) => Math.min(1, Math.max(0, x));
  let v = 0.4 * cap(t.p / tg.p) + 0.2 * cap(t.fib / tg.fib) + 0.2 * cap(t.c / Math.max(1, tg.c)) + 0.2 * cap(t.f / Math.max(1, tg.f));
  if (t.kcal > tg.kcal * 1.1) v = Math.min(v, 0.9);
  return v;
}

export function mealTotals(parts: [string, number][]) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  for (const [id, q] of parts) { const f = foodById(id); if (!f) continue; t.kcal += f.kcal * q; t.p += f.p * q; t.c += f.c * q; t.f += f.f * q; t.fib += f.fib * q; }
  return t;
}
// Pick meal ideas that fit the diet type and the gap left today.
export function suggestMeals(meal: string, remaining: Totals, n = 3) {
  return MEALS.filter((m) => m.parts.every(([id]) => { const f = foodById(id); return f && dietAllows(f.tags) && !avoided(f.name); }))
    .map((m) => {
      const t = mealTotals(m.parts);
      const fitP = Math.min(t.p, Math.max(0, remaining.p)) / Math.max(1, remaining.p);
      const over = Math.max(0, t.kcal - Math.max(250, remaining.kcal)) / 500;
      const sc = fitP * 2 + Math.min(t.fib, remaining.fib) / 30 + (m.meal.includes(meal) ? 0.8 : 0) - over + (t.p / Math.max(1, t.kcal)) * 3;
      return { m, t, sc };
    }).sort((a, b) => b.sc - a.sc).slice(0, n);
}
export const mealForHour = (h = new Date().getHours()) => (h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner');

export function logFood(x: Omit<FoodLog, 'id' | 'u'>) {
  return put('foodLogs', { ...x, id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), u: Date.now() } as FoodLog);
}
