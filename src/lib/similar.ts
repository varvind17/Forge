// Starting points for exercises you haven't done, taken from ones you have.
// Exercises are grouped by movement pattern (squat, hinge, horizontal press, row…), and loads are
// converted between barbell, dumbbell (per hand), cable and machine with deliberately conservative ratios.
import { Ex, allExercises, exById } from './exercises';
import { exHistory, currentE1rm, daysBetween, doneWorkouts } from './analytics';
import { today } from './store';

const RULES: [string, RegExp][] = [
  ['calf', /calf|calves/],
  ['abduct', /abduct/], ['adduct', /adduct/],
  ['legext', /leg extension/],
  ['legcurl', /leg curl|hamstring curl|glute ham|nordic/],
  ['curl', /curl/],
  ['dip', /\bdips?\b/],
  ['triext', /pushdown|push-down|tricep|skull ?crusher|kickback|french press|jm press|tate press/],
  ['reardelt', /face pull|reverse fl(y|ie)|rear delt|reverse machine fl/],
  ['lateral', /lateral raise|side lateral|laterals/],
  ['frontraise', /front (dumbbell |cable |plate )?raise/],
  ['shrug', /shrug/], ['upright', /upright row/],
  ['fly', /\bfl(y|ye|yes|ies)\b|butterfly|crossover|pec deck/],
  ['pullover', /pullover/],
  ['vpull', /pulldown|pull-?down|pull-? ?ups?\b|pullups?|\bchin/],
  ['row', /\brows?\b|rowing/],
  ['vpress', /shoulder press|overhead press|military|arnold|push press|landmine press|\bohp\b/],
  ['ipress', /incline.*(press|bench)/],
  ['hpress', /bench press|chest press|floor press|push-? ?ups?|pushups?|decline.*press|dumbbell press|machine press/],
  ['hipthrust', /hip thrust|glute bridge|\bbridge\b/],
  ['hinge', /deadlift|\brdl\b|romanian|good morning|stiff.leg/],
  ['backext', /hyperextension|back extension/],
  ['legpress', /leg press|hack squat|belt squat|pendulum squat/],
  ['lunge', /lunge|split squat|step.?up|bulgarian/],
  ['squat', /squat/],
  ['core', /crunch|sit-?up|plank|leg raise|knee raise|twist|rollout|ab roller|pallof|woodchop|wood chop|v.?sit|jackknife/],
];
export function patternOf(e: Ex) {
  const n = e.n.toLowerCase();
  return RULES.find(([, r]) => r.test(n))?.[0] || 'other';
}
const FAMILY: Record<string, string> = { ipress: 'hpress' };
const familyOf = (e: Ex) => { const p = patternOf(e); return FAMILY[p] || p; };
type Kind = 'barbell' | 'smith' | 'dumbbell' | 'cable' | 'machine' | 'none';
function kindOf(e: Ex): Kind {
  const n = e.n.toLowerCase();
  if (/smith/.test(n)) return 'smith';
  if (e.eq === 'barbell' || e.eq === 'e-z curl bar') return 'barbell';
  if (e.eq === 'dumbbell' || e.eq === 'kettlebells') return 'dumbbell';
  if (e.eq === 'cable') return 'cable';
  if (e.eq === 'machine') return 'machine';
  return 'none';
}
// Load relative to a barbell for the same movement (dumbbells are per hand).
const RATIO: Record<Kind, number> = { barbell: 1, smith: 1, dumbbell: 0.42, cable: 0.7, machine: 1, none: 0 };
const unilateral = (e: Ex) => /one-arm|one arm|single.arm|single.leg|one-leg|one leg|alternat/i.test(e.n);
const incline = (e: Ex) => /incline/i.test(e.n);

export type Estimate = { e1rm: number; from: Ex; fromDate: string; sameExercise: boolean };

// Best strength estimate for `e`: its own history if any, otherwise the closest similar exercise you've done.
export function estimateFor(e: Ex): Estimate | null {
  const own = currentE1rm(e.id);
  if (own) return { e1rm: own.e1rm, from: e, fromDate: own.lastDate, sameExercise: true };
  const tk = kindOf(e);
  if (tk === 'none') return null;
  const pat = familyOf(e);
  if (pat === 'other' || pat === 'core') return null;
  let best: { x: Ex; s: number; est: NonNullable<ReturnType<typeof currentE1rm>> } | null = null;
  for (const id of recentlyTrained()) {
    const x = exById(id);
    if (!x || x.id === e.id || familyOf(x) !== pat || kindOf(x) === 'none') continue;
    const est = currentE1rm(x.id);
    if (!est || est.days > 180) continue;
    const s = (kindOf(x) === tk ? 3 : 0) + (x.p[0] === e.p[0] ? 2 : 0) + (unilateral(x) === unilateral(e) ? 1 : 0) + (incline(x) === incline(e) ? 1.5 : 0) - est.days / 60;
    if (!best || s > best.s) best = { x, s, est };
  }
  if (!best) return null;
  const sk = kindOf(best.x);
  let f = RATIO[tk] / RATIO[sk];
  // Per-hand dumbbell loads don't change for one-arm versions; cable, machine and barbell loads do.
  if (tk !== 'dumbbell') {
    if (unilateral(e) && !unilateral(best.x)) f *= 0.5;
    if (!unilateral(e) && unilateral(best.x)) f *= 1.8;
  }
  if (incline(e) && !incline(best.x)) f *= 0.85;
  if (!incline(e) && incline(best.x)) f *= 1.05;
  // Be cautious with a new exercise: more so across equipment types, and most with machines and cables, which vary a lot.
  f *= sk === tk ? 0.92 : tk === 'machine' || tk === 'cable' || sk === 'machine' || sk === 'cable' ? 0.8 : 0.88;
  return { e1rm: best.est.e1rm * f, from: best.x, fromDate: best.est.lastDate, sameExercise: false };
}

function recentlyTrained(): string[] {
  const ids = new Set<string>();
  for (const w of doneWorkouts()) for (const x of w.ex) ids.add(x.exId);
  return Array.from(ids);
}

// How you've usually trained an exercise (or the similar one an estimate came from): working sets and reps per session.
export function habitsFor(exId: string) {
  const h = exHistory(exId).slice(-3);
  if (!h.length) return null;
  const med = (a: number[]) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const sets = med(h.map((x) => x.sets.filter((s) => !s.warm).length).filter(Boolean));
  const reps = h.flatMap((x) => x.sets.filter((s) => !s.warm && s.r).map((s) => s.r as number));
  if (!sets || !reps.length) return null;
  return { sets, lo: Math.min(...reps), hi: Math.max(...reps), typical: med(reps), lastDate: h[h.length - 1].date, days: daysBetween(h[h.length - 1].date, today()) };
}

// Sets and rep range to start an exercise with when you add it yourself: your usual for it,
// or for the similar exercise its weight comes from, or the defaults given.
export function startingShape(e: Ex, sets = 3, lo = 8, hi = 12) {
  const est = estimateFor(e);
  const hb = habitsFor(e.id) || (est && !est.sameExercise ? habitsFor(est.from.id) : null);
  if (!hb) return { sets, lo, hi };
  let l = hb.lo, h = hb.hi;
  if (h - l > 6 || h === l) { l = Math.max(1, hb.typical - 2); h = hb.typical + 2; }
  return { sets: Math.min(6, Math.max(1, hb.sets)), lo: l, hi: h };
}
