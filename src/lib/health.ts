// Apple Health data, brought in by an iOS Shortcut (or a Health export app).
// A home-screen web app can't read HealthKit itself, so a Shortcut reads Health and hands Forge plain text:
//   one line per sample:  metric;date;value      e.g.  rhr;Dec 28, 2026 at 6:58 AM;54
//   workouts:            workout;start;minutes;type[;avg HR]
// Commas work as separators too.
// Dates can be in Shortcuts' default style or ISO. Health Auto Export JSON files work too.
import { getDB, put, list, Cardio, HealthDay, today } from './store';

export type MetricId = 'rhr' | 'vo2' | 'hrv' | 'steps' | 'exercise' | 'active' | 'walkhr' | 'weight';
export const METRICS: Record<MetricId, { label: string; unit: string; sum: boolean; digits: number; better: 'up' | 'down' | null }> = {
  vo2: { label: 'VO₂ max', unit: 'mL/kg/min', sum: false, digits: 1, better: 'up' },
  rhr: { label: 'Resting heart rate', unit: 'bpm', sum: false, digits: 0, better: 'down' },
  hrv: { label: 'Heart rate variability', unit: 'ms', sum: false, digits: 0, better: 'up' },
  walkhr: { label: 'Walking heart rate', unit: 'bpm', sum: false, digits: 0, better: 'down' },
  steps: { label: 'Steps', unit: 'steps', sum: true, digits: 0, better: 'up' },
  exercise: { label: 'Exercise minutes', unit: 'min', sum: true, digits: 0, better: 'up' },
  active: { label: 'Active energy', unit: 'kcal', sum: true, digits: 0, better: null },
  weight: { label: 'Weight', unit: 'lb', sum: false, digits: 1, better: null },
};
const ALIAS: [RegExp, MetricId][] = [
  [/^(rhr|resting.?heart.?rate|resting_heart_rate)$/, 'rhr'],
  [/^(vo2|vo2.?max|vo2_max|cardio.?fitness)$/, 'vo2'],
  [/^(hrv|heart.?rate.?variability.*)$/, 'hrv'],
  [/^(walkhr|walking.?heart.?rate.*)$/, 'walkhr'],
  [/^(steps?|step.?count)$/, 'steps'],
  [/^(exercise|exercise.?minutes|exercise.?time|apple.?exercise.?time)$/, 'exercise'],
  [/^(active|active.?energy.*|active.?calories)$/, 'active'],
  [/^(weight|body.?mass|weight_body_mass)$/, 'weight'],
];
const metricOf = (s: string) => { const k = s.trim().toLowerCase(); return ALIAS.find(([r]) => r.test(k))?.[1]; };

