// Run plans: Couch to 5K through the marathon, plus VO2 max and fat-loss blocks.
// Every plan is time-based (minutes and effort, not pace or GPS), with 3 key sessions a week so it fits the
// lift / cardio rhythm. Progress comes from your logs: a week moves on once its key sessions are done; a week
// repeats if you mark a session "too much", or if more than 9 days pass without a plan session.
import { getDB, list, today, Cardio } from './store';
import { daysBetween } from './analytics';

export type SegKind = 'warm' | 'walk' | 'run' | 'easy' | 'steady' | 'tempo' | 'hard' | 'fast' | 'recover' | 'cool' | 'race';
export type Seg = { k: SegKind; s: number }; // s = seconds; 0 = open-ended (counts up until you finish)
export type Session = { title: string; kind: 'z2' | 'intervals'; segs: Seg[]; opt?: boolean };
export type RunPlan = { id: string; name: string; short: string; weeks: number; loop?: 'repeat' | 'hold'; next?: string; perWeek: string; blurb: string; why: string; week: (w: number) => Session[] };

const m = (x: number) => Math.round(x * 60);
const seg = (k: SegKind, min: number): Seg => ({ k, s: m(min) });
// n repeats of [work, rest], without a rest after the last one
function rep(n: number, work: Seg, rest: Seg): Seg[] { const o: Seg[] = []; for (let i = 0; i < n; i++) { o.push(work); if (i < n - 1) o.push(rest); } return o; }
const runWalk = (body: Seg[]): Seg[] => [seg('warm', 5), ...body, seg('cool', 5)];
const quality = (body: Seg[], warm = 10, cool = 5): Seg[] => [seg('warm', warm), ...body, seg('cool', cool)];
export const segMinutes = (segs: Seg[]) => Math.round(segs.reduce((a, x) => a + x.s, 0) / 60);
const easyRun = (min: number, title = `Easy run · ${min} min`): Session => ({ title, kind: 'z2', segs: [seg('easy', min)] });
const longRun = (min: number): Session => ({ title: `Long run · ${min >= 90 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}` : `${min} min`}`, kind: 'z2', segs: [seg('easy', min)] });

// ---------- Couch to 5K (9 weeks, 3 a week): NHS-style run/walk ----------
const R = (sec: number): Seg => ({ k: 'run', s: sec });
const Wk = (sec: number): Seg => ({ k: 'walk', s: sec });
const C25K: Seg[][][] = [
  [rep(8, R(60), Wk(90))],
  [rep(6, R(90), Wk(120))],
  [[R(90), Wk(90), R(180), Wk(180), R(90), Wk(90), R(180)]],
  [[R(180), Wk(90), R(300), Wk(150), R(180), Wk(90), R(300)]],
  [rep(3, R(300), Wk(180)), [R(480), Wk(300), R(480)], [R(1200)]],
  [[R(300), Wk(180), R(480), Wk(180), R(300)], [R(600), Wk(180), R(600)], [R(1500)]],
  [[R(1500)]], [[R(1680)]], [[R(1800)]],
];
const c25kTitle = (b: Seg[]) => {
  const runs = b.filter((x) => x.k === 'run');
  if (runs.length === 1) return `Run ${Math.round(runs[0].s / 60)} min without stopping`;
  const same = runs.every((r) => r.s === runs[0].s);
  const walk = b.find((x) => x.k === 'walk');
  const fmt = (s: number) => (s < 120 ? `${s} s` : `${Math.round(s / 60)} min`);
  return same && walk ? `${runs.length} × (run ${fmt(runs[0].s)} / walk ${fmt(walk.s)})` : `Run/walk · ${Math.round(runs.reduce((a, r) => a + r.s, 0) / 60)} min running`;
};

// ---------- weekly numbers for the longer plans ----------
const TEN_EASY = [30, 30, 35, 35, 40, 35, 40, 25];
const TEN_LONG = [35, 40, 45, 50, 55, 45, 60, 0];
const HALF_EASY = [35, 40, 40, 35, 45, 45, 50, 40, 50, 50, 40, 30];
const HALF_LONG = [60, 65, 70, 55, 75, 85, 90, 70, 100, 110, 80, 0];
const MAR_LONG = [90, 100, 110, 90, 120, 130, 140, 110, 150, 160, 170, 130, 180, 180, 150, 180, 120, 0];
const MAR_STEADY = [30, 35, 40, 30, 40, 45, 50, 40, 50, 55, 60, 45, 60, 60, 50, 50, 40, 0];
const VO2_LONG = [45, 50, 55, 40, 55, 60, 65, 45];
const FAT_Z2 = [40, 40, 45, 45, 50, 50, 55, 60];

const H = (min: number): Seg => seg('hard', min), E = (min: number): Seg => seg('recover', min), T = (min: number): Seg => seg('tempo', min), F = (sec: number): Seg => ({ k: 'fast', s: sec });
const fourByFour: Session = { title: '4 × 4 min hard (Norwegian 4×4)', kind: 'intervals', segs: quality(rep(4, H(4), E(3)), 10, 5) };

export const RUN_PLANS: RunPlan[] = [
  {
    id: 'c25k', name: 'Couch to 5K', short: 'C25K', weeks: 9, next: '5k10k', perWeek: '3 runs a week · 20–40 min',
    blurb: 'Run/walk intervals that build to 30 minutes of running without stopping.',
    why: 'The NHS Couch to 5K structure: short run intervals that grow each week, with walking breaks, so joints and tendons adapt along with your fitness. Repeat any week that feels too hard.',
    week: (w) => { const days = C25K[w]; return [0, 1, 2].map((d) => { const b = days[Math.min(d, days.length - 1)]; return { title: c25kTitle(b), kind: 'z2', segs: runWalk(b) } as Session; }); },
  },
  {
    id: '5k10k', name: '5K → 10K', short: '10K', weeks: 8, next: '10khalf', perWeek: '3 runs a week · 25–60 min',
    blurb: 'More easy running, one faster session and a growing long run, up to about an hour.',
    why: 'Mostly easy running (about 80% of your time), one quality session a week (strides, tempo or intervals) and a long run that grows about 5 minutes a week, with a lighter week 6 and a taper in week 8.',
    week: (w) => {
      const q: Seg[][] = [rep(6, F(60), E(2)), rep(8, F(60), E(2)), rep(3, T(5), E(2)), rep(4, T(5), E(2)), rep(2, T(10), E(3)), rep(5, H(3), E(2)), [T(20)], rep(4, F(30), { k: 'recover', s: 90 })];
      const qt = ['6 × 1 min quick, 2 min easy', '8 × 1 min quick, 2 min easy', '3 × 5 min tempo', '4 × 5 min tempo', '2 × 10 min tempo', '5 × 3 min hard', '20 min tempo', 'Easy run with 4 strides'];
      return [easyRun(TEN_EASY[w]), { title: qt[w], kind: w === 7 ? 'z2' : 'intervals', segs: w === 7 ? [seg('easy', 15), ...q[w], seg('cool', 5)] : quality(q[w]) },
        w === 7 ? { title: '10K run · steady, your first 10K', kind: 'z2', segs: [seg('warm', 5), { k: 'race', s: 0 }] } : longRun(TEN_LONG[w])];
    },
  },
  {
    id: '10khalf', name: '10K → Half marathon', short: 'Half', weeks: 12, next: 'halfmar', perWeek: '3 runs a week · 30 min–2 h',
    blurb: 'A weekly long run that builds to about 20 km, plus one tempo or interval session.',
    why: 'Long run builds 5–10 minutes a week with a lighter week every fourth week, one quality session (tempo or 3–4 min intervals) and one easy run. Long-run time grows no more than about 10% a week.',
    week: (w) => {
      const q: [string, Seg[]][] = [['2 × 8 min tempo', rep(2, T(8), E(2))], ['5 × 3 min hard', rep(5, H(3), E(2))], ['2 × 10 min tempo', rep(2, T(10), E(3))], ['6 × 1 min quick', rep(6, F(60), { k: 'recover', s: 90 })],
        ['20 min tempo', [T(20)]], ['5 × 4 min hard', rep(5, H(4), { k: 'recover', s: 150 })], ['3 × 10 min tempo', rep(3, T(10), E(2))], ['6 × 1 min quick', rep(6, F(60), { k: 'recover', s: 90 })],
        ['25 min tempo', [T(25)]], ['6 × 4 min hard', rep(6, H(4), { k: 'recover', s: 150 })], ['30 min steady', [seg('steady', 30)]], ['Easy run with 4 strides', rep(4, F(30), { k: 'recover', s: 90 })]];
      const [qt, qs] = q[w];
      return [easyRun(HALF_EASY[w]), { title: qt, kind: w >= 10 ? 'z2' : 'intervals', segs: w === 11 ? [seg('easy', 15), ...qs, seg('cool', 5)] : quality(qs) },
        w === 11 ? { title: 'Half marathon · race or 21 km time trial', kind: 'z2', segs: [seg('warm', 10), { k: 'race', s: 0 }] } : longRun(HALF_LONG[w])];
    },
  },
  {
    id: 'halfmar', name: 'Half → Marathon', short: 'Marathon', weeks: 18, perWeek: '3 key runs + 1 optional easy · 40 min–3 h',
    blurb: 'Long run peaks at 3 hours (about 30–32 km), then a 2½-week taper to race day.',
    why: 'Three key runs (quality, marathon-pace steady run, long run) fit your 3–4 cardio days. Long runs cap at 3 hours, which is where most of the benefit is without the injury risk; every fourth week is lighter. A fourth easy run is optional. In peak weeks Forge trims a set from leg exercises on lift days.',
    week: (w) => {
      if (w === 17) return [
        { title: 'Easy 30 min with 4 strides', kind: 'z2', segs: [seg('easy', 20), ...rep(4, F(20), { k: 'recover', s: 100 })] },
        easyRun(20, 'Shake-out · 20 min easy'),
        { title: 'Marathon · race day', kind: 'z2', segs: [seg('warm', 10), { k: 'race', s: 0 }] },
      ];
      const tempoW = w % 2 === 0;
      const n = Math.min(6, 4 + Math.floor(w / 5));
      const tmin = Math.min(40, 20 + w * 2);
      const qual: Session = w % 4 === 3 ? { title: '6 × 1 min quick', kind: 'intervals', segs: quality(rep(6, F(60), { k: 'recover', s: 90 })) }
        : tempoW ? { title: `${tmin} min tempo`, kind: 'intervals', segs: quality([T(tmin)]) } : { title: `${n} × 5 min hard`, kind: 'intervals', segs: quality(rep(n, H(5), { k: 'recover', s: 150 })) };
      return [qual,
        { title: `${MAR_STEADY[w]} min at marathon effort`, kind: 'z2', segs: [seg('warm', 10), seg('steady', MAR_STEADY[w]), seg('cool', 5)] },
        longRun(MAR_LONG[w]),
        { ...easyRun(w >= 8 ? 45 : 35, `Optional · easy ${w >= 8 ? 45 : 35} min`), opt: true }];
    },
  },
  {
    id: 'vo2', name: 'Increase VO₂ max', short: 'VO₂', weeks: 8, loop: 'repeat', perWeek: '3 sessions a week · 35–65 min · any machine',
    blurb: '4×4 intervals once or twice a week on a base of easy Zone 2. Runs, bike or rower all work.',
    why: 'Norwegian 4×4 intervals (4 min at 85–95% of max heart rate, 3 min easy) raise VO₂ max more than steady training alone, while easy Zone 2 minutes build the base. Weeks 4 and 8 are lighter. The 8-week block repeats.',
    week: (w) => {
      const deload = w === 3 || w === 7;
      const second: Session = deload ? easyRun(30, 'Easy 30 min') : w < 2 ? { title: 'Zone 2 · 30 min + 6 strides', kind: 'z2', segs: [seg('easy', 30), ...rep(6, F(20), { k: 'recover', s: 70 })] }
        : w % 2 === 0 ? { title: '5 × 3 min hard', kind: 'intervals', segs: quality(rep(5, H(3), E(3))) } : fourByFour;
      return [deload ? { title: '3 × 4 min hard (lighter week)', kind: 'intervals', segs: quality(rep(3, H(4), E(3))) } : fourByFour,
        { title: `Zone 2 · ${VO2_LONG[w]} min`, kind: 'z2', segs: [seg('easy', VO2_LONG[w])] }, second];
    },
  },
  {
    id: 'fatloss', name: 'Fat loss', short: 'Fat loss', weeks: 8, loop: 'hold', perWeek: '3 sessions + 1 optional walk · 30–70 min',
    blurb: 'More total weekly minutes, mostly easy, plus one interval day. Pairs with your calorie target in Eat.',
    why: "There's no special fat-burning heart-rate zone that beats simply doing more total work. Fat loss comes from your calorie balance; cardio helps by adding minutes you can recover from. So this plan grows easy Zone 2 time, keeps one hard session, and adds an optional brisk incline walk. Set your Diet goal to Cut for the calorie side.",
    week: (w) => {
      const iv: Session = w < 2 ? { title: '8 × 30 s hard, 90 s easy', kind: 'intervals', segs: quality(rep(8, { k: 'hard', s: 30 }, { k: 'recover', s: 90 }), 8, 5) }
        : w < 4 ? { title: '10 × 1 min hard, 1 min easy', kind: 'intervals', segs: quality(rep(10, H(1), E(1)), 8, 5) } : fourByFour;
      return [{ title: `Zone 2 · ${FAT_Z2[w]} min`, kind: 'z2', segs: [seg('easy', FAT_Z2[w])] }, iv,
        { title: `Zone 2 · ${FAT_Z2[w] + 10} min`, kind: 'z2', segs: [seg('easy', FAT_Z2[w] + 10)] },
        { title: `Optional · brisk incline walk ${w < 4 ? 30 : 45} min`, kind: 'z2', segs: [seg('walk', w < 4 ? 30 : 45)], opt: true }];
    },
  },
];
export const runPlan = (id: string) => RUN_PLANS.find((p) => p.id === id) || null;

// ---------- where you are in the plan ----------
export type PlanState = { plan: RunPlan; week: number; weekNo: number; sessions: Session[]; done: Set<number>; next: number; finished: boolean; repeated: boolean; restarted: boolean; block: number };
const keyDays = (s: Session[]) => s.map((x, i) => (x.opt ? -1 : i)).filter((i) => i >= 0);
export function planState(date = today()): PlanState | null {
  const st = getDB().settings;
  const plan = runPlan(st.cardio.plan);
  if (!plan) return null;
  const logs = list('cardio').filter((c) => c.plan === plan.id && c.date >= st.cardio.planStart && c.date <= date).sort((a, b) => (a.date === b.date ? a.u - b.u : a.date < b.date ? -1 : 1));
  let week = 0, block = 0, done = new Set<number>(), tooMuch = false, repeated = false, restarted = false, finished = false, last = '';
  const wkSessions = () => plan.week(Math.min(week, plan.weeks - 1));
  for (const c of logs) {
    if (last && daysBetween(last, c.date) > 9) { done = new Set(); tooMuch = false; restarted = true; repeated = false; }
    last = c.date;
    if (c.pw !== week + block * plan.weeks) continue;
    done.add(c.pd ?? 0);
    if (c.feel === 'hard') tooMuch = true;
    if (keyDays(wkSessions()).every((d) => done.has(d))) {
      restarted = false;
      if (tooMuch) { repeated = true; } else {
        repeated = false;
        if (week + 1 >= plan.weeks) {
          if (plan.loop === 'repeat') { week = 0; block++; } else if (plan.loop === 'hold') { /* stay on the last week */ } else { finished = true; }
        } else week++;
      }
      done = new Set(); tooMuch = false;
    }
  }
  if (last && daysBetween(last, date) > 9 && done.size) { done = new Set(); restarted = true; }
  const sessions = wkSessions();
  const next = keyDays(sessions).find((d) => !done.has(d)) ?? sessions.findIndex((_, i) => !done.has(i));
  return { plan, week, weekNo: week + 1, sessions, done, next: Math.max(0, next), finished, repeated, restarted, block };
}
// Week index stored with a logged session (counts blocks for plans that repeat).
export const storedWeek = (ps: PlanState) => ps.week + ps.block * ps.plan.weeks;

export function nextRun(date = today()) {
  const ps = planState(date);
  if (!ps || ps.finished) return null;
  return { ps, session: ps.sessions[ps.next], day: ps.next };
}
// Planned minutes for the week containing `date` (key sessions only), for charts.
export function weekPlannedMinutes(date = today()) {
  const ps = planState(date);
  if (!ps) return null;
  return ps.sessions.filter((s) => !s.opt).reduce((a, s) => a + segMinutes(s.segs.filter((x) => x.s > 0)), 0);
}
// Marathon peak: the long run this week is 2.5 h or more, so leg sets get trimmed on lift days.
export function runPeakWeek(date = today()) {
  const ps = planState(date);
  if (!ps || ps.finished) return false;
  return ps.sessions.some((s) => s.segs.some((x) => x.s >= 150 * 60));
}

// ---------- how each segment should feel ----------
export const SEG_LABEL: Record<SegKind, string> = { warm: 'Warm-up', walk: 'Walk', run: 'Run', easy: 'Easy', steady: 'Steady', tempo: 'Tempo', hard: 'Hard', fast: 'Quick', recover: 'Easy', cool: 'Cool-down', race: 'Race' };
export function segHint(k: SegKind, hr: number | null): string {
  const z = (a: number, b: number) => (hr ? ` · ${Math.round(hr * a)}–${Math.round(hr * b)} bpm` : '');
  switch (k) {
    case 'warm': return 'Brisk walk or very easy jog';
    case 'cool': return 'Walk it out, breathing settles';
    case 'walk': return 'Brisk walk, recover your breath';
    case 'run': return 'Easy jog, slow enough to talk' + z(0.6, 0.75);
    case 'easy': case 'recover': return 'Conversational: full sentences' + z(0.6, 0.7);
    case 'steady': return 'Comfortably firm, a few sentences at a time' + z(0.7, 0.8);
    case 'tempo': return 'Comfortably hard, a few words at a time' + z(0.8, 0.88);
    case 'hard': return 'Hard: breathing heavy, short phrases only' + z(0.85, 0.95);
    case 'fast': return 'Quick but relaxed, not a sprint';
    case 'race': return 'Even effort; first half feels easy';
  }
}
// What a logged session counts as for the cardio charts.
export const sessionKind = (s: Session): Cardio['kind'] => s.kind;
