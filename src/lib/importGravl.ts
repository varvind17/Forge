// Imports GRAVL's CSV export (Profile → Export Data): one row per set with columns
// Date, Start Date, Workout, Source, Workout Duration (min), Energy, Exercise, Superset, Set,
// Set Type, Reps, Weight (lb|kg), Distance (mi|km), Set Duration (sec), Incline, Steps, Effort, Workout Notes.
import { put, Workout, ExLog, SetLog, uid, getDB } from './store';
import { allExercises, exByName, exById, isCompound, Ex } from './exercises';
import { patternOf } from './similar';

// GRAVL exercise name → library name, where the names differ.
const ALIAS: Record<string, string> = {
  'barbell bench press': 'Barbell Bench Press - Medium Grip', 'bench press': 'Barbell Bench Press - Medium Grip', 'back squat': 'Barbell Squat', 'squat': 'Barbell Squat',
  'lat pulldown': 'Wide-Grip Lat Pulldown', 'machine lat pulldown': 'Wide-Grip Lat Pulldown', 'cable crossover lat pulldown': 'Wide-Grip Lat Pulldown',
  'cable row': 'Seated Cable Rows', 'seated cable row': 'Seated Cable Rows', 'cable row overhand grip': 'Seated Cable Rows', 'cable row underhand grip': 'Seated Cable Rows', 'cable row wide grip': 'Seated Cable Rows',
  'dumbbell row': 'One-Arm Dumbbell Row', 'single arm dumbbell row': 'One-Arm Dumbbell Row', 'pull up': 'Pullups', 'pull ups': 'Pullups', 'chin up': 'Chin-Up', 'chin ups': 'Chin-Up', 'push up': 'Pushups', 'push ups': 'Pushups',
  'dumbbell lateral raise': 'Side Lateral Raise', 'lateral raise': 'Side Lateral Raise', 'cable face pull': 'Face Pull', 'leg extension': 'Leg Extensions', 'lying hamstring curl': 'Lying Leg Curls', 'lying leg curl': 'Lying Leg Curls',
  'machine leg press': 'Leg Press', 'hack squat machine': 'Hack Squat', 'barbell romanian deadlift': 'Romanian Deadlift', 'deadlift': 'Barbell Deadlift', 'barbell deadlift': 'Barbell Deadlift',
  'dumbbell incline bench press': 'Incline Dumbbell Press', 'incline dumbbell bench press': 'Incline Dumbbell Press', 'barbell incline bench press': 'Barbell Incline Bench Press - Medium Grip',
  'barbell shoulder press': 'Standing Military Press', 'overhead press': 'Standing Military Press', 'machine shoulder press': 'Machine Shoulder (Military) Press', 'plate-loaded shoulder press': 'Leverage Shoulder Press',
  'ez bar curl': 'EZ-Bar Curl', 'incline hammer curl': 'Incline Hammer Curls', 'machine preacher curl': 'Machine Preacher Curls', 'cable rope tricep extension': 'Triceps Pushdown - Rope Attachment',
  'tricep pushdown': 'Triceps Pushdown', 'rope tricep pushdown': 'Triceps Pushdown - Rope Attachment', 'ez bar skullcrusher': 'EZ-Bar Skullcrusher', 'dumbbell tricep extension': 'Seated Triceps Press', 'dumbbell skullcrusher': 'Seated Triceps Press',
  'tricep dip': 'Dips - Triceps Version', 'chest dip': 'Dips - Chest Version', 'dumbbell fly': 'Dumbbell Flyes', 'cable crossover fly': 'Cable Crossover', 'mid cable crossover fly': 'Cable Crossover', 'cable fly': 'Cable Crossover',
  'machine chest fly': 'Butterfly', 'pec deck': 'Butterfly', 'machine reverse fly': 'Reverse Machine Flyes', 'dumbbell reverse fly (standing)': 'Reverse Flyes', 'dumbbell reverse fly': 'Reverse Flyes',
  'machine incline chest press': 'Leverage Incline Chest Press', 'plate-loaded incline chest press': 'Leverage Incline Chest Press', 'plate-loaded chest press': 'Leverage Chest Press', 'machine chest press': 'Leverage Chest Press',
  'plate-loaded decline chest press': 'Leverage Decline Chest Press', 'smith machine shoulder press': 'Smith Machine Overhead Shoulder Press', 'smith machine upright rows': 'Smith Machine Upright Row',
  'machine row': 'Leverage Iso Row', 't bar row': 'T-Bar Row with Handle', 'barbell row': 'Bent Over Barbell Row', 'barbell row reverse grip': 'Reverse Grip Bent-Over Rows',
  'single arm cable row': 'Seated One-arm Cable Pulley Rows', 'single arm low cable row': 'Seated One-arm Cable Pulley Rows', 'close grip pulldown': 'Close-Grip Front Lat Pulldown',
  'v bar pulldown': 'V-Bar Pulldown', 'lat pulldown neutral grip': 'V-Bar Pulldown', 'straight arm pulldown': 'Straight-Arm Pulldown', 'dumbbell lunge': 'Dumbbell Lunges', 'air squat': 'Bodyweight Squat',
  'stiff legged deadlift': 'Stiff-Legged Barbell Deadlift', 'back extension': 'Hyperextensions (Back Extensions)', 'standing machine calf raise': 'Standing Calf Raises',
  'single leg standing machine calf raise': 'Standing Calf Raises', 'hip loaded calf press machine': 'Calf Press', 'single leg extension': 'Single-Leg Leg Extension',
  'machine abduction': 'Thigh Abductor', 'multi hip abduction': 'Thigh Abductor', 'machine adduction': 'Thigh Adductor', 'ab wheel rollout': 'Ab Roller', 'hanging knee raise': 'Alternating Hanging Knee Raises',
  'machine seated crunch': 'Ab Crunch Machine', 'side plank': 'Side Bridge', 'sit up': 'Sit-Up', 'decline sit up': 'Decline Crunch', 'leg raise': 'Flat Bench Lying Leg Raise', 'cable leg raises': 'Flat Bench Lying Leg Raise',
  'decline leg raise': 'Flat Bench Lying Leg Raise', 'cable upright row': 'Upright Cable Row', 'dumbbell upright row': 'Standing Dumbbell Upright Row', 'dumbbell front raise': 'Front Dumbbell Raise',
  'v sit': 'Jackknife Sit-Up', 'torso rotation': 'Cable Russian Twists', 'cable torso rotation': 'Cable Russian Twists', 'single arm cross body cable curl': 'Standing One-Arm Cable Curl',
  'leaning lateral raise': 'One-Arm Side Laterals', 'goblet squat': 'Goblet Squat', 'bulgarian split squat': 'Bulgarian Split Squat', 'dumbbell bulgarian split squat': 'Bulgarian Split Squat',
  'hip thrust': 'Barbell Hip Thrust', 'dumbbell hip thrust': 'Dumbbell Hip Thrust', 'romanian deadlift': 'Romanian Deadlift', 'dumbbell curl': 'Dumbbell Bicep Curl', 'bicep curl': 'Dumbbell Bicep Curl',
};
const CARDIO = /\b(running|run|walking|walk|treadmill|jump rope|high knees|cycling|bike|rowing machine|rower|elliptical|stair|swim|jog)\b/i;

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9 ]/g, ' ')
  .replace(/\bdb\b/g, 'dumbbell').replace(/\bbb\b/g, 'barbell').replace(/\bpull ?ups?\b/g, 'pullup').replace(/\bchin ?ups?\b/g, 'chinup').replace(/\bpush ?ups?\b/g, 'pushup')
  .split(/\s+/).filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
