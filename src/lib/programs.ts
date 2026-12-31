import { getDB, today, uid, Workout, ExLog, SetLog, Gym, list } from './store';
import { runPeakWeek } from './runplans';
import { exByName, exById, available, loadOptions, roundTo, nextUp, isCompound, Ex, FOCUS_GROUPS, activeGym, allExercises } from './exercises';
import { exHistory, doneWorkouts, currentLevel, maxDifficulty, strain, bestE1rm, weightFor, daysBetween } from './analytics';
import { estimateFor, habitsFor, patternOf } from './similar';
const RUN_LEGS = ['quadriceps', 'hamstrings', 'glutes', 'calves'];

// Candidate exercises for each movement slot, best first. Names match the exercise library.
export const SLOTS: Record<string, { label: string; c: string[] }> = {
  squat: { label: 'Squat', c: ['Barbell Squat', 'Front Squat (Clean Grip)', 'Hack Squat', 'Leg Press', 'Smith Machine Squat', 'Dumbbell Goblet Squat', 'Goblet Squat', 'Bulgarian Split Squat', 'Dumbbell Squat', 'Squats - With Bands', 'Bodyweight Squat'] },
  hinge: { label: 'Hinge', c: ['Romanian Deadlift', 'Barbell Deadlift', 'Trap Bar Deadlift', 'Dumbbell Romanian Deadlift', 'Kettlebell One-Legged Deadlift', 'Pull Through', 'Band Good Morning (Pull Through)', 'Nordic Hamstring Curl', 'Hyperextensions (Back Extensions)', 'Single-Leg Hip Thrust'] },
  deadlift: { label: 'Deadlift', c: ['Barbell Deadlift', 'Trap Bar Deadlift', 'Romanian Deadlift', 'Dumbbell Romanian Deadlift', 'Kettlebell One-Legged Deadlift', 'Band Good Morning (Pull Through)'] },
  single_leg: { label: 'Single leg', c: ['Bulgarian Split Squat', 'Dumbbell Reverse Lunge', 'Split Squat with Dumbbells', 'Dumbbell Step Ups', 'Dumbbell Lunges', 'Barbell Lunge', 'Bodyweight Walking Lunge'] },
  glute: { label: 'Glutes', c: ['Barbell Hip Thrust', 'Hip Thrust Machine', 'Dumbbell Hip Thrust', 'Single-Leg Hip Thrust', 'Banded Glute Bridge', 'Single Leg Glute Bridge', 'Butt Lift (Bridge)'] },
  hpush: { label: 'Press', c: ['Barbell Bench Press - Medium Grip', 'Dumbbell Bench Press', 'Machine Bench Press', 'Leverage Chest Press', 'Smith Machine Bench Press', 'Cable Chest Press', 'Band Chest Press', 'Pushups'] },
  ipush: { label: 'Incline press', c: ['Incline Dumbbell Press', 'Barbell Incline Bench Press - Medium Grip', 'Leverage Incline Chest Press', 'Smith Machine Incline Bench Press', 'Incline Cable Chest Press', 'Push-Ups With Feet Elevated', 'Pushups'] },
  vpush: { label: 'Overhead press', c: ['Standing Military Press', 'Seated Dumbbell Press', 'Dumbbell Shoulder Press', 'Machine Shoulder (Military) Press', 'Leverage Shoulder Press', 'Arnold Dumbbell Press', 'Two-Arm Kettlebell Military Press', 'Shoulder Press - With Bands', 'Pike Push-Up'] },
  hpull: { label: 'Row', c: ['Chest-Supported Dumbbell Row', 'Seated Cable Rows', 'Bent Over Barbell Row', 'One-Arm Dumbbell Row', 'Leverage High Row', 'T-Bar Row with Handle', 'Band Seated Row', 'Inverted Row', 'Inverted Table Row'] },
  row_alt: { label: 'Row 2', c: ['One-Arm Dumbbell Row', 'Seated One-arm Cable Pulley Rows', 'Seated Cable Rows', 'Bent Over Two-Dumbbell Row', 'Band Seated Row', 'Inverted Table Row'] },
  vpull: { label: 'Pull-down', c: ['Pullups', 'Wide-Grip Lat Pulldown', 'Close-Grip Front Lat Pulldown', 'Chin-Up', 'Underhand Cable Pulldowns', 'Band Lat Pulldown', 'Dumbbell Pullover'] },
  chest_iso: { label: 'Chest fly', c: ['Cable Crossover', 'Low-to-High Cable Fly', 'Butterfly', 'Dumbbell Flyes', 'Incline Dumbbell Flyes', 'Pushups'] },
  lateral: { label: 'Side delts', c: ['Cable Lateral Raise', 'Side Lateral Raise', 'Seated Side Lateral Raise', 'Lateral Raise - With Bands', 'Prone Y-T-W Raise'] },
  rear_delt: { label: 'Rear delts', c: ['Face Pull', 'Band Face Pull', 'Reverse Machine Flyes', 'Reverse Flyes', 'Band Pull Apart', 'Prone Y-T-W Raise'] },
  biceps: { label: 'Biceps', c: ['Incline Dumbbell Curl', 'Dumbbell Bicep Curl', 'Barbell Curl', 'EZ-Bar Curl', 'Standing Biceps Cable Curl', 'Machine Bicep Curl', 'Band Biceps Curl'] },
  biceps2: { label: 'Biceps 2', c: ['Hammer Curls', 'Cable Hammer Curls - Rope Attachment', 'Dumbbell Bicep Curl', 'Band Biceps Curl'] },
  triceps: { label: 'Triceps', c: ['Triceps Pushdown - Rope Attachment', 'Triceps Pushdown', 'EZ-Bar Skullcrusher', 'Seated Triceps Press', 'Machine Triceps Extension', 'Dips - Triceps Version', 'Band Triceps Pushdown', 'Bench Dips', 'Push-Ups - Close Triceps Position'] },
  triceps2: { label: 'Triceps 2', c: ['Seated Triceps Press', 'EZ-Bar Skullcrusher', 'Tricep Dumbbell Kickback', 'Band Triceps Pushdown', 'Bench Dips'] },
  quad_iso: { label: 'Quads', c: ['Leg Extensions', 'Single-Leg Leg Extension', 'Leg Press', 'Dumbbell Goblet Squat', 'Bodyweight Squat'] },
  ham_iso: { label: 'Hamstring curl', c: ['Seated Leg Curl', 'Lying Leg Curls', 'Standing Leg Curl', 'Ball Leg Curl', 'Nordic Hamstring Curl', 'Dumbbell Romanian Deadlift', 'Band Good Morning (Pull Through)'] },
  calves: { label: 'Calves', c: ['Standing Calf Raises', 'Seated Calf Raise', 'Calf Press On The Leg Press Machine', 'Smith Machine Calf Raise', 'Standing Dumbbell Calf Raise', 'Calf Raises - With Bands'] },
  core: { label: 'Core', c: ['Cable Crunch', 'Ab Roller', 'Hanging Leg Raise', 'Pallof Press', 'Dead Bug', 'Plank', 'Reverse Crunch', 'Copenhagen Plank'] },
  adductor: { label: 'Adductors', c: ['Copenhagen Plank', 'Thigh Adductor', 'Cable Hip Adduction', 'Band Hip Adductions'] },
  abductor: { label: 'Abductors', c: ['Thigh Abductor', 'Monster Walk'] },
  traps: { label: 'Traps', c: ['Dumbbell Shrug', 'Barbell Shrug', 'Cable Shrugs', 'Leverage Shrug', 'Smith Machine Behind the Back Shrug', "Farmer's Carry", 'Scapular Pull-Up'] },
  forearms: { label: 'Forearms', c: ['Seated Dumbbell Palms-Up Wrist Curl', 'Seated Palm-Up Barbell Wrist Curl', 'Cable Wrist Curl', 'Seated Dumbbell Palms-Down Wrist Curl', "Farmer's Carry", 'Wrist Roller', 'Dead Hang'] },
  low_back: { label: 'Low back', c: ['Hyperextensions (Back Extensions)', 'Hyperextensions With No Hyperextension Bench', 'Seated Good Mornings', 'Superman', 'Bird Dog'] },
  // fixed barbell lifts used by StrongLifts and 5/3/1, with fallbacks
  bb_squat: { label: 'Squat', c: ['Barbell Squat', 'Smith Machine Squat', 'Leg Press', 'Dumbbell Goblet Squat', 'Goblet Squat', 'Bodyweight Squat'] },
  bb_bench: { label: 'Bench press', c: ['Barbell Bench Press - Medium Grip', 'Smith Machine Bench Press', 'Dumbbell Bench Press', 'Machine Bench Press', 'Pushups'] },
  bb_row: { label: 'Row', c: ['Bent Over Barbell Row', 'Smith Machine Bent Over Row', 'One-Arm Dumbbell Row', 'Seated Cable Rows', 'Band Seated Row', 'Inverted Table Row'] },
  bb_ohp: { label: 'Overhead press', c: ['Standing Military Press', 'Smith Machine Overhead Shoulder Press', 'Seated Dumbbell Press', 'Machine Shoulder (Military) Press', 'Pike Push-Up'] },
  bb_dead: { label: 'Deadlift', c: ['Barbell Deadlift', 'Trap Bar Deadlift', 'Dumbbell Romanian Deadlift', 'Single-Leg Hip Thrust'] },
  chin: { label: 'Chin-up', c: ['Chin-Up', 'Pullups', 'Underhand Cable Pulldowns', 'Wide-Grip Lat Pulldown', 'Band Lat Pulldown'] },
};

