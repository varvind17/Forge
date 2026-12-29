// Read a workout screenshot (Apple Fitness summary, heart-rate page, treadmill screen…) with Claude,
// then judge the session against what it was meant to be: could have done more, about right, or pushed too hard.
import { ask, jsonFrom } from './claude';
import { getDB, list, today, Cardio, Review } from './store';
import { cardioPlan, maxHr } from './daily';
import { planState, segMinutes, SEG_LABEL, Session } from './runplans';
import { daysBetween } from './analytics';

export type Shot = {
  type?: string; date?: string; minutes?: number; distMi?: number; paceSecMi?: number;
  activeKcal?: number; totalKcal?: number; avgHr?: number; maxHr?: number; zones?: number[];
  elevationFt?: number; cadence?: number; splits?: { pace?: number; hr?: number }[];
};
export type ShotResult = { shot: Shot; review: Review };

export async function shrinkForAI(file: File): Promise<{ data: string; type: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const s = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', 0.85).split(',')[1], type: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}

const fmtPace = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}/mi` : '');
const segText = (s: Session) => s.segs.map((x) => `${SEG_LABEL[x.k]} ${x.s ? `${Math.round(x.s / 6) / 10} min` : '(open-ended)'}`).join(', ');

// What the session was supposed to be, in words, for the prompt.
export function intentFor(target: Cardio | null, date = today()): string {
  const ps = planState(date);
  if (target?.plan && ps) {
    const s = ps.plan.week((target.pw ?? ps.week) % ps.plan.weeks)[target.pd ?? 0];
    if (s) return `Run plan "${ps.plan.name}", session: ${s.title} (${segMinutes(s.segs)} min: ${segText(s)}).`;
  }
  if (!target && ps && !ps.finished) { const s = ps.sessions[ps.next]; return `Run plan "${ps.plan.name}" week ${ps.weekNo}, next session: ${s.title} (${segMinutes(s.segs)} min: ${segText(s)}).`; }
  const p = cardioPlan(date);
  const kind = target?.kind || p.nextKind;
  return kind === 'intervals'
    ? 'Aerobic base plan, interval day: Norwegian 4×4 (4 min at 85–95% of max HR, 3 min easy), about 38 min with warm-up and cool-down.'
    : `Aerobic base plan, Zone 2 day: about ${p.nextMinutes || getDB().settings.cardio.dailyTarget} min easy and steady at 60–70% of max HR (conversational: full sentences).`;
}
export function weekLine(date = today()): string {
  const ps = planState(date);
  if (ps) {
    const key = ps.sessions.filter((s) => !s.opt).length;
    const done = Array.from(ps.done).filter((i) => !ps.sessions[i]?.opt).length;
    return `${ps.plan.name}, week ${ps.weekNo}: ${done} of ${key} key sessions done before this one.`;
  }
  const p = cardioPlan(date);
  return `This week before this session: ${p.z2Done} of ${p.z2Target} Zone 2 minutes, ${p.intervalsDone} of ${p.intervalTarget} interval sessions.`;
}

export async function readAndReview(images: { data: string; type: string }[], target: Cardio | null): Promise<ShotResult> {
  const st = getDB().settings;
  const hr = maxHr();
  const date = target?.date || today();
  const recent = list('cardio')
    .filter((c) => c.id !== target?.id && daysBetween(c.date, date) <= 28 && c.date <= date)
    .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12)
    .map((c) => `${c.date} ${c.mode} ${c.kind} ${c.minutes} min${c.dist ? ` ${(c.dist / 1.609344).toFixed(2)} mi` : ''}${c.pace ? ` ${fmtPace(c.pace)}` : ''}${c.avgHr ? ` avg HR ${c.avgHr}` : ''}${c.feel ? ` felt ${c.feel}` : ''}`);
  const prompt = `These are screenshots of one cardio workout (for example an Apple Fitness summary, its heart-rate page, or a treadmill screen). Read every number you can see, then review the session.

What it was meant to be: ${intentFor(target, date)}
${weekLine(date)}
Max heart rate: ${hr ? `${hr} bpm${st.cardio.maxHr ? ' (set by user)' : ' (estimated from age)'}` : 'unknown (no birth year or max HR set)'}.
${target?.avgHr && !target.src ? `The user also typed an average heart rate of ${target.avgHr} bpm for this session.` : ''}
Recent cardio (last 4 weeks, newest first):
${recent.join('\n') || 'none logged'}

Return JSON only:
{"workout": {"type": "e.g. Indoor Run", "date": "YYYY-MM-DD or null", "minutes": workout time in minutes (decimal), "distMi": miles or null, "paceSecMi": average pace in seconds per mile or null, "activeKcal": number or null, "totalKcal": number or null, "avgHr": number or null, "maxHr": number or null, "zones": [minutes in zone 1..5] or null, "elevationFt": number or null, "cadence": steps per minute or null, "splits": [{"pace": s/mi, "hr": bpm}] or null},
 "review": {"verdict": "more" | "right" | "hard", "headline": "one short sentence", "points": ["2–4 short, specific observations with numbers"], "next": "one concrete suggestion for the next session", "target": "one short sentence on whether they are on track for the week/plan"}}

Rules: only report numbers that are visible; use null otherwise (convert km to miles if needed). verdict "more" = clearly under what was planned (much shorter, or heart rate well below the target zone), "hard" = harder than planned (a Zone 2 day with average HR above ~75% of max, pace far faster than their recent easy runs, intervals skipped as continuous hard running), otherwise "right". Without heart rate, judge from duration and distance vs the plan and pace vs their recent sessions, say plainly that heart rate would make the call more reliable, and lean toward "right" unless the evidence is clear. Use the user's typed heart rate if the screenshot has none. Be direct and encouraging, no fluff; second person.`;
  const text = await ask(prompt, { images, max: 1200, system: 'You are an evidence-based endurance coach reading workout data. Output JSON only.' });
  const j = jsonFrom(text);
  const w = j.workout || {}, r = j.review || {};
  const num = (x: any) => (typeof x === 'number' && isFinite(x) && x > 0 ? x : undefined);
  const shot: Shot = {
    type: w.type || undefined, date: /^\d{4}-\d{2}-\d{2}$/.test(w.date || '') ? w.date : undefined, minutes: num(w.minutes), distMi: num(w.distMi), paceSecMi: num(w.paceSecMi),
    activeKcal: num(w.activeKcal), totalKcal: num(w.totalKcal), avgHr: num(w.avgHr), maxHr: num(w.maxHr),
    zones: Array.isArray(w.zones) && w.zones.length === 5 ? w.zones.map((z: any) => +z || 0) : undefined,
    elevationFt: num(w.elevationFt), cadence: num(w.cadence), splits: Array.isArray(w.splits) ? w.splits.slice(0, 30) : undefined,
  };
  if (!shot.paceSecMi && shot.minutes && shot.distMi) shot.paceSecMi = Math.round((shot.minutes * 60) / shot.distMi);
  if (!shot.minutes) throw new Error("Couldn't find the workout time in that screenshot. Try the summary page from the Fitness app.");
  const review: Review = {
    verdict: ['more', 'right', 'hard'].includes(r.verdict) ? r.verdict : 'right',
    headline: String(r.headline || 'Session read.'), points: Array.isArray(r.points) ? r.points.map(String).slice(0, 4) : [],
    next: String(r.next || ''), target: r.target ? String(r.target) : undefined,
  };
  return { shot, review };
}
export { fmtPace };
