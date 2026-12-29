import { getDB } from '../lib/store';
// Guided flows: [exercise id, seconds, sides]. Ids come from the exercise library (y_* are app-written poses).
// short: a 5–10 min session that fits the optional daily mobility slot.
export type Flow = { id: string; name: string; tags: string[]; for: string[]; items: [string, number, number?][]; short?: boolean };
export const FLOWS: Flow[] = [
  { id: 'recovery', name: 'Recovery flow', tags: ['Hips', 'Hamstrings', 'T-spine', 'Balance'], for: ['quadriceps', 'hamstrings', 'glutes', 'lower back'],
    items: [['y_cat_cow', 60], ['y_worlds_greatest', 45, 2], ['y_9090', 120], ['y_half_splits', 60, 2], ['y_pigeon', 90, 2], ['y_thread_needle', 45, 2], ['y_single_leg_stance', 30, 2], ['y_supine_twist', 45, 2], ['y_breathing', 120]] },
  { id: 'hips', name: 'Hips', tags: ['Hips', 'Glutes', 'Adductors'], for: ['glutes', 'adductors', 'quadriceps'],
    items: [['y_cat_cow', 45], ['y_low_lunge', 45, 2], ['y_lizard', 45, 2], ['y_9090', 90], ['y_frog', 60], ['y_pigeon', 60, 2], ['y_happy_baby', 60], ['y_figure4', 45, 2]] },
  { id: 'upper', name: 'Shoulders & T-spine', tags: ['Shoulders', 'Upper back'], for: ['shoulders', 'chest', 'lats', 'middle back'],
    items: [['y_cat_cow', 45], ['y_thread_needle', 45, 2], ['y_open_book', 45, 2], ['y_puppy', 60], ['y_wall_slide', 60], ['y_down_dog', 45], ['y_side_bend', 30, 2], ['y_childs_pose', 60]] },
  { id: 'balance', name: 'Balance & proprioception', tags: ['Balance', 'Ankles'], for: ['calves'], short: true,
    items: [['y_ankle_rock', 45, 2], ['y_single_leg_stance', 30, 2], ['y_tandem_stance', 60], ['y_tree', 30, 2], ['y_sl_rdl_reach', 45, 2], ['y_warrior3', 30, 2], ['y_bird_dog', 60]] },
  { id: 'cooldown', name: 'Post-lift cool-down', tags: ['Full body'], for: [], short: true,
    items: [['y_childs_pose', 45], ['y_couch_stretch', 45, 2], ['y_half_splits', 45, 2], ['y_figure4', 30, 2], ['y_puppy', 45], ['y_breathing', 90]] },
  { id: 'morning', name: 'Morning mobility', tags: ['Full body', 'Quick'], for: [], short: true,
    items: [['y_cat_cow', 45], ['y_down_dog', 45], ['y_worlds_greatest', 30, 2], ['y_deep_squat', 45], ['y_open_book', 30, 2], ['y_forward_fold', 30], ['y_single_leg_stance', 20, 2]] },
  { id: 'prop_mix', name: 'Mobility + balance mix', tags: ['Balance', 'Hips', 'Ankles', 'Quick'], for: [], short: true,
    items: [['y_cat_cow', 45], ['y_worlds_greatest', 30, 2], ['y_ankle_rock', 30, 2], ['y_single_leg_stance', 30, 2], ['y_sl_rdl_reach', 30, 2], ['y_tandem_stance', 45], ['y_deep_squat', 45]] },
  { id: 'evening', name: 'Evening wind-down', tags: ['Hips', 'Low back', 'Breathing', 'Quick'], for: [], short: true,
    items: [['y_childs_pose', 45], ['y_figure4', 45, 2], ['y_supine_twist', 45, 2], ['y_butterfly', 45], ['y_happy_baby', 45], ['y_breathing', 90]] },
  { id: 'lowback', name: 'Low back reset', tags: ['Low back', 'Core'], for: ['lower back', 'abdominals'],
    items: [['y_cat_cow', 60], ['y_childs_pose', 60], ['y_bird_dog', 60], ['y_bridge', 45], ['y_supine_twist', 45, 2], ['y_happy_baby', 45], ['y_cobra', 30], ['y_breathing', 90]] },
];
// Holds are kept to 30–45 s per pose (per side). 'auto' uses the flow's time capped at 45 s; 30 or 45 sets every hold.
// With "repeat long stretches" on, poses written for 90 s or more come back for a second round, which adds up to
// about the 60–90 s of total stretch per muscle that flexibility research supports, without any single long hold.
export const HOLD_MAX = 45;
export const PREP = 5;
export type Step = { id: string; sec: number; side: string; round: number; rounds: number };
export function holdFor(sec: number, hold: 'auto' | 30 | 45 = getDB().settings.yogaHold || 'auto') {
  return hold === 'auto' ? Math.min(sec, HOLD_MAX) : hold;
}
export function flowSteps(f: Flow): Step[] {
  const st = getDB().settings;
  return f.items.flatMap(([id, sec, sides]) => {
    const hold = holdFor(sec, st.yogaHold || 'auto');
    const rounds = st.yogaRepeat && sec >= 90 ? 2 : 1;
    const out: Step[] = [];
    for (let r = 1; r <= rounds; r++) {
      if (sides) out.push({ id, sec: hold, side: 'Left side', round: r, rounds }, { id, sec: hold, side: 'Right side', round: r, rounds });
      else out.push({ id, sec: hold, side: '', round: r, rounds });
    }
    return out;
  });
}
export const flowSeconds = (f: Flow) => { const s = flowSteps(f); return s.reduce((a, x) => a + x.sec, 0) + s.length * PREP; };

export const TESTS: { id: string; name: string; unit: string; sides: boolean; how: string; higher: boolean }[] = [
  { id: 'knee_wall', name: 'Ankle · knee-to-wall', unit: 'cm', sides: true, higher: true, how: 'Half-kneel facing a wall. Keep the heel down and touch the knee to the wall; measure the furthest toe-to-wall distance that still works.' },
  { id: 'sl_balance', name: 'Single-leg balance, eyes closed', unit: 's', sides: true, higher: true, how: 'Stand on one leg, hands on hips, close your eyes. Time until you put the foot down or open your eyes (cap at 60 s).' },
  { id: 'sit_reach', name: 'Sit and reach', unit: 'cm', sides: false, higher: true, how: 'Sit with legs straight, feet against a box or wall. Reach forward; measure past (+) or short of (−) your toes.' },
  { id: 'shoulder_flex', name: 'Shoulder flexion', unit: '°', sides: true, higher: true, how: 'Lie on your back, knees bent, low back flat. Raise a straight arm overhead; estimate the angle from your side (180° = arm on the floor).' },
  { id: 'deep_squat', name: 'Deep squat hold', unit: 's', sides: false, higher: true, how: 'Hold a heels-down deep squat with your chest up. Time how long you can hold comfortably (cap 120 s).' },
];