type S = { slot: string; sets: number; lo: number; hi: number; amrap?: boolean };
const s = (slot: string, sets: number, lo: number, hi: number): S => ({ slot, sets, lo, hi });

export type Program = { id: string; name: string; meta: string; summary: string; freq: string; vol: string; prog: string; trade: string; days: { key: string; title: string; slots: S[] }[]; progression: 'double' | 'linear' | '531' };
export const PROGRAMS: Program[] = [
  { id: 'afb', name: 'Adaptive Full Body', meta: '3–4 days · all levels · default', progression: 'double',
    summary: 'Most muscles every session. Weekly sets per muscle are tuned from your strain, focus muscles and level, and every exercise fits your gym preset.',
    freq: '2–3× / week', vol: '10–20 sets, auto', prog: 'Reps, then load', trade: 'Less predictable week to week than a fixed template.',
    days: [
      { key: 'A', title: 'Full Body A', slots: [s('squat', 3, 6, 10), s('hpush', 3, 6, 10), s('hpull', 3, 8, 12), s('ham_iso', 2, 10, 15), s('lateral', 3, 12, 20), s('biceps', 2, 10, 15), s('core', 2, 10, 15)] },
      { key: 'B', title: 'Full Body B', slots: [s('hinge', 3, 6, 10), s('ipush', 3, 8, 12), s('vpull', 3, 8, 12), s('single_leg', 2, 8, 12), s('rear_delt', 2, 12, 20), s('triceps', 2, 10, 15), s('calves', 2, 10, 15)] },
      { key: 'C', title: 'Full Body C', slots: [s('glute', 3, 8, 12), s('vpush', 3, 6, 10), s('row_alt', 3, 8, 12), s('quad_iso', 2, 10, 15), s('chest_iso', 2, 12, 15), s('biceps2', 2, 10, 15), s('triceps2', 2, 10, 15), s('adductor', 2, 8, 12)] },
    ] },
  { id: 'sl5', name: 'StrongLifts 5×5', meta: '3 days · beginner · barbell needed', progression: 'linear',
    summary: 'Two short alternating workouts built on five barbell lifts. Add 5 lb every session (10 lb on deadlift) until you stall, then drop 10% and build back.',
    freq: 'Squat 3× / wk', vol: 'Low', prog: 'Every session', trade: 'Little arm, shoulder or back-detail work; stalls quickly past the beginner stage.',
    days: [
      { key: 'A', title: 'StrongLifts A', slots: [s('bb_squat', 5, 5, 5), s('bb_bench', 5, 5, 5), s('bb_row', 5, 5, 5)] },
      { key: 'B', title: 'StrongLifts B', slots: [s('bb_squat', 5, 5, 5), s('bb_ohp', 5, 5, 5), s('bb_dead', 1, 5, 5)] },
    ] },
  { id: 'ppl', name: 'Push / Pull / Legs', meta: '6 days or rolling · intermediate', progression: 'double',
    summary: 'Split by movement: pushing, pulling, legs, then repeat. High volume, so it suits weeks when you can train most days. Do it as a rolling rotation on any days you have.',
    freq: '2× / week', vol: 'High, 15–20', prog: 'Double progression', trade: 'Missing days slows the rotation; heavy time commitment.',
    days: [
      { key: 'Push', title: 'Push', slots: [s('hpush', 4, 6, 10), s('vpush', 3, 8, 12), s('ipush', 3, 8, 12), s('lateral', 3, 12, 20), s('triceps', 3, 10, 15), s('chest_iso', 2, 12, 15)] },
      { key: 'Pull', title: 'Pull', slots: [s('vpull', 4, 6, 10), s('hpull', 3, 8, 12), s('row_alt', 3, 8, 12), s('rear_delt', 3, 12, 20), s('biceps', 3, 10, 15), s('biceps2', 2, 10, 15)] },
      { key: 'Legs', title: 'Legs', slots: [s('squat', 4, 6, 10), s('hinge', 3, 8, 12), s('single_leg', 3, 8, 12), s('ham_iso', 3, 10, 15), s('quad_iso', 2, 12, 15), s('calves', 3, 10, 15), s('core', 2, 10, 15)] },
    ] },
  { id: 'phul', name: 'Upper / Lower (PHUL)', meta: '4 days · intermediate', progression: 'double',
    summary: 'Two heavy days in the 3–5 rep range and two muscle-building days at 8–12 reps. An even split of strength and size.',
    freq: '2× / week', vol: 'Moderate–high', prog: 'Weekly load jumps', trade: 'Long sessions; four set days a week.',
    days: [
      { key: 'UP', title: 'Upper Power', slots: [s('bb_bench', 4, 3, 5), s('bb_row', 4, 3, 5), s('vpush', 3, 5, 8), s('vpull', 3, 6, 10), s('biceps', 2, 6, 10), s('triceps', 2, 6, 10)] },
      { key: 'LP', title: 'Lower Power', slots: [s('bb_squat', 4, 3, 5), s('deadlift', 3, 3, 5), s('single_leg', 3, 10, 15), s('ham_iso', 3, 6, 10), s('calves', 4, 6, 10)] },
      { key: 'UH', title: 'Upper Hypertrophy', slots: [s('ipush', 4, 8, 12), s('chest_iso', 3, 8, 12), s('hpull', 4, 8, 12), s('vpull', 3, 8, 12), s('lateral', 3, 10, 15), s('biceps2', 3, 8, 12), s('triceps2', 3, 8, 12)] },
      { key: 'LH', title: 'Lower Hypertrophy', slots: [s('squat', 4, 8, 12), s('single_leg', 3, 8, 12), s('quad_iso', 3, 10, 15), s('ham_iso', 3, 10, 15), s('glute', 3, 8, 12), s('calves', 4, 10, 15)] },
    ] },
  { id: '531', name: '5/3/1 Boring But Big', meta: '4 days · intermediate +', progression: '531',
    summary: 'Monthly waves at 65–95% of a training max on squat, bench, deadlift and press, then 5 × 10 of the same lift at 50%. Slow, steady strength progress.',
    freq: '1–2× / week', vol: 'Moderate', prog: 'Monthly, +5–10 lb', trade: 'Slow by design; less direct work for smaller muscles.',
    days: [
      { key: 'OHP', title: '5/3/1 · Press', slots: [s('bb_ohp', 3, 5, 5), s('bb_ohp', 5, 10, 10), s('chin', 5, 8, 10), s('core', 3, 10, 15)] },
      { key: 'DL', title: '5/3/1 · Deadlift', slots: [s('bb_dead', 3, 5, 5), s('bb_dead', 5, 10, 10), s('ham_iso', 3, 10, 12), s('core', 3, 10, 15)] },
      { key: 'BP', title: '5/3/1 · Bench', slots: [s('bb_bench', 3, 5, 5), s('bb_bench', 5, 10, 10), s('bb_row', 5, 10, 10), s('triceps', 3, 10, 15)] },
      { key: 'SQ', title: '5/3/1 · Squat', slots: [s('bb_squat', 3, 5, 5), s('bb_squat', 5, 10, 10), s('ham_iso', 3, 10, 12), s('core', 3, 10, 15)] },
    ] },
];
export const programById = (id: string) => PROGRAMS.find((p) => p.id === id) || PROGRAMS[0];