// Dates: "Dec 28, 2026 at 6:58 AM", "28 Dec 2026 at 06:58", "2026-12-28T06:58:00-05:00", "2026-12-28 06:58:00 -0500", "12/28/26, 6:58 AM".
export function parseDate(s: string): Date | null {
  let t = s.trim().replace(/\u202f|\u00a0/g, ' ').replace(/\s+at\s+/i, ' ');
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0));
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s*(?:(\d{1,2}):(\d{2})\s*(AM|PM)?)?/i);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    let h = +(m[4] || 12); if (m[6]) { if (/pm/i.test(m[6]) && h < 12) h += 12; if (/am/i.test(m[6]) && h === 12) h = 0; }
    return new Date(y, +m[1] - 1, +m[2], h, +(m[5] || 0));
  }
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d;
}
const dayOf = (d: Date) => today(d);
const num = (s: string) => { const n = parseFloat(String(s).replace(/,/g, '').replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : NaN; };

type Sample = { metric: MetricId; date: string; value: number };
type WorkoutIn = { start: Date; minutes: number; type: string; avgHr?: number };
export type ParseResult = { samples: Sample[]; workouts: WorkoutIn[]; skipped: number };

export function parseHealth(text: string): ParseResult {
  const t = text.replace(/^\uFEFF/, '').trim();
  if (t.startsWith('{') || t.startsWith('[')) return parseJSON(t);
  const samples: Sample[] = [], workouts: WorkoutIn[] = [];
  let skipped = 0;
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // Preferred: semicolons (rhr;date;value), since Shortcuts' dates and big numbers contain commas.
    const sep = line.includes(';') ? ';' : line.includes('|') ? '|' : null;
    if (sep) {
      const parts = line.split(sep).map((x) => x.trim());
      if (/^workouts?$/i.test(parts[0])) {
        const start = parseDate(parts[1] || ''); const minutes = num(parts[2] || '');
        const hr = parts[4] ? num(parts[4]) : NaN;
        if (start && minutes > 0) workouts.push({ start, minutes: Math.round(minutes > 600 ? minutes / 60 : minutes), type: parts[3] || 'Workout', avgHr: hr > 30 ? Math.round(hr) : undefined });
        else skipped++;
        continue;
      }
      const metric = metricOf(parts[0]); const d = parseDate(parts[1] || ''); let v = num(parts[2] || '');
      if (!metric || !d || !isFinite(v)) { skipped++; continue; }
      if (metric === 'weight' && /kg/i.test(parts[2])) v *= 2.20462;
      if (metric === 'exercise' && /\b(s|sec)\b/i.test(parts[2])) v /= 60;
      samples.push({ metric, date: dayOf(d), value: v });
      continue;
    }
    const first = line.indexOf(',');
    if (first < 0) { skipped++; continue; }
    const key = line.slice(0, first);
    const rest = line.slice(first + 1);
    if (/^workouts?$/i.test(key.trim())) {
      // workout,<start>,<minutes>,<type>[,avgHR]: the date itself may contain commas, so read from the right.
      const parts = rest.split(',');
      const hasHr = parts.length >= 4 && isFinite(num(parts[parts.length - 1])) && !isFinite(num(parts[parts.length - 2]));
      const avgHr = hasHr ? num(parts.pop()!) : undefined;
      const type = (parts.pop() || '').trim();
      const minutes = num(parts.pop() || '');
      const start = parseDate(parts.join(','));
      if (start && minutes > 0) workouts.push({ start, minutes: Math.round(minutes > 600 ? minutes / 60 : minutes), type, avgHr: avgHr && avgHr > 30 ? Math.round(avgHr) : undefined });
      else skipped++;
      continue;
    }
    const metric = metricOf(key);
    const cut = rest.lastIndexOf(',');
    if (!metric || cut < 0) { skipped++; continue; }
    const d = parseDate(rest.slice(0, cut));
    let v = num(rest.slice(cut + 1));
    if (!d || !isFinite(v)) { skipped++; continue; }
    if (metric === 'weight' && /kg/i.test(rest.slice(cut + 1))) v *= 2.20462;
    if (metric === 'exercise' && /\b(s|sec)\b/i.test(rest.slice(cut + 1))) v /= 60;
    samples.push({ metric, date: dayOf(d), value: v });
  }
  return { samples, workouts, skipped };
}

// Health Auto Export's JSON: { data: { metrics: [{ name, units, data: [{ date, qty }] }], workouts: [...] } }
function parseJSON(t: string): ParseResult {
  const samples: Sample[] = [], workouts: WorkoutIn[] = [];
  let skipped = 0;
  let j: any;
  try { j = JSON.parse(t); } catch { return { samples, workouts, skipped: 1 }; }
  const root = j.data || j;
  for (const m of root.metrics || []) {
    const metric = metricOf(String(m.name || ''));
    if (!metric) continue;
    const kg = /kg/i.test(m.units || '');
    for (const p of m.data || []) {
      const d = parseDate(String(p.date || '')); const v = +(p.qty ?? p.Avg ?? p.avg);
      if (!d || !isFinite(v)) { skipped++; continue; }
      samples.push({ metric, date: dayOf(d), value: metric === 'weight' && kg ? v * 2.20462 : metric === 'exercise' && /s$|sec/i.test(m.units || '') ? v / 60 : v });
    }
  }
  for (const w of root.workouts || []) {
    const start = parseDate(String(w.start || w.startDate || ''));
    const dur = +(w.duration ?? 0);
    const minutes = dur > 600 ? dur / 60 : dur; // seconds in newer exports, minutes in older ones
    const hr = w.avgHeartRate?.qty ?? w.heartRate?.avg?.qty ?? w.averageHeartRate;
    if (start && minutes > 0) workouts.push({ start, minutes: Math.round(minutes), type: String(w.name || 'Workout'), avgHr: hr ? Math.round(+hr) : undefined });
  }
  return { samples, workouts, skipped };
}

