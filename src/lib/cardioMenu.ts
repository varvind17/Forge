// Cardio options to pick from each cardio day, and progress along the plan.
// The Aerobic base plan is mostly easy Zone 2 with one hard session a week (from week 3): the polarised,
// roughly 80/20 split that endurance research supports. Instead of one fixed "30 min Zone 2" every day,
// you get several ways to do today's session; one is suggested from what this week still needs.
import { list, today, getDB } from './store';
import { cardioPlan } from './daily';
import { weekStart, dateAdd, daysBetween, strain, currentLevel } from './analytics';
import { Seg, segMinutes, planState, RunPlan } from './runplans';

export type CardioOption = {
  id: string; title: string; kind: 'z2' | 'intervals'; minutes: number;
  segs?: Seg[]; // undefined: a plain count-up timer with a target
  blurb: string; modes: string[]; hard: boolean; tip?: string;
};
const m = (n: number) => n * 60;
const rep = (n: number, a: Seg, b: Seg): Seg[] => Array.from({ length: n }, (_, i) => (i < n - 1 ? [a, b] : [a])).flat();
export const BASE_4X4: Seg[] = [{ k: 'warm', s: m(5) }, ...rep(4, { k: 'hard', s: m(4) }, { k: 'recover', s: m(3) }), { k: 'cool', s: m(5) }];

export function cardioOptions(date = today()) {
  const st = getDB().settings;
  const p = cardioPlan(date);
  const z = Math.max(p.nextMinutes || 0, st.cardio.dailyTarget);
  const long = Math.min(75, Math.max(45, Math.round(Math.max(p.z2Target - p.z2Done, 0) * 0.5 / 5) * 5));
  const zone = p.z2Hr ? `HR ${p.z2Hr[0]}–${p.z2Hr[1]}` : 'conversational pace';
  const hardZone = p.hardHr ? `HR ${p.hardHr[0]}–${p.hardHr[1]}` : 'only a few words at a time';
  const opts: CardioOption[] = [
    { id: 'z2', title: `Zone 2 · ${z} min`, kind: 'z2', minutes: z, blurb: `Steady and easy on any machine, ${zone}.`, modes: ['Treadmill', 'Bike', 'Elliptical', 'Row'], hard: false },
    { id: 'incline', title: `Incline walk · ${z} min`, kind: 'z2', minutes: z, segs: [{ k: 'warm', s: m(3) }, { k: 'steady', s: m(z - 3) }],
      blurb: `Treadmill at 8–12% incline, about 2.8–3.5 mph, no holding the rails. Easy on the joints, ${zone}.`, modes: ['Incline walk'], hard: false },
    { id: 'mix', title: `Machine mix · ${3 * Math.round(z / 3)} min`, kind: 'z2', minutes: 3 * Math.round(z / 3), segs: Array.from({ length: 3 }, (): Seg => ({ k: 'steady', s: m(Math.round(z / 3)) })),
      blurb: `Three ${Math.round(z / 3)}-min blocks; switch machine at each chime (bike → rower → elliptical). All Zone 2.`, modes: ['Bike', 'Row', 'Elliptical'], hard: false, tip: 'Keeps long easy sessions from getting boring.' },
    { id: 'strides', title: `Zone 2 + strides · ${z} min`, kind: 'z2', minutes: z, segs: [{ k: 'steady', s: m(Math.max(10, z - 8)) }, ...rep(6, { k: 'fast', s: 20 }, { k: 'recover', s: 60 }), { k: 'cool', s: 40 }],
      blurb: 'Easy Zone 2, then 6 × 20 s quick-but-relaxed strides with 1 min easy between. Keeps some speed without adding fatigue.', modes: ['Run', 'Treadmill', 'Bike'], hard: false },
    { id: 'long', title: `Long Zone 2 · ${long} min`, kind: 'z2', minutes: long, blurb: `One longer easy session a week builds the aerobic base fastest. ${zone}.`, modes: ['Treadmill', 'Incline walk', 'Bike', 'Run'], hard: false },
    { id: '4x4', title: 'Norwegian 4 × 4 · 38 min', kind: 'intervals', minutes: 38, segs: BASE_4X4, blurb: `4 × 4 min hard (${hardZone}) with 3 min easy between. The best-studied session for raising VO₂ max.`, modes: ['Treadmill', 'Incline walk', 'Bike', 'Row'], hard: true },
    { id: 'hills', title: 'Incline intervals · 30 min', kind: 'intervals', minutes: 30, segs: [{ k: 'warm', s: m(5) }, ...rep(8, { k: 'hard', s: 60 }, { k: 'recover', s: 90 }), { k: 'cool', s: m(5) }],
      blurb: '8 × 1 min hard on a steep incline (or high resistance) with 90 s easy. Short and sharp; easier on the legs than sprinting.', modes: ['Incline walk', 'Treadmill', 'Bike', 'Stairs'], hard: true },
    { id: 'tempo', title: 'Threshold · 37 min', kind: 'intervals', minutes: 37, segs: [{ k: 'warm', s: m(8) }, ...rep(3, { k: 'tempo', s: m(6) }, { k: 'recover', s: m(2) }), { k: 'cool', s: m(5) }],
      blurb: '3 × 6 min "comfortably hard" (you could say a short sentence) with 2 min easy. Raises the pace you can hold.', modes: ['Run', 'Treadmill', 'Bike', 'Row'], hard: true },
    { id: 'quick', title: 'Short on time · 20 min', kind: 'z2', minutes: 20, blurb: `20 min steady Zone 2. Fewer minutes, but it still counts.`, modes: ['Treadmill', 'Bike', 'Elliptical', 'Row'], hard: false },
    { id: 'recovery', title: 'Recovery · 20 min', kind: 'z2', minutes: 20, blurb: 'Very easy (well under Zone 2 if your legs are sore). For days after a hard lift or when you feel run down.', modes: ['Bike', 'Walk', 'Elliptical'], hard: false },
  ];
  for (const o of opts) if (o.segs) o.minutes = segMinutes(o.segs);

  // ---- which one to suggest ----
  const recent = list('cardio').filter((c) => c.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1));
  const last = recent[0];
  const dow = (new Date(date + 'T12:00:00').getDay() + 6) % 7; // 0 = Monday
  const hardDue = p.intervalsDone < p.intervalTarget;
  const lastHard = last && last.kind === 'intervals' && daysBetween(last.date, date) <= 1;
  const lvl = currentLevel().level;
  const s = strain(Date.now(), lvl, []);
  const legs = Math.max(s.quadriceps || 0, s.hamstrings || 0, s.glutes || 0);
  const hardIds = ['4x4', 'hills', 'tempo'];
  const lastHardType = recent.find((c) => c.kind === 'intervals' && c.opt)?.opt;
  let pick: string;
  let why: string;
  if (legs >= 85) { pick = 'recovery'; why = `Legs are at ${legs}% strain, so keep today very easy.`; }
  else if (hardDue && !lastHard && dow >= 1) {
    const order = hardIds.filter((x) => x !== lastHardType);
    pick = order[(p.week) % order.length];
    why = "This week's one hard session is still to do.";
  } else if (p.z2Target - p.z2Done >= 45 && dow >= 5) { pick = 'long'; why = 'Weekend: a good day for the week\'s long easy session.'; }
  else {
    const easy = ['z2', 'incline', 'mix', ...(p.week >= 3 ? ['strides'] : [])];
    const lastOpt = last?.opt;
    const idx = Math.max(0, easy.indexOf(lastOpt || '')) + (lastOpt && easy.includes(lastOpt) ? 1 : 0);
    pick = easy[idx % easy.length];
    why = p.z2Target - p.z2Done > 0 ? `${p.z2Target - p.z2Done} Zone 2 minutes left this week.` : 'Weekly Zone 2 target done; anything easy is a bonus.';
  }
  const hardLocked = p.intervalTarget === 0;
  return { options: opts, suggested: pick, why, plan: p, hardLocked };
}