// Slot that trains each muscle, for focus muscles a day would otherwise miss.
const FOCUS_SLOT: Record<string, [string, number, number]> = {
  chest: ['chest_iso', 10, 15], shoulders: ['lateral', 12, 20], lats: ['vpull', 8, 12], 'middle back': ['row_alt', 8, 12], traps: ['traps', 10, 15],
  biceps: ['biceps', 10, 15], triceps: ['triceps', 10, 15], forearms: ['forearms', 12, 20], abdominals: ['core', 10, 15], 'lower back': ['low_back', 10, 15],
  glutes: ['glute', 8, 12], quadriceps: ['quad_iso', 10, 15], hamstrings: ['ham_iso', 10, 15], adductors: ['adductor', 10, 15], abductors: ['abductor', 12, 20], calves: ['calves', 10, 15],
};
export function pickExercise(slot: string, g: Gym, maxLv: number, exclude: string[] = []): Ex | undefined {
  const pref = getDB().settings.slotPrefs[slot];
  if (pref) { const e = exById(pref); if (e && available(e, g) && !exclude.includes(e.id)) return e; }
  const cands = (SLOTS[slot]?.c || []).map((n) => exByName(n)).filter(Boolean) as Ex[];
  const ok = cands.filter((e) => e.lv <= maxLv && available(e, g) && !exclude.includes(e.id));
  // Prefer a lift you've done recently (e.g. from imported history) so weights carry over.
  // Your own exercises (e.g. ones added from GRAVL) count too when they're the same movement.
  const pat = cands[0] ? patternOf(cands[0]) : 'other';
  const mine = pat === 'other' ? [] : allExercises().filter((e) => e.custom && e.c === 'strength' && patternOf(e) === pat && available(e, g) && !exclude.includes(e.id));
  const used = [...ok, ...mine].map((e) => ({ e, h: exHistory(e.id) })).filter((x) => x.h.length && daysBetween(x.h[x.h.length - 1].date, today()) <= 120)
    .sort((a, b) => b.h[b.h.length - 1].ts - a.h[a.h.length - 1].ts);
  if (used.length) return used[0].e;
  return ok[0] || cands.find((e) => available(e, g) && !exclude.includes(e.id));
}
export function similarExercises(exId: string, g: Gym, maxLv = 2) {
  const e = exById(exId); if (!e) return [];
  return allExercises().filter((x) => x.id !== e.id && x.c === e.c && x.p[0] === e.p[0] && available(x, g) && x.lv <= maxLv)
    .sort((a, b) => score(b, e) - score(a, e)).slice(0, 12);
}
function score(x: Ex, e: Ex) { return (x.m === e.m ? 2 : 0) + (x.f === e.f ? 1 : 0) + x.s.filter((m) => e.s.includes(m)).length * 0.5 - x.lv * 0.3; }