const EQ_WORDS = ['dumbbell', 'barbell', 'cable', 'machine', 'smith', 'kettlebell', 'band', 'ez'];

export type Match = { exId: string | null; how: 'exact' | 'alias' | 'similar' | 'new' | 'chosen' };
export function matchExercise(name: string): Match {
  const n = name.trim().toLowerCase();
  const direct = exByName(n);
  if (direct) return { exId: direct.id, how: 'exact' };
  if (ALIAS[n] && exByName(ALIAS[n])) return { exId: exByName(ALIAS[n])!.id, how: 'alias' };
  const a = norm(name);
  const aEq = a.filter((w) => EQ_WORDS.includes(w));
  let best: { e: Ex; s: number } | null = null;
  for (const e of allExercises()) {
    if (!['strength', 'powerlifting'].includes(e.c) && !e.custom) continue;
    const b = norm(e.n);
    if (aEq.some((w) => !b.includes(w) && !(w === 'machine' && e.eq === 'machine'))) continue;
    const inter = a.filter((w) => b.includes(w)).length;
    const s = inter / new Set([...a, ...b]).size;
    if (!best || s > best.s) best = { e, s };
  }
  return best && best.s >= 0.6 ? { exId: best.e.id, how: 'similar' } : { exId: null, how: 'new' };
}