// ---------- progress ----------
// Aerobic base: Zone 2 minutes and hard sessions for each week since the plan started, plus the targets ahead.
export function baseProgress(date = today(), ahead = 4) {
  const st = getDB().settings;
  const start = weekStart(st.cardio.planStart);
  const ws = weekStart(date);
  const weeks: { ws: string; no: number; target: number; z2: number; hard: number; hardTarget: number; state: 'past' | 'now' | 'next' }[] = [];
  const nowIdx = Math.max(0, Math.round(daysBetween(start, ws) / 7));
  const first = Math.max(0, nowIdx - 7);
  for (let k = first; k <= nowIdx + ahead; k++) {
    const w = dateAdd(start, k * 7);
    const end = dateAdd(w, 6);
    const target = Math.min(st.cardio.capMinutes, Math.round((st.cardio.startMinutes * Math.pow(1.1, k)) / 5) * 5);
    const logs = list('cardio').filter((c) => c.date >= w && c.date <= end && c.date <= date);
    weeks.push({ ws: w, no: k + 1, target, z2: logs.filter((c) => c.kind === 'z2').reduce((a, c) => a + c.minutes, 0), hard: logs.filter((c) => c.kind === 'intervals').length, hardTarget: k >= 2 ? 1 : 0, state: k < nowIdx ? 'past' : k === nowIdx ? 'now' : 'next' });
  }
  const capWeek = Math.ceil(Math.log(st.cardio.capMinutes / st.cardio.startMinutes) / Math.log(1.1)) + 1;
  const past = weeks.filter((w) => w.state === 'past');
  const hit = past.filter((w) => w.z2 >= w.target * 0.9).length;
  const total = list('cardio').filter((c) => c.date >= st.cardio.planStart && c.date <= date).reduce((a, c) => a + c.minutes, 0);
  return { weeks, weekNo: nowIdx + 1, capWeek, hit, pastCount: past.length, total, cap: st.cardio.capMinutes };
}

// Run plans: how far through the plan you are, week by week.
export function runProgress(date = today()) {
  const ps = planState(date);
  if (!ps) return null;
  const plan: RunPlan = ps.plan;
  const key = ps.sessions.filter((x) => !x.opt).length;
  const doneKey = ps.sessions.filter((x, i) => !x.opt && ps.done.has(i)).length;
  const pct = ps.finished ? 1 : (ps.week + doneKey / Math.max(1, key)) / plan.weeks;
  const weeks = Array.from({ length: plan.weeks }, (_, i) => ({ no: i + 1, state: ps.finished || i < ps.week ? 'done' : i === ps.week ? 'now' : 'next', done: i === ps.week ? doneKey : i < ps.week ? key : 0, of: plan.week(i).filter((x) => !x.opt).length, long: Math.max(...plan.week(i).map((x) => segMinutes(x.segs))) }));
  const sessionsDone = list('cardio').filter((c) => c.plan === plan.id && c.date >= getDB().settings.cardio.planStart).length;
  return { ps, plan, pct, weeks, doneKey, key, sessionsDone };
}