// Which day of the program is next.
export function nextDay(p: Program) {
  const done = doneWorkouts().filter((w) => w.programId === p.id);
  const last = done[done.length - 1];
  if (!last) return { day: p.days[0], index: 0, count: 0 };
  const i = p.days.findIndex((d) => d.key === last.dayKey);
  const idx = (i + 1) % p.days.length;
  return { day: p.days[idx], index: idx, count: done.length };
}

const restFor = (e: Ex | undefined) => (isCompound(e) ? getDB().settings.rest.compound : getDB().settings.rest.isolation);
// Minutes a slot takes: each set ~45 s of work plus rest.
const slotMinutes = (e: Ex | undefined, sets: number) => (sets * (40 + restFor(e))) / 60;

// ---------- effort rating (reps in reserve) ----------
// After each working set you rate how many more reps you could have done: Easy 3+, Medium 1–2, Hard 0.
// Medium is the target, so the chooser below aims for about 1.5 reps left.
export type Effort = 'easy' | 'medium' | 'hard';
export const EFFORT_RIR: Record<Effort, number> = { easy: 3, medium: 1.5, hard: 0 };
export const TARGET_RIR = 1.5;
export const effortOf = (rir?: number): Effort | null => (rir === undefined || rir === null ? null : rir >= 2.5 ? 'easy' : rir >= 1 ? 'medium' : 'hard');
// "3+" usually means 3–5 left, so Easy counts as 4 when working out how much harder to go.
const capacityRir = (rir: number) => (rir >= 2.5 ? 4 : rir);