const STRENGTH = /strength|weight|lifting|core training|cooldown|cool down|flexibility|yoga|pilates|mind|stretch/i;
const INTERVALS = /hiit|interval|high intensity/i;

export type ImportSummary = { days: number; metrics: MetricId[]; workouts: number; weights: number; skipped: number; changed: number };

// Saves one value per metric per day (averages for heart metrics, totals for steps and minutes).
// Only writes what changed, so importing the same file again doesn't trigger another sync.
export function importHealth(text: string): ImportSummary {
  const r = parseHealth(text);
  const groups = new Map<string, { metric: MetricId; date: string; vals: number[] }>();
  for (const s of r.samples) {
    const k = `${s.metric}|${s.date}`;
    (groups.get(k) || groups.set(k, { metric: s.metric, date: s.date, vals: [] }).get(k)!).vals.push(s.value);
  }
  const db = getDB();
  let changed = 0, weights = 0;
  const days = new Set<string>();
  for (const g of groups.values()) {
    const meta = METRICS[g.metric];
    const v = meta.sum ? g.vals.reduce((a, b) => a + b, 0) : g.vals.reduce((a, b) => a + b, 0) / g.vals.length;
    const value = +v.toFixed(meta.digits + 1);
    days.add(g.date);
    if (g.metric === 'weight') {
      // Fills days with no Forge weigh-in (e.g. from a smart scale); never overwrites one you logged.
      const cur = db.weights['w' + g.date];
      if (!cur || cur.del) { put('weights', { id: 'w' + g.date, u: 0, date: g.date, lb: +value.toFixed(1), src: 'health' } as any); weights++; changed++; }
      else if ((cur as any).src === 'health' && Math.abs(cur.lb - value) > 0.05) { put('weights', { ...cur, lb: +value.toFixed(1) }); changed++; }
      continue;
    }
    const id = `h_${g.metric}_${g.date}`;
    const cur = db.health[id];
    if (cur && !cur.del && Math.abs(cur.value - value) < 1e-6) continue;
    put('health', { id, u: 0, date: g.date, metric: g.metric, value } as HealthDay);
    changed++;
  }
  let workouts = 0;
  for (const w of r.workouts) {
    if (STRENGTH.test(w.type)) continue;
    const date = dayOf(w.start);
    const id = 'hw_' + w.start.getTime();
    const kind: Cardio['kind'] = INTERVALS.test(w.type) ? 'intervals' : 'other';
    const cur = db.cardio[id];
    if (cur && !cur.del && cur.minutes === w.minutes && cur.mode === w.type) continue;
    put('cardio', { id, u: 0, date, kind, mode: w.type || 'Workout', minutes: w.minutes, avgHr: w.avgHr, note: 'From Apple Health' });
    workouts++; changed++;
  }
  return { days: days.size, metrics: Array.from(new Set(r.samples.map((s) => s.metric))), workouts, weights, skipped: r.skipped, changed };
}

export function healthSeries(metric: MetricId, from = '0000', to = '9999') {
  return list('health').filter((h) => h.metric === metric && h.date >= from && h.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
}
export function latestHealth(metric: MetricId) {
  const s = healthSeries(metric);
  return s.length ? s[s.length - 1] : null;
}
export const hasHealth = () => list('health').length > 0;

export function hashText(t: string) {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + t.length;
}