function parseCSV(text: string) {
  const rows: string[][] = []; let row: string[] = [], f = '', q = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else f += c;
  }
  if (f || row.length) { row.push(f); if (row.some((x) => x.trim())) rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.trim());
  return { head, rows: rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]))) };
}
const num = (v: string) => { const n = parseFloat(String(v || '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
const isoDate = (d: string) => { const p = d.split(/[\/-]/); if (p.length !== 3) return ''; return p[0].length === 4 ? `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}` : `${p[2]}-${p[0].padStart(2, '0')}-${p[1].padStart(2, '0')}`; };
function stamp(date: string, time: string) {
  const m = time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  let h = m ? +m[1] : 12; const mi = m ? +m[2] : 0;
  if (m?.[3]) { if (/pm/i.test(m[3]) && h < 12) h += 12; if (/am/i.test(m[3]) && h === 12) h = 0; }
  return new Date(`${date}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00`).getTime();
}
const RIR: Record<string, number> = { hard: 1, ideal: 2, easy: 3 };

type Row = { date: string; start: string; workout: string; mins: number; exercise: string; setType: string; reps: number; w: number; dist: number; dur: number; effort: string; superset: string };
export type GravlPreview = {
  sessions: { key: string; date: string; ts: number; workout: string; mins: number; rows: Row[] }[];
  exercises: { name: string; sets: number; last: string; match: Match; cardio: boolean }[];
  setCount: number; from: string; to: string; unit: 'lb' | 'kg';
};

export function readGravl(text: string): GravlPreview {
  const { head, rows } = parseCSV(text);
  const wCol = head.find((h) => /^weight/i.test(h));
  if (!head.includes('Exercise') || !head.includes('Reps') || !wCol) throw new Error("This doesn't look like a GRAVL export. In GRAVL, use Profile → Export Data and pick the .csv file it saves.");
  const unit: 'lb' | 'kg' = /kg/i.test(wCol) ? 'kg' : 'lb';
  const dCol = head.find((h) => /^distance/i.test(h)) || '', durCol = head.find((h) => /duration \(sec/i.test(h)) || '';
  const minsCol = head.find((h) => /workout duration/i.test(h)) || '';
  const parsed: Row[] = rows.map((r) => ({
    date: isoDate(r['Date'] || ''), start: r['Start Date'] || '', workout: r['Workout'] || 'Workout', mins: num(r[minsCol]),
    exercise: r['Exercise'] || '', setType: (r['Set Type'] || 'Normal').toLowerCase(), reps: num(r['Reps']), w: num(r[wCol]) * (unit === 'kg' ? 2.20462 : 1),
    dist: num(r[dCol]), dur: num(r[durCol]), effort: (r['Effort'] || '').toLowerCase(), superset: r['Superset'] || '',
  })).filter((r) => r.date && r.exercise);
  const byKey = new Map<string, Row[]>();
  for (const r of parsed) { const k = `${r.date}|${r.start}|${r.workout}`; (byKey.get(k) || byKey.set(k, []).get(k)!).push(r); }
  const sessions = Array.from(byKey.entries()).map(([key, rs]) => ({ key, date: rs[0].date, ts: stamp(rs[0].date, rs[0].start), workout: rs[0].workout, mins: rs[0].mins, rows: rs })).sort((a, b) => a.ts - b.ts);
  const ex = new Map<string, { name: string; sets: number; last: string; cardio: boolean }>();
  for (const r of parsed) {
    const cardio = CARDIO.test(r.exercise) || (r.reps === 0 && (r.dist > 0 || r.dur > 0) && !/plank|hold|hang/i.test(r.exercise));
    const cur = ex.get(r.exercise) || { name: r.exercise, sets: 0, last: r.date, cardio };
    cur.sets++; if (r.date > cur.last) cur.last = r.date; ex.set(r.exercise, cur);
  }
  const exercises = Array.from(ex.values()).map((x) => ({ ...x, match: x.cardio ? { exId: null, how: 'exact' as const } : matchExercise(x.name) })).sort((a, b) => (a.last < b.last ? 1 : -1));
  const dates = sessions.map((s) => s.date);
  return { sessions, exercises, setCount: parsed.length, from: dates[0] || '', to: dates[dates.length - 1] || '', unit };
}

export function guessMuscles(n: string): { p: string[]; s: string[]; eq: string; m: string } {
  const t = n.toLowerCase();
  const eq = /dumbbell|\bdb\b/.test(t) ? 'dumbbell' : /smith/.test(t) ? 'machine' : /barbell|ez bar|ez-bar|\bbb\b|pendlay|landmine|yates|t.?bar|trap bar|hex bar|zercher|good morning|deadlift|back squat|front squat|bench press|overhead press/.test(t) ? 'barbell' : /cable|rope|pulley/.test(t) ? 'cable' : /machine|plate|leverage|hammer strength|belt squat|pendulum|hack|leg press|pec deck|lat pulldown|leg extension|leg curl|abduct|adduct|calf press/.test(t) ? 'machine' : /kettlebell|\bkb\b/.test(t) ? 'kettlebells' : /band/.test(t) ? 'bands' : 'body only';
  const rules: [RegExp, string[], string[]][] = [
    [/reverse fly|rear delt|face pull/, ['shoulders'], ['middle back']], [/curl/, /leg curl|hamstring/.test(t) ? ['hamstrings'] : ['biceps'], []],
    [/landmine press|viking press|arnold|z press/, ['shoulders'], ['triceps']],
    [/tricep|skull|pushdown|dip/, ['triceps'], ['chest']], [/fly|chest|bench|push ?up/, ['chest'], ['triceps', 'shoulders']],
    [/shoulder|overhead|lateral|front raise|upright|military|arnold/, ['shoulders'], ['triceps']], [/shrug/, ['traps'], []],
    [/pulldown|pull ?up|\bchin|pullover/, ['lats'], ['biceps']], [/\brows?\b/, ['middle back'], ['lats', 'biceps']],
    [/deadlift|rdl|good morning|hamstring/, ['hamstrings'], ['glutes', 'lower back']], [/hip thrust|glute|bridge|kickback/, ['glutes'], ['hamstrings']],
    [/abduct/, ['abductors'], ['glutes']], [/adduct/, ['adductors'], []], [/calf/, ['calves'], []],
    [/squat|leg press|lunge|step|leg extension|split/, ['quadriceps'], ['glutes']], [/back extension|hyperext/, ['lower back'], ['glutes']],
    [/\bpress\b/, ['chest'], ['triceps', 'shoulders']],
    [/crunch|plank|ab |abs|sit ?up|leg raise|knee raise|twist|rotation|v sit|rollout|mountain/, ['abdominals'], []],
  ];
  const hit = rules.find(([r]) => r.test(t));
  const iso = /curl|raise|fly|extension|pushdown|kickback|shrug|crunch|abduct|adduct|calf/.test(t);
  return { p: hit ? hit[1] : ['abdominals'], s: hit ? hit[2] : [], eq, m: iso ? 'i' : 'c' };
}

// Writes the history. `choices` maps a GRAVL name to a library id, or to 'new' to add it as your own exercise.
export type NewEx = { n: string; p: string[]; s: string[]; eq: string; m: string };
export type Choice = string | NewEx;
export function applyGravl(pv: GravlPreview, choices: Record<string, Choice>) {
  const idFor: Record<string, string | null> = {};
  let created = 0;
  for (const x of pv.exercises) {
    if (x.cardio) { idFor[x.name] = null; continue; }
    const c: Choice = choices[x.name] ?? x.match.exId ?? 'new';
    if (c === 'skip') { idFor[x.name] = null; continue; }
    if (c === 'new' || typeof c === 'object') {
      const spec: NewEx = typeof c === 'object' ? c : { n: x.name, ...guessMuscles(x.name) };
      const existing = exByName(spec.n);
      if (existing) { idFor[x.name] = existing.id; continue; }
      const id = 'cx_gravl_' + spec.n.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      put('customEx', { id, u: 0, n: spec.n.trim(), p: spec.p, s: spec.s, eq: spec.eq, c: 'strength', i: 'Imported from GRAVL. Add your own how-to notes here.', m: spec.m, needs: [] });
      idFor[x.name] = id; created++;
    } else idFor[x.name] = c;
  }
  let workouts = 0, cardio = 0, sets = 0;
  const newNames = pv.exercises.filter((x) => idFor[x.name]?.startsWith('cx_gravl_')).map((x) => idFor[x.name]!);
  const cardioSet = new Set(pv.exercises.filter((x) => x.cardio).map((x) => x.name));
  for (const s of pv.sessions) {
    const sid = 'gravl_' + s.key.replace(/[^0-9A-Za-z]+/g, '_');
    const exLogs: ExLog[] = [];
    const order: string[] = [];
    for (const r of s.rows) if (!cardioSet.has(r.exercise) && idFor[r.exercise] && !order.includes(r.exercise)) order.push(r.exercise);
    for (const name of order) {
      const rs = s.rows.filter((r) => r.exercise === name);
      const setLogs: SetLog[] = rs.map((r, k) => ({ tw: null, tr: r.reps, w: r.w > 0 ? Math.round(r.w * 10) / 10 : null, r: r.reps || null, done: true, warm: r.setType.includes('warm'), rir: RIR[r.effort], t: s.ts + k * 120000 }));
      const reps = rs.filter((r) => !r.setType.includes('warm')).map((r) => r.reps).filter(Boolean);
      const e = exById(idFor[name]!);
      exLogs.push({ key: 'gravl', exId: idFor[name]!, sets: setLogs, rest: isCompound(e) ? 120 : 75, repLo: reps.length ? Math.min(...reps) : 0, repHi: reps.length ? Math.max(...reps) : 0 });
      sets += setLogs.length;
    }
    if (exLogs.length) {
      put('workouts', { id: sid, u: 0, date: s.date, startedAt: s.ts, endedAt: s.ts + Math.max(1, s.mins || 45) * 60000, status: 'done', programId: 'gravl', dayKey: s.workout, title: s.workout, gymId: getDB().settings.activeGymId, minutes: s.mins, ex: exLogs } as Workout);
      workouts++;
    }
    const cr = s.rows.filter((r) => cardioSet.has(r.exercise));
    if (cr.length) {
      const minutes = Math.round(cr.reduce((a, r) => a + r.dur, 0) / 60) || (exLogs.length ? 0 : s.mins);
      if (minutes > 0) { put('cardio', { id: sid + '_c', u: 0, date: s.date, kind: 'other', mode: cr[0].exercise, minutes }); cardio++; }
    }
  }
  return { workouts, cardio, sets, created, newIds: Array.from(new Set(newNames)) };
}

// Closest library exercises for a GRAVL name: shared words, same movement, same equipment.
export function suggestMatches(name: string, n = 6) {
  const a = norm(name);
  const g = guessMuscles(name);
  const pat = patternOf({ n: name } as Ex);
  const eqOf = (e: Ex) => (e.eq === 'e-z curl bar' ? 'barbell' : e.eq);
  return allExercises().filter((e) => ['strength', 'powerlifting'].includes(e.c))
    .map((e) => {
      const b = norm(e.n);
      const words = a.filter((w) => b.includes(w)).length / new Set([...a, ...b]).size;
      const sc = words * 3 + (pat !== 'other' && patternOf(e) === pat ? 1.5 : 0) + (eqOf(e) === g.eq ? 0.7 : 0) + (e.p[0] === g.p[0] ? 0.5 : 0) + (e.custom ? 0.3 : 0) - e.lv * 0.1;
      return { e, sc };
    })
    .filter((x) => x.sc > 1).sort((x, y) => y.sc - x.sc).slice(0, n).map((x) => x.e);
}