// Best weight × reps for a strength estimate, aiming for TARGET_RIR. `dir` limits it to harder or
// easier than the reference set; among near-equal choices it changes reps before weight.
function chooseLoad(est: number, w: number, r: number, lo: number, hi: number, opts: number[] | null, dir: 'up' | 'down' | 'any') {
  const ws = (opts && opts.length ? opts : Array.from({ length: 11 }, (_, k) => w + (k - 5) * 5)).filter((x) => x > 0 && x >= w * 0.7 - 1e-9 && x <= w * 1.3 + 1e-9);
  const pos = (x: number) => (opts && opts.length ? opts.findIndex((o) => Math.abs(o - x) < 1e-9) : Math.round(x / 5));
  const p0 = pos(roundTo(opts, w));
  let best: { w: number; r: number; sc: number } | null = null;
  for (const cw of ws) for (let reps = lo; reps <= hi; reps++) {
    if (dir === 'up' && !(cw > w + 1e-9 || (Math.abs(cw - w) < 1e-9 && reps > r))) continue;
    if (dir === 'down' && !(cw < w - 1e-9 || (Math.abs(cw - w) < 1e-9 && reps < r))) continue;
    const pred = 30 * (est / cw - 1) - reps; // reps left at this weight
    const sc = Math.abs(pred - TARGET_RIR) + 0.35 * Math.abs(pos(cw) - p0) + (pred < 0 ? 2 : 0);
    if (!best || sc < best.sc - 1e-9) best = { w: cw, r: reps, sc };
  }
  return best;
}

// After you rate a working set, what the remaining sets of that exercise should be.
export function adjustAfterSet(e: Ex | undefined, done: { w: number | null; r: number | null }, effort: Effort, lo: number, hi: number, g: Gym): { w: number | null; r: number } | null {
  const r = done.r || 0; if (!r) return null;
  const rir = EFFORT_RIR[effort];
  if (effort === 'medium') return { w: done.w, r: Math.max(1, r) };
  // Each following set loses about half a rep to fatigue.
  const cap = r + capacityRir(rir) - 0.5;
  if (!done.w) {
    const reps = Math.max(1, Math.round(cap - TARGET_RIR));
    const nr = effort === 'easy' ? Math.max(r + 1, reps) : Math.min(Math.max(1, r - 1), reps);
    return { w: null, r: nr };
  }
  const opts = e ? loadOptions(e, g) : null;
  const est = done.w * (1 + cap / 30);
  const pick = chooseLoad(est, done.w, r, Math.min(lo, r), Math.max(hi, effort === 'easy' ? r + 1 : hi), opts, effort === 'easy' ? 'up' : 'down');
  if (!pick) return null;
  return { w: pick.w, r: pick.r };
}

// ---------- warm-up sets ----------
// A ramp before the day's first lift (3 sets when it's heavy, 2 otherwise) and one lighter feeler set
// before every other exercise, so each movement gets practised before working sets.
export function warmupSets(e: Ex | undefined, workW: number | null, workR: number, first: boolean, g: Gym): SetLog[] {
  const opts = e ? loadOptions(e, g) : null;
  const mk = (pct: number, reps: number): SetLog => ({ tw: workW ? Math.max(opts?.[0] ?? 0, roundTo(opts, workW * pct, 'down')) || null : null, tr: reps, w: null, r: null, done: false, warm: true });
  // No known working weight: light, then moderate (you pick the weights).
  if (!workW) return (first ? [8, 4] : [Math.max(3, Math.ceil(workR / 2))]).map((n) => ({ tw: null, tr: n, w: null, r: null, done: false, warm: true }));
  const ramp = first ? (workW >= 135 ? [[0.4, 8], [0.6, 5], [0.8, 3]] : [[0.5, 8], [0.75, 4]]) : [[0.6, Math.min(8, Math.max(4, Math.ceil(workR * 0.6)))]];
  const out = ramp.map(([p, n]) => mk(p, n));
  // Drop duplicates where the gym's smallest step makes two warm-ups the same weight, or one equals the working weight.
  return out.filter((s, k) => (s.tw === null || s.tw < workW) && (k === 0 || s.tw !== out[k - 1].tw));
}
export const warmupFor = (sets: SetLog[]) => sets.find((s) => !s.warm);

export type Suggestion = { w: number | null; r: number; note?: string };
type Session = { sets: SetLog[]; repLo: number; repHi: number; src: string };

// What actually happened in a session, compared with what Forge asked for.
// cutW: you lowered the weight below the target on at least one set. shortR: you did fewer reps than the target.
// workW: the weight you settled on (the one used for the most sets; ties go to the later one), and workR the
// reps you managed at it on every set (the lowest), which is what you can repeat next time.
export function readSession(sets: SetLog[]) {
  const ws = sets.filter((x) => !x.warm && (x.r || 0) > 0);
  const count = new Map<number, number>();
  ws.forEach((x) => count.set(x.w || 0, (count.get(x.w || 0) || 0) + 1));
  let workW = 0, n = -1;
  ws.forEach((x) => { const c = count.get(x.w || 0)!; if (c >= n) { n = c; workW = x.w || 0; } });
  const at = ws.filter((x) => (x.w || 0) === workW);
  const workR = at.length ? Math.min(...at.map((x) => x.r || 0)) : 0;
  const cutW = ws.some((x) => x.tw != null && x.w != null && x.tw > 0 && x.w < x.tw - 1e-9);
  const shortR = ws.some((x) => x.tr > 0 && (x.r || 0) < x.tr && !(x.tw != null && x.w != null && x.w < x.tw - 1e-9));
  const fromW = cutW ? Math.max(...ws.map((x) => x.tw || 0)) : 0;
  const rated = ws.filter((x) => x.rir !== undefined);
  const avgRir = rated.length ? rated.reduce((a, x) => a + (x.rir || 0), 0) / rated.length : null;
  return { ws, workW: workW || null, workR, cutW, shortR, fromW, avgRir, rated };
}

// Weight & reps for the next session of an exercise (double progression / linear).
// With no recent history in this rep range (new to Forge, imported, or a different range), it works
// from a strength estimate: this exercise's own history, or else the most similar one you've done.
export function suggestLoad(e: Ex, lo: number, hi: number, mode: 'double' | 'linear', g: Gym): Suggestion {
  const hist = exHistory(e.id);
  const opts = loadOptions(e, g);
  const last = hist[hist.length - 1];
  const topW = last ? Math.max(...last.sets.map((x) => x.w || 0)) || null : null;
  const sameRange = !!last && last.repHi === hi && last.repLo === lo && last.src !== 'gravl';
  if (!last || (!sameRange && topW)) {
    const est = estimateFor(e);
    if (est && e.eq !== 'body only' && e.eq !== 'bands') {
      const hb = habitsFor(est.from.id);
      const reps = mode === 'linear' ? hi : hb && hb.typical >= lo && hb.typical <= hi ? hb.typical : Math.round((lo + hi) / 2);
      const w = roundTo(opts, weightFor(est.e1rm, reps, 2), 'down');
      const note = est.sameExercise ? undefined : `Starting weight estimated from your ${est.from.n}`;
      return { w, r: reps, note };
    }
    if (!last) {
      if (mode === 'linear') {
        const start = e.eq === 'barbell' ? (e.n.includes('Deadlift') ? 95 : e.n.includes('Row') ? 65 : 45) : null;
        return { w: start, r: hi };
      }
      return { w: null, r: Math.round((lo + hi) / 2) };
    }
  }
  return nextFromSession(e, last, hist.slice(0, -1), lo, hi, mode, g, sameRange);
}

// The step from one session to the next. Also used during a workout to preview "next time".
export function nextFromSession(e: Ex, last: Session, before: Session[], lo: number, hi: number, mode: 'double' | 'linear', g: Gym, sameRange = true): Suggestion {
  const opts = loadOptions(e, g);
  const rs = readSession(last.sets);
  const topW = Math.max(0, ...rs.ws.map((x) => x.w || 0)) || null;
  const lb = (w: number) => `${+w.toFixed(1)} lb`;
  if (mode === 'linear') {
    if (!topW) return { w: null, r: hi };
    // You took weight off partway: carry on from the weight you could do.
    if (rs.cutW && rs.workW) return { w: rs.workW, r: hi, note: `You dropped to ${lb(rs.workW)} last time, so it starts there` };
    const ok = rs.ws.every((x) => (x.r || 0) >= hi);
    if (ok) { const inc = e.n.includes('Deadlift') ? 10 : 5; return { w: roundTo(opts, topW + inc, 'near'), r: hi }; }
    // three failed sessions in a row at this weight → deload 10%
    const fails = [...before, last].slice(-3).filter((h) => Math.max(...h.sets.map((x) => x.w || 0)) === topW && h.sets.some((x) => (x.r || 0) < hi)).length;
    if (fails >= 3) return { w: roundTo(opts, topW * 0.9, 'down'), r: hi, note: 'Missed reps 3 sessions running: 10% lighter' };
    return { w: topW, r: hi };
  }
  const avgRir = rs.avgRir;
  if (!topW) {
    const top = Math.max(...rs.ws.map((x) => x.r || 0));
    if (rs.shortR && avgRir === null) return { w: null, r: Math.max(1, rs.workR), note: 'Fewer reps than planned last time: match them first' };
    const step = avgRir === null ? 1 : avgRir >= 2.5 ? 2 : avgRir < 1 ? 0 : 1;
    return { w: null, r: Math.max(1, top + step), note: avgRir !== null && avgRir >= 2.5 ? 'Felt easy last time: +2 reps' : avgRir !== null && avgRir < 1 ? 'Felt hard last time: same reps' : undefined };
  }
  // You lowered the weight during the session: the next session starts at the weight you actually used.
  if (rs.cutW && rs.workW && sameRange) {
    const w = roundTo(opts, rs.workW, 'down');
    const allTop = rs.ws.filter((x) => (x.w || 0) === rs.workW).every((x) => (x.r || 0) >= hi);
    const easy = avgRir !== null && avgRir >= 2.5;
    const r = Math.min(hi, Math.max(lo, rs.workR + (easy ? 1 : 0)));
    if (allTop && easy) return { w: nextUp(opts, w), r: lo, note: `Lowered to ${lb(rs.workW)} last time, but it was easy: back up a step` };
    return { w, r, note: `You lowered ${lb(rs.fromW)} → ${lb(rs.workW)} last time, so it starts at ${lb(w)}` };
  }
  const bestReps = Math.max(...rs.ws.filter((x) => (x.w || 0) === topW).map((x) => x.r || 0));
  const hitTop = rs.ws.every((x) => (x.r || 0) >= hi);
  if (avgRir !== null && sameRange) {
    // Strength estimate from the last rated set at the top weight (the most fatigued, so a fair read).
    const ref = [...rs.ws].reverse().find((x) => (x.w || 0) === topW && x.rir !== undefined) || rs.rated[rs.rated.length - 1];
    const est = (ref.w || topW) * (1 + ((ref.r || 0) + capacityRir(ref.rir || 0)) / 30);
    if (avgRir >= 2.5) {
      const pick = chooseLoad(est, topW, bestReps, lo, hi, opts, 'up');
      if (pick) return { w: pick.w, r: pick.r, note: 'Felt easy last time: bigger step up' };
    }
    if (avgRir < 1) {
      if (bestReps < lo) { const pick = chooseLoad(est, topW, bestReps, lo, hi, opts, 'down'); if (pick) return { w: pick.w, r: pick.r, note: 'Felt hard and short of reps last time: lighter' }; }
      if (!hitTop) return { w: topW, r: Math.min(hi, Math.max(lo, rs.workW === topW ? rs.workR : bestReps)), note: 'Felt hard last time: same weight, match your reps' };
    }
  }
  // You kept the weight but did fewer reps than planned: hold the weight and aim for the reps you managed on every set.
  // If that's below the rep range, go down one weight step instead.
  if (rs.shortR && sameRange && !(avgRir !== null && avgRir >= 2.5)) {
    const held = rs.workW === topW ? rs.workR : Math.min(...rs.ws.filter((x) => (x.w || 0) === topW).map((x) => x.r || 0));
    if (held < lo) {
      const down = roundTo(opts, topW - 0.01, 'down');
      if (down < topW) return { w: down, r: lo, note: `Only ${held} reps at ${lb(topW)} last time: one step lighter` };
    }
    return { w: topW, r: Math.min(hi, Math.max(lo, held)), note: `Fewer reps than planned last time: stay at ${lb(topW)} and aim for ${Math.min(hi, Math.max(lo, held))}` };
  }
  if (hitTop && sameRange) return { w: nextUp(opts, topW), r: lo, note: 'Hit the top of the range on every set: heavier' };
  return { w: topW, r: Math.min(hi, Math.max(lo, bestReps + (sameRange ? 1 : 0))) };
}

// During a workout: what the next session of this exercise will ask for, from what you've done so far.
export function previewNext(ex: ExLog, programId: string, g: Gym): Suggestion | null {
  const e = exById(ex.exId);
  if (!e || programId === '531') return null;
  const sets = ex.sets.filter((s) => s.done && !s.warm && (s.r || 0) > 0);
  if (!sets.length) return null;
  const mode = programById(programId).progression === 'linear' ? 'linear' : 'double';
  return nextFromSession(e, { sets, repLo: ex.repLo, repHi: ex.repHi, src: programId }, [], ex.repLo, ex.repHi, mode, g, true);
}

// 5/3/1 week & training max
const WAVES = [[[0.65, 5], [0.75, 5], [0.85, 5]], [[0.7, 3], [0.8, 3], [0.9, 3]], [[0.75, 5], [0.85, 3], [0.95, 1]], [[0.4, 5], [0.5, 5], [0.6, 5]]];
export function cycleInfo531() {
  const n = doneWorkouts().filter((w) => w.programId === '531').length;
  const week = Math.floor(n / 4) % 4, cycle = Math.floor(n / 16);
  return { week, cycle };
}
export function trainingMax(e: Ex, cycle: number) {
  const tm = getDB().settings.tm531;
  const lower = /squat|deadlift|leg press/i.test(e.n);
  let base = tm[e.id];
  if (!base) { const b = bestE1rm(e.id); base = b ? Math.round(b * 0.9) : 0; }
  return base ? base + cycle * (lower ? 10 : 5) : 0;
}

export type Plan = { programId: string; dayKey: string; title: string; minutes: number; gymId: string; items: { slot: string; ex: Ex; sets: SetLog[]; lo: number; hi: number; rest: number; note?: string }[]; cycleWeek?: number };

export function planWorkout(minutes?: number, programId?: string, dayKey?: string): Plan {
  const db = getDB();
  const st = db.settings;
  const p = programById(programId || st.programId);
  const g = activeGym();
  const lvl = currentLevel().level;
  const maxLv = maxDifficulty(lvl);
  const mins = minutes || st.defaultLength;
  const day = dayKey ? p.days.find((d) => d.key === dayKey) || nextDay(p).day : nextDay(p).day;
  const focusMuscles = st.focus.flatMap((f) => FOCUS_GROUPS[f] || []);
  const strainNow = strain(Date.now(), lvl, focusMuscles);
  const peakRun = runPeakWeek();
  const used: string[] = [];
  const items: Plan['items'] = [];
  const { week, cycle } = cycleInfo531();
  day.slots.forEach((sl, idx) => {
    const ex = p.id === '531' && idx === 1 ? items[0]?.ex : pickExercise(sl.slot, g, maxLv, used);
    if (!ex) return;
    if (!(p.id === '531' && idx === 1)) used.push(ex.id);
    let sets = sl.sets;
    let note: string | undefined;
    // Lean toward the number of sets you usually do for this lift (within one of the program's).
    if (p.id !== '531' && p.id !== 'sl5') {
      const est = estimateFor(ex);
      const hb = habitsFor(ex.id) || (est && !est.sameExercise ? habitsFor(est.from.id) : null);
      if (hb && hb.days <= 120) sets = Math.min(sl.sets + 1, Math.max(Math.max(2, sl.sets - 1), hb.sets));
    }
    if (peakRun && p.id !== '531' && p.id !== 'sl5' && ex.p.some((m) => RUN_LEGS.includes(m)) && sets > 2) { sets -= 1; note = 'Marathon peak week: one leg set fewer'; }
    if (p.id === 'afb') {
      if (ex.p.some((m) => focusMuscles.includes(m))) { sets += 1; note = 'Focus muscle: +1 set'; }
      const hi = Math.max(...ex.p.map((m) => strainNow[m] || 0));
      if (hi >= 85 && sets > 2) { sets -= 1; note = `High strain (${hi}%): one set fewer`; }
    }
    const rest = restFor(ex);
    let setLogs: SetLog[] = [];
    if (p.id === '531' && idx <= 1) {
      const tm = trainingMax(ex, cycle);
      const opts = loadOptions(ex, g);
      if (idx === 0) {
        setLogs = WAVES[week].map(([pct, reps], i) => ({ tw: tm ? roundTo(opts, tm * pct) : null, tr: reps as number, w: null, r: null, done: false }));
        note = week === 3 ? 'Deload week' : `Week ${week + 1}: last set as many reps as you can (${['5+', '3+', '1+'][week]})`;
        if (!tm) note = 'Enter a weight you can lift for 5 good reps; your training max is set from it.';
      } else {
        if (week === 3) return;
        setLogs = Array.from({ length: 5 }, () => ({ tw: tm ? roundTo(opts, tm * 0.5) : null, tr: 10, w: null, r: null, done: false }));
        note = 'Boring But Big: 5 × 10 at 50%';
      }
    } else {
      const sug = suggestLoad(ex, sl.lo, sl.hi, p.progression === 'linear' ? 'linear' : 'double', g);
      setLogs = Array.from({ length: sets }, () => ({ tw: sug.w, tr: sug.r, w: null, r: null, done: false }));
      if (sug.note) note = note ? `${note} · ${sug.note}` : sug.note;
    }
    items.push({ slot: sl.slot, ex, sets: setLogs, lo: sl.lo, hi: sl.hi, rest, note });
  });
  // Adaptive Full Body: a focus muscle that today's exercises don't train gets its own exercise.
  if (p.id === 'afb') {
    for (const m of focusMuscles) {
      if (items.some((it) => it.ex.p.includes(m)) || !FOCUS_SLOT[m]) continue;
      const [slot, lo, hi] = FOCUS_SLOT[m];
      const ex = pickExercise(slot, g, maxLv, used) || allExercises().find((e) => e.c === 'strength' && e.p[0] === m && e.lv <= maxLv && available(e, g) && !used.includes(e.id));
      if (!ex) continue;
      used.push(ex.id);
      const sug = suggestLoad(ex, lo, hi, 'double', g);
      const note = `Focus muscle: added today${sug.note ? ` · ${sug.note}` : ''}`;
      items.splice(Math.min(3, items.length), 0, { slot, ex, sets: Array.from({ length: 3 }, () => ({ tw: sug.w, tr: sug.r, w: null, r: null, done: false })), lo, hi, rest: restFor(ex), note });
    }
  }
  // Fit to the time available, counting warm-ups, then drop accessories from the end, or add sets if there's room.
  // Warm-ups: about 3 min of ramp sets for the first lift and 1 min of feeler set for each one after.
  const warmMin = () => (st.warmups && items.length ? 3 + (items.length - 1) : 0);
  const total = () => 2 + warmMin() + items.reduce((a, it) => a + slotMinutes(it.ex, it.sets.filter((x) => !x.warm).length), 0);
  const keep = p.id === 'sl5' ? items.length : Math.min(2, items.length);
  while (total() > mins + 3 && items.length > keep) {
    const last = items[items.length - 1];
    if (last.sets.length > 2 && p.id === 'afb') last.sets.pop(); else items.pop();
  }
  if (p.id === 'afb') {
    let guard = 0;
    while (total() + 3 < mins && guard++ < 12) {
      const it = items.filter((x) => x.sets.length < 5).sort((a, b) => a.sets.length - b.sets.length)[0];
      if (!it) break;
      it.sets.push({ ...it.sets[0] });
    }
  }
  // Warm-up sets before every exercise: a ramp for the first lift, one feeler set for the rest.
  if (st.warmups) items.forEach((it, k) => {
    if (p.id === '531' && k === 1 && items[0]?.ex.id === it.ex.id) return; // BBB sets follow the same lift's main sets
    const s0 = it.sets[0];
    it.sets.unshift(...warmupSets(it.ex, s0?.tw ?? null, s0?.tr ?? it.lo, k === 0, g));
  });
  return { programId: p.id, dayKey: day.key, title: day.title, minutes: Math.round(total()), gymId: g.id, items, cycleWeek: p.id === '531' ? week : undefined };
}

export function workoutFromPlan(plan: Plan): Workout {
  const ex: ExLog[] = plan.items.map((it) => ({ key: it.slot, exId: it.ex.id, sets: it.sets, rest: it.rest, repLo: it.lo, repHi: it.hi, note: it.note }));
  return { id: uid('w'), u: Date.now(), date: today(), startedAt: Date.now(), status: 'active', programId: plan.programId, dayKey: plan.dayKey, title: plan.title, gymId: plan.gymId, minutes: plan.minutes, ex, cycleWeek: plan.cycleWeek };
}
export const activeWorkout = () => list('workouts').find((w) => w.status === 'active');
