import React, { useEffect, useRef, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, remove, uid, today, list, setSettings, Feel, getDB, Cardio, Review } from '../lib/store';
import { hasKey } from '../lib/claude';
import { readAndReview, shrinkForAI, fmtPace, Shot } from '../lib/workoutReview';
import { cardioPlan, maxHr } from '../lib/daily';
import { RUN_PLANS, runPlan, planState, storedWeek, Seg, Session, segMinutes, SEG_LABEL, segHint } from '../lib/runplans';
import { Back, I, Icon, Bar, fmtMin, toast, C, fmtDate, Chips, Stepper, Sheet } from '../components/ui';
import { keepAwake, unlockAudio, countdownCue, chime, doneTone, say, spokenTime } from '../lib/sound';

const MODES = ['Run', 'Treadmill', 'Incline walk', 'Walk', 'Bike', 'Row', 'Elliptical', 'Stairs', 'Swim', 'Other'];
// Base plan's 4×4 session as timer segments.
const BASE_4X4: Seg[] = [{ k: 'warm', s: 300 }, ...[1, 2, 3, 4].flatMap((k) => [{ k: 'hard', s: 240 } as Seg, ...(k < 4 ? [{ k: 'recover', s: 180 } as Seg] : [])]), { k: 'cool', s: 300 }];
type Live = { startedAt: number; kind: 'z2' | 'intervals'; mode: string; pausedMs: number; pausedAt?: number; shift?: number; segs?: Seg[]; title?: string; plan?: string; pw?: number; pd?: number; target?: number };
const DIST_RE = /^\d*\.?\d*$/;

// Where the timer is within a list of segments. Open-ended segments (s = 0) count up until you finish.
function phaseAt(segs: Seg[], elapsed: number) {
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    if (segs[i].s === 0) return { i, left: null as number | null, into: elapsed - acc };
    if (elapsed < acc + segs[i].s) return { i, left: acc + segs[i].s - elapsed, into: elapsed - acc };
    acc += segs[i].s;
  }
  return { i: -1, left: 0, into: 0 };
}
// "Hard 2 of 4" for repeated work segments
function repLabel(segs: Seg[], i: number) {
  const k = segs[i].k;
  const same = segs.map((x, j) => (x.k === k && x.s === segs[i].s ? j : -1)).filter((j) => j >= 0);
  const base = SEG_LABEL[k];
  if (same.length < 2 || ['warm', 'cool', 'recover', 'walk'].includes(k)) return base;
  return `${base} ${same.indexOf(i) + 1} of ${same.length}`;
}
const summary = (s: Session) => {
  const w = s.segs.find((x) => x.k === 'warm'), c = s.segs.find((x) => x.k === 'cool');
  const open = s.segs.some((x) => x.s === 0);
  const tot = segMinutes(s.segs);
  return open ? `${w ? `${Math.round(w.s / 60)} min warm-up, then ` : ''}go the distance at an even effort` : `${tot} min${w || c ? ` incl. ${[w && `${Math.round(w.s / 60)} min warm-up`, c && `${Math.round(c.s / 60)} min cool-down`].filter(Boolean).join(' and ')}` : ''}`;
};

export default function CardioScreen() {
  const nav = useNav();
  const db = useDB();
  const st = db.settings;
  const p = cardioPlan();
  const ps = planState();
  const rp = ps?.plan || null;
  const hr = maxHr();
  const [pick, setPick] = useState<number | null>(null);
  const day = pick ?? ps?.next ?? 0;
  const sess = ps ? ps.sessions[day] : null;
  const [mode, setMode] = useState(rp && !['vo2', 'fatloss'].includes(rp.id) ? 'Run' : 'Incline walk');
  const [kind, setKind] = useState<'z2' | 'intervals'>(p.nextKind as any);
  const [live, setLive] = useState<Live | null>(() => { try { return JSON.parse(localStorage.getItem('forge.cardio') || 'null'); } catch { return null; } });
  const [, tick] = useState(0);
  const [manual, setManual] = useState({ minutes: '', hr: '', kind: 'z2' as 'z2' | 'intervals' | 'other', date: today() });
  const [plansOpen, setPlansOpen] = useState(false);
  const [why, setWhy] = useState(false);
  const [fin, setFin] = useState<null | { minutes: string; dist: string; feel: Feel | null; fromTimer: boolean }>(null);
  const shotInput = useRef<HTMLInputElement>(null);
  const [shotBusy, setShotBusy] = useState(false);
  const [shotRes, setShotRes] = useState<null | { shot: Shot; review: Review; attach: string; feel: Feel | null }>(null);
  const [openRev, setOpenRev] = useState<string | null>(null);
  const lastPhase = useRef(-2), lastSec = useRef(-1), halfSaid = useRef(-1), targetSaid = useRef(false);
  const saveLive = (l: Live | null) => { setLive(l); try { localStorage.setItem('forge.cardio', JSON.stringify(l)); } catch {} };
  useEffect(() => { if (!live) return; keepAwake(true); const t = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(t); }, [!!live]);
  const elapsed = live ? Math.floor(((live.pausedAt || Date.now()) - live.startedAt - live.pausedMs) / 1000) + (live.shift || 0) : 0;
  const ph = live?.segs ? phaseAt(live.segs, elapsed) : null;

  // Cues: ticks in each segment's last 5 s, a chime and a spoken "what's next" when a segment changes.
  useEffect(() => {
    if (!live || live.pausedAt || elapsed === lastSec.current) return;
    lastSec.current = elapsed;
    const segs = live.segs;
    if (!segs || !ph) {
      // Plain Zone 2 timer: one chime when you reach today's target
      if (live.target && elapsed >= live.target * 60 && !targetSaid.current) { targetSaid.current = true; chime(); say(`${live.target} minutes. Target reached.`); }
      return;
    }
    if (ph.i !== lastPhase.current) {
      const first = lastPhase.current === -2;
      lastPhase.current = ph.i;
      if (ph.i === -1) { doneTone(); say('Session complete. Nice work.'); return; }
      if (!first && getDB().settings.beepEnd) chime();
      const s = segs[ph.i];
      const last = !segs.slice(ph.i + 1).some((x) => x.k === s.k) && segs.filter((x) => x.k === s.k).length > 1 && !['warm', 'cool'].includes(s.k);
      setTimeout(() => say(`${last ? 'Last one. ' : ''}${repLabel(segs, ph.i).replace(/ \d+ of \d+$/, '')}${s.s ? `, ${spokenTime(s.s)}` : ''}.`), first ? 0 : 650);
      return;
    }
    if (ph.left !== null) {
      countdownCue(ph.left);
      const s = segs[ph.i];
      if (s.s >= 600 && halfSaid.current !== ph.i && ph.into >= s.s / 2) { halfSaid.current = ph.i; say('Halfway.'); }
    }
  }, [elapsed, live?.pausedAt]);

  const begin = (l: Omit<Live, 'startedAt' | 'pausedMs'>) => { unlockAudio(); lastPhase.current = -2; lastSec.current = -1; halfSaid.current = -1; targetSaid.current = false; saveLive({ ...l, startedAt: Date.now(), pausedMs: 0 }); };
  const startPlan = () => sess && ps && begin({ kind: sess.kind, mode, segs: sess.segs, title: sess.title, plan: ps.plan.id, pw: storedWeek(ps), pd: day });
  const startBase = () => begin({ kind, mode, segs: kind === 'intervals' ? BASE_4X4 : undefined, title: kind === 'intervals' ? '4 × 4 intervals' : 'Zone 2', target: kind === 'z2' ? p.nextMinutes || st.cardio.dailyTarget : undefined });
  const pause = () => { if (!live) return; saveLive(live.pausedAt ? { ...live, pausedMs: live.pausedMs + (Date.now() - live.pausedAt), pausedAt: undefined } : { ...live, pausedAt: Date.now() }); };
  const skipSeg = () => { if (live && ph && ph.left) saveLive({ ...live, shift: (live.shift || 0) + ph.left }); };
  const openFinish = (fromTimer: boolean) => setFin({ minutes: String(fromTimer ? Math.max(1, Math.round(elapsed / 60)) : sess ? segMinutes(sess.segs) || 30 : 30), dist: '', feel: null, fromTimer });
  const saveFinish = () => {
    if (!fin) return;
    const minutes = parseInt(fin.minutes, 10);
    if (!(minutes > 0)) { toast('Enter the minutes'); return; }
    const dist = parseFloat(fin.dist);
    const src = fin.fromTimer && live ? live : null;
    const planned = src ? (src.plan ? { plan: src.plan, pw: src.pw, pd: src.pd, title: src.title } : {}) : ps && sess ? { plan: ps.plan.id, pw: storedWeek(ps), pd: day, title: sess.title } : {};
    put('cardio', { id: uid('c'), u: 0, date: today(), kind: src ? src.kind : sess?.kind || 'z2', mode: src ? src.mode : mode, minutes, ...planned, ...(fin.feel ? { feel: fin.feel } : {}), ...(dist > 0 ? { dist: st.dist === 'km' ? dist : dist * 1.609344 } : {}) });
    if (src) { saveLive(null); keepAwake(false); }
    setFin(null); setPick(null);
    toast(fin.feel === 'hard' ? 'Logged · this week will repeat' : `Logged ${minutes} min · +50 XP`);
  };
  const choosePlan = (id: string) => { setSettings({ cardio: { ...st.cardio, plan: id, planStart: today() } }); setPlansOpen(false); setPick(null); toast(`Started ${runPlan(id)?.name || 'Aerobic base plan'}`); };
  const logManual = () => {
    const mm = parseInt(manual.minutes, 10); if (!(mm > 0)) return;
    put('cardio', { id: uid('c'), u: 0, date: manual.date, kind: manual.kind, mode, minutes: mm, avgHr: manual.hr ? +manual.hr : undefined });
    setManual({ ...manual, minutes: '', hr: '' }); toast('Logged');
  };
  // ---------- workout screenshot → stats + review ----------
  const sameDay = (d: string) => list('cardio').filter((c) => c.date === d).sort((a, b) => b.u - a.u);
  const pickTarget = (d: string): Cardio | null => sameDay(d).find((c) => !c.src) || null;
  const onShots = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setShotBusy(true);
    try {
      const imgs = await Promise.all(Array.from(files).slice(0, 4).map(shrinkForAI));
      let target = pickTarget(today());
      let res = await readAndReview(imgs, target);
      if (res.shot.date && res.shot.date !== today()) { const t2 = pickTarget(res.shot.date); if (t2?.id !== target?.id) { target = t2; res = await readAndReview(imgs, target); } }
      const attach = target ? target.id : rp && ps && !ps.finished && (res.shot.date || today()) === today() ? 'plan' : 'new';
      setShotRes({ ...res, attach, feel: attach === 'plan' || target?.plan ? ({ more: 'easy', right: 'ok', hard: 'hard' } as const)[res.review.verdict] : null });
    } catch (e: any) { toast(e.message || "Couldn't read that screenshot"); } finally { setShotBusy(false); }
  };
  const modeFrom = (t?: string) => { const x = (t || '').toLowerCase(); return /indoor run|treadmill/.test(x) ? 'Treadmill' : /run|jog/.test(x) ? 'Run' : /walk|hik/.test(x) ? 'Walk' : /cycl|bike/.test(x) ? 'Bike' : /row/.test(x) ? 'Row' : /ellip/.test(x) ? 'Elliptical' : /stair/.test(x) ? 'Stairs' : /swim/.test(x) ? 'Swim' : 'Other'; };
  const saveShot = () => {
    if (!shotRes) return;
    const { shot, review, attach, feel } = shotRes;
    const extra = { minutes: Math.max(1, Math.round(shot.minutes || 0)), ...(shot.distMi ? { dist: shot.distMi * 1.609344 } : {}), ...(shot.avgHr ? { avgHr: Math.round(shot.avgHr) } : {}),
      ...(shot.maxHr ? { hrMax: Math.round(shot.maxHr) } : {}), ...(shot.activeKcal || shot.totalKcal ? { kcal: Math.round(shot.activeKcal || shot.totalKcal!) } : {}),
      ...(shot.paceSecMi ? { pace: Math.round(shot.paceSecMi) } : {}), ...(shot.zones ? { zones: shot.zones } : {}), review, src: 'shot' as const, ...(feel ? { feel } : {}) };
    const old = list('cardio').find((c) => c.id === attach);
    if (old) put('cardio', { ...old, ...extra });
    else {
      const date = shot.date && shot.date <= today() ? shot.date : today();
      const planned = attach === 'plan' && ps && sess ? { plan: ps.plan.id, pw: storedWeek(ps), pd: day, title: sess.title } : {};
      put('cardio', { id: uid('c'), u: 0, date, kind: attach === 'plan' && sess ? sess.kind : p.nextKind === 'intervals' ? 'intervals' : 'z2', mode: modeFrom(shot.type), ...planned, ...extra });
    }
    setShotRes(null); toast(feel === 'hard' && (attach === 'plan' || old?.plan) ? 'Saved · this week will repeat' : 'Saved with review');
  };
  const VERDICT = VERDICT_C;

  const recent = list('cardio').sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  const planName = rp ? rp.name : 'Aerobic base';
  const seg = live?.segs && ph && ph.i >= 0 ? live.segs[ph.i] : null;
  const nextSeg = live?.segs && ph && ph.i >= 0 ? live.segs[ph.i + 1] : null;
  const hot = seg && ['hard', 'tempo', 'fast', 'run', 'steady', 'race'].includes(seg.k);

  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <div><h1 className="h1">Cardio</h1><div className="sub">{planName} · week {rp && ps ? `${ps.weekNo} of ${rp.weeks}` : p.week}</div></div>
      {!live && <section className="card col" style={{ gap: 8 }}>
        <div className="between"><div><div className="b">Review a workout screenshot</div><div className="xs muted" style={{ lineHeight: 1.4 }}>Apple Fitness summary, its heart-rate page, or a treadmill screen. Pick up to 4.</div></div>
          <button type="button" className="btn sm white" disabled={shotBusy || !hasKey()} onClick={() => shotInput.current?.click()}><I d={Icon.camera} size={14} />{shotBusy ? 'Reading…' : 'Add'}</button></div>
        {!hasKey() && <div className="xs" style={{ color: C.amber }}>Needs your Claude API key (Settings → Claude AI).</div>}
        <input ref={shotInput} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => { onShots(e.target.files); e.target.value = ''; }} />
      </section>}
      {live ? (
        <section className="card col" style={{ borderColor: '#5A3A28', background: '#1E1611', gap: 12 }}>
          <div className="label" style={{ color: C.orange }}>{live.title || (live.kind === 'intervals' ? 'Intervals' : 'Zone 2')} · {live.mode}</div>
          {live.segs && ph ? (ph.i >= 0 && seg ? <>
            <div className="display" style={{ fontSize: 26, fontWeight: 600, color: hot ? C.orange : 'var(--text)' }}>{repLabel(live.segs, ph.i)}</div>
            <div className="display num" style={{ fontSize: 56, fontWeight: 600, lineHeight: 1 }} role="timer">{ph.left === null ? fmtMin(ph.into) : fmtMin(ph.left)}</div>
            <div className="small muted">{segHint(seg.k, hr)}</div>
            <Bar v={ph.left === null ? 0 : 1 - ph.left / seg.s} color={hot ? C.orange : '#8A6B58'} track={C.orangeT} />
            <div className="between xs muted"><span>{nextSeg ? `Next: ${SEG_LABEL[nextSeg.k]}${nextSeg.s ? ` ${fmtMin(nextSeg.s)}` : ''}` : 'Last part'}</span><span>Total {fmtMin(elapsed)}{segMinutes(live.segs) && !live.segs.some((x) => x.s === 0) ? ` / ${segMinutes(live.segs)} min` : ''}</span></div>
          </> : <div className="col" style={{ gap: 4 }}><div className="display" style={{ fontSize: 26, fontWeight: 600, color: C.lime }}>Session complete</div><div className="small muted">{fmtMin(elapsed)} · tap Finish to log it</div></div>) : <>
            <div className="display num" style={{ fontSize: 56, fontWeight: 600, lineHeight: 1 }} role="timer">{fmtMin(elapsed)}</div>
            <div className="small muted">Target {live.target || 30} min{p.z2Hr ? ` · keep HR ${p.z2Hr[0]}–${p.z2Hr[1]}` : ''} · you can still talk in full sentences</div>
            <Bar v={elapsed / 60 / (live.target || 30)} color={C.orange} track={C.orangeT} />
          </>}
          <div className="row">
            <button type="button" className="btn grow" onClick={pause}>{live.pausedAt ? 'Resume' : 'Pause'}</button>
            {ph && ph.i >= 0 && ph.left !== null && <button type="button" className="btn" onClick={skipSeg}>Skip ›</button>}
            <button type="button" className="btn orange grow" onClick={() => openFinish(true)}>Finish</button>
          </div>
          <button type="button" className="btn sm danger" onClick={() => { saveLive(null); keepAwake(false); }}>Discard</button>
        </section>
      ) : rp && ps && sess ? (
        <section className="card col" style={{ borderColor: '#5A3A28', background: '#1E1611', gap: 10 }}>
          {ps.finished ? <>
            <div className="label" style={{ color: C.lime }}>Plan complete</div>
            <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>You finished {rp.name}</div>
            {rp.next && <button type="button" className="btn orange lg" onClick={() => choosePlan(rp.next!)}>Start {runPlan(rp.next)?.name}</button>}
            <button type="button" className="btn" onClick={() => setPlansOpen(true)}>Choose another plan</button>
          </> : <>
            <div className="label" style={{ color: C.orange }}>Week {ps.weekNo}{ps.block ? ` · block ${ps.block + 1}` : ''} · session {day + 1} of {ps.sessions.filter((x) => !x.opt).length}{sess.opt ? ' · optional' : ''}</div>
            {(ps.repeated || ps.restarted) && pick === null && <div className="warnbox">{ps.repeated ? 'You marked a session as too much, so this week repeats. That\'s normal and how these plans are meant to work.' : 'It\'s been more than 9 days, so this week starts over to ease you back in.'}</div>}
            <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>{sess.title}</div>
            <div className="small muted" style={{ lineHeight: 1.4 }}>{summary(sess)}. {segHint((sess.segs.find((x) => !['warm', 'cool', 'walk', 'recover'].includes(x.k)) || sess.segs[0]).k, hr)}.</div>
            <div className="chips">{MODES.slice(0, 7).map((m) => <button key={m} type="button" className={'chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{m}</button>)}</div>
            <button type="button" className="btn orange lg" onClick={startPlan}><I d={Icon.play} size={14} fill="#0B0C0E" />Start guided session</button>
            <button type="button" className="btn sm" onClick={() => openFinish(false)}>Log it without the timer</button>
            <div className="col" style={{ gap: 0, marginTop: 4 }}>
              <span className="label" style={{ fontSize: 11 }}>This week</span>
              {ps.sessions.map((x, i) => { const d = ps.done.has(i); return (
                <button key={i} type="button" className="listrow" onClick={() => setPick(i)} aria-pressed={i === day} style={{ borderTopColor: '#3A2A20' }}>
                  <span style={{ width: 22, height: 22, borderRadius: 11, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: d ? C.orange : 'transparent', border: d ? 0 : `2px solid ${i === day ? C.orange : '#5A3A28'}` }}>{d && <I d={Icon.check} size={14} color="#0B0C0E" w={3} />}</span>
                  <div className="grow"><div className="small" style={{ fontWeight: i === day ? 700 : 500 }}>{x.title}</div><div className="xs muted">{x.opt ? 'Optional · ' : ''}{x.segs.some((y) => y.s === 0) ? 'open-ended' : `${segMinutes(x.segs)} min`}</div></div>
                </button>); })}
            </div>
          </>}
        </section>
      ) : (
        <section className="card col" style={{ borderColor: '#5A3A28', background: '#1E1611', gap: 12 }}>
          <div className="label" style={{ color: C.orange }}>Next session</div>
          <div className="seg"><button type="button" className={kind === 'z2' ? 'on' : ''} onClick={() => setKind('z2')}>Zone 2</button><button type="button" className={kind === 'intervals' ? 'on' : ''} onClick={() => setKind('intervals')}>Intervals</button></div>
          <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>{kind === 'z2' ? `${p.nextMinutes || 30} min, steady and easy` : '4 × 4 min hard, 3 min easy'}</div>
          <div className="small muted" style={{ lineHeight: 1.4 }}>{kind === 'z2' ? (p.z2Hr ? `Keep heart rate ${p.z2Hr[0]}–${p.z2Hr[1]} bpm (60–70% of max). ` : 'Conversational pace: you can speak in full sentences. ') + 'Most of your cardio should feel like this.' : `Norwegian 4×4: ${p.hardHr ? `${p.hardHr[0]}–${p.hardHr[1]} bpm (85–95% of max)` : 'hard enough that you can only say a few words'} on each hard bout. About 38 minutes with warm-up and cool-down.`}</div>
          <div className="chips">{MODES.slice(0, 7).map((m) => <button key={m} type="button" className={'chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{m}</button>)}</div>
          <button type="button" className="btn orange lg" onClick={startBase}><I d={Icon.play} size={14} fill="#0B0C0E" />Start session</button>
        </section>
      )}

      <section className="card col">
        <div className="between"><div><div className="label">Plan</div><div className="b" style={{ fontSize: 17, marginTop: 2 }}>{planName}</div><div className="xs muted">{rp ? rp.perWeek : 'Zone 2 minutes grow ~10% a week + weekly 4×4'}</div></div><button type="button" className="btn sm white" onClick={() => setPlansOpen(true)}>Change</button></div>
        {rp && <><button type="button" className="xs" style={{ background: 'none', border: 0, padding: 0, color: C.orange, textAlign: 'left' }} onClick={() => setWhy(!why)}>{why ? 'Hide' : 'How this plan works'}</button>
          {why && <p className="note" style={{ margin: 0 }}>{rp.why}</p>}</>}
      </section>

      {!rp && <section className="card col">
        <span className="b">This week</span>
        <div><div className="between small" style={{ marginBottom: 6 }}><span>Easy Zone 2</span><span className="num"><b>{p.z2Done}</b> / {p.z2Target} min</span></div><Bar v={p.z2Done / p.z2Target} color={C.orange} track={C.orangeT} h={10} /></div>
        {p.intervalTarget > 0 && <div><div className="between small" style={{ marginBottom: 6 }}><span>Hard intervals</span><span className="num"><b>{p.intervalsDone}</b> / {p.intervalTarget}</span></div><Bar v={p.intervalsDone / p.intervalTarget} color={C.orange} track={C.orangeT} h={10} /></div>}
        <div className="xs muted" style={{ lineHeight: 1.45 }}>Weekly Zone 2 minutes start at {st.cardio.startMinutes} and grow about 10% a week up to {st.cardio.capMinutes}; one interval session a week starts in week 3. Mostly easy, a little hard.</div>
      </section>}
      <section className="card col">
        <span className="b">Log other cardio</span>
        <div className="grid3">
          <label className="col" style={{ gap: 4 }}><span className="xs muted">Minutes</span><input className="input" inputMode="numeric" value={manual.minutes} onChange={(e) => setManual({ ...manual, minutes: e.target.value })} /></label>
          <label className="col" style={{ gap: 4 }}><span className="xs muted">Avg HR</span><input className="input" inputMode="numeric" placeholder="opt." value={manual.hr} onChange={(e) => setManual({ ...manual, hr: e.target.value })} /></label>
          <label className="col" style={{ gap: 4 }}><span className="xs muted">Date</span><input className="input" type="date" max={today()} value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })} style={{ padding: '0 6px' }} /></label>
        </div>
        <Chips value={manual.kind} onChange={(v) => setManual({ ...manual, kind: v })} options={[['z2', 'Zone 2'], ['intervals', 'Intervals'], ['other', 'Other']]} />
        <button type="button" className="btn white" onClick={logManual}>Log {mode.toLowerCase()}</button>
      </section>
      <section className="card col">
        <span className="b">Plan settings</span>
        {!rp && <>
          <div className="between"><span className="small">Starting Zone 2 / week</span><Stepper value={st.cardio.startMinutes} step={15} min={30} max={300} onChange={(v) => setSettings({ cardio: { ...st.cardio, startMinutes: v } })} label="minutes" fmt={(v) => `${v}m`} /></div>
          <div className="between"><span className="small">Cardio-day minimum</span><Stepper value={st.cardio.dailyTarget} step={5} min={5} max={120} onChange={(v) => setSettings({ cardio: { ...st.cardio, dailyTarget: v } })} label="minutes" fmt={(v) => `${v}m`} /></div>
        </>}
        <label className="between"><span className="small">Max heart rate {hr && !st.cardio.maxHr ? `(est. ${hr})` : ''}</span><input className="input num" style={{ width: 90 }} inputMode="numeric" placeholder={hr ? String(hr) : 'bpm'} value={st.cardio.maxHr || ''} onChange={(e) => setSettings({ cardio: { ...st.cardio, maxHr: +e.target.value || null } })} /></label>
        <button type="button" className="btn sm" onClick={() => setSettings({ cardio: { ...st.cardio, planStart: today() } })}>{rp ? 'Restart this plan from week 1' : 'Restart plan from this week'}</button>
      </section>
      {recent.length > 0 && <section className="col" style={{ gap: 0 }}><span className="label" style={{ marginBottom: 4 }}>Recent</span>
        {recent.map((c) => <div key={c.id} className="listrow" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="grow" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', color: 'inherit', minWidth: 0 }} aria-expanded={openRev === c.id} onClick={() => c.review && setOpenRev(openRev === c.id ? null : c.id)}>
            <div className="small">{c.title || `${c.mode} · ${c.kind === 'z2' ? 'Zone 2' : c.kind === 'intervals' ? 'Intervals' : 'Other'}`}{c.review && <span className="xs b" style={{ color: VERDICT[c.review.verdict][1], marginLeft: 6 }}>{VERDICT[c.review.verdict][0]}</span>}</div>
            <div className="xs muted">{fmtDate(c.date)} · {c.mode}{c.dist ? ` · ${(st.dist === 'km' ? c.dist : c.dist / 1.609344).toFixed(2)} ${st.dist}` : ''}{c.pace ? ` · ${fmtPace(c.pace)}` : ''}{c.avgHr ? ` · ${c.avgHr} bpm` : ''}{c.kcal ? ` · ${c.kcal} cal` : ''}{c.feel && !c.review ? ` · ${{ easy: 'felt easy', ok: 'about right', hard: 'too much' }[c.feel]}` : ''}</div>
          </button>
          <span className="small b">{c.minutes} min</span><button type="button" className="btn sm" aria-label="Delete" onClick={() => remove('cardio', c.id)}><I d={Icon.trash} size={14} /></button>
          {openRev === c.id && c.review && <ReviewBody r={c.review} />}
        </div>)}
      </section>}

      <Sheet open={plansOpen} onClose={() => setPlansOpen(false)} label="Choose a cardio plan">
        <div className="b">Choose a plan</div>
        <div className="xs muted" style={{ lineHeight: 1.45 }}>Switching starts the new plan at week 1. Your cardio history stays.</div>
        {[{ id: 'base', name: 'Aerobic base (Zone 2)', perWeek: 'Weekly Zone 2 minutes + one 4×4', blurb: 'Zone 2 minutes that grow about 10% a week, plus a weekly interval session. Any machine.' }, ...RUN_PLANS].map((x) => {
          const on = st.cardio.plan === x.id;
          return <button key={x.id} type="button" className="card col" style={{ gap: 4, textAlign: 'left', borderColor: on ? C.orange : undefined }} onClick={() => (on ? setPlansOpen(false) : choosePlan(x.id))}>
            <div className="between"><span className="b">{x.name}</span>{on && <span className="xs b" style={{ color: C.orange }}>CURRENT</span>}</div>
            <span className="xs muted">{'weeks' in x ? `${(x as any).loop ? `${(x as any).weeks}-week blocks` : `${(x as any).weeks} weeks`} · ` : ''}{x.perWeek}</span>
            <span className="small" style={{ color: '#C9CDD4', lineHeight: 1.4 }}>{x.blurb}</span>
          </button>;
        })}
      </Sheet>
      <Sheet open={!!shotRes} onClose={() => setShotRes(null)} label="Workout review">
        {shotRes && (() => {
          const { shot, review } = shotRes;
          const d = shot.date && shot.date <= today() ? shot.date : today();
          const stat = (l: string, v?: string) => v ? <div className="col" style={{ gap: 2 }}><span className="xs muted">{l}</span><span className="b num" style={{ fontSize: 18 }}>{v}</span></div> : null;
          const opts: [string, string][] = [...sameDay(d).map((c) => [c.id, `Update: ${c.title || c.mode} · ${c.minutes} min`] as [string, string]), ...(rp && ps && !ps.finished && sess && d === today() ? [['plan', `Plan: ${sess.title}`] as [string, string]] : []), ['new', 'New session']];
          const planLinked = shotRes.attach === 'plan' || !!list('cardio').find((c) => c.id === shotRes.attach)?.plan;
          return <>
            <div className="between"><div className="b">{shot.type || 'Workout'}</div><span className="xs muted">{fmtDate(d)}</span></div>
            <div className="grid3" style={{ rowGap: 12 }}>
              {stat('Time', shot.minutes ? fmtMin(Math.round(shot.minutes * 60)) : undefined)}
              {stat('Distance', shot.distMi ? `${(st.dist === 'km' ? shot.distMi * 1.609344 : shot.distMi).toFixed(2)} ${st.dist}` : undefined)}
              {stat('Pace', shot.paceSecMi ? fmtPace(shot.paceSecMi) : undefined)}
              {stat('Avg HR', shot.avgHr ? `${Math.round(shot.avgHr)}` : undefined)}
              {stat('Max HR', shot.maxHr ? `${Math.round(shot.maxHr)}` : undefined)}
              {stat('Calories', shot.activeKcal || shot.totalKcal ? `${Math.round(shot.activeKcal || shot.totalKcal!)}` : undefined)}
            </div>
            <ReviewBody r={review} />
            {!shot.avgHr && <div className="xs muted" style={{ lineHeight: 1.45 }}>No heart rate in this screenshot. For a better call, also add the workout's heart-rate page: Fitness app → the workout → scroll to Heart Rate.</div>}
            {!maxHr() && <div className="xs" style={{ color: C.amber, lineHeight: 1.45 }}>Add your birth year (Settings) or max heart rate (below) so heart rate can be checked against your zones.</div>}
            <span className="small">Save to</span>
            <div className="chips">{opts.map(([k, l]) => <button key={k} type="button" className={'chip' + (shotRes.attach === k ? ' on' : '')} onClick={() => setShotRes({ ...shotRes, attach: k, feel: k === 'plan' || list('cardio').find((c) => c.id === k)?.plan ? shotRes.feel || ({ more: 'easy', right: 'ok', hard: 'hard' } as const)[review.verdict] : null })}>{l}</button>)}</div>
            {planLinked && <>
              <span className="small">How did it feel?</span>
              <div className="effort-btns">{([['easy', 'Easier than expected', 'easy'], ['ok', 'About right', 'medium'], ['hard', 'Too much', 'hard']] as [Feel, string, string][]).map(([k, l, cls]) => (
                <button key={k} type="button" className={'effort-btn ' + cls + (shotRes.feel === k ? ' on' : '')} style={{ height: 52, padding: '0 6px' }} onClick={() => setShotRes({ ...shotRes, feel: k })}><b style={{ fontSize: 13 }}>{l}</b></button>))}</div>
              <div className="xs muted">Pre-filled from the review. "Too much" repeats this week of the plan.</div>
            </>}
            <button type="button" className="btn orange lg" onClick={saveShot}>Save</button>
          </>;
        })()}
      </Sheet>
      <Sheet open={!!fin} onClose={() => setFin(null)} label="Log session">
        {fin && <>
          <div className="b">{fin.fromTimer ? live?.title || 'Log session' : sess?.title || 'Log session'}</div>
          <div className="grid2">
            <label className="col" style={{ gap: 4 }}><span className="xs muted">Minutes</span><input className="input num" inputMode="numeric" value={fin.minutes} onChange={(e) => setFin({ ...fin, minutes: e.target.value })} /></label>
            <label className="col" style={{ gap: 4 }}><span className="xs muted">Distance ({st.dist}, optional)</span><input className="input num" inputMode="decimal" value={fin.dist} onChange={(e) => DIST_RE.test(e.target.value) && setFin({ ...fin, dist: e.target.value })} /></label>
          </div>
          {((fin.fromTimer && live?.plan) || (!fin.fromTimer && rp)) && <>
            <span className="small">How did it go?</span>
            <div className="effort-btns">{([['easy', 'Easier than expected', 'easy'], ['ok', 'About right', 'medium'], ['hard', 'Too much', 'hard']] as [Feel, string, string][]).map(([k, l, cls]) => (
              <button key={k} type="button" className={'effort-btn ' + cls + (fin.feel === k ? ' on' : '')} style={{ height: 52, padding: '0 6px' }} onClick={() => setFin({ ...fin, feel: k })}><b style={{ fontSize: 13 }}>{l}</b></button>))}</div>
            <div className="xs muted" style={{ lineHeight: 1.45 }}>"Too much" means you couldn't finish it as written or it left you wrecked. The plan then repeats this week instead of moving on. Hard intervals are meant to feel hard.</div>
          </>}
          <button type="button" className="btn orange lg" onClick={saveFinish}>Save</button>
        </>}
      </Sheet>
    </div>
  );
}

const VERDICT_C: Record<Review['verdict'], [string, string]> = { more: ['Could have done more', C.amber], right: ['About right', C.lime], hard: ['Pushed too hard', C.red] };
function ReviewBody({ r }: { r: Review }) {
  const [label, color] = VERDICT_C[r.verdict];
  return (
    <div className="col" style={{ gap: 6, width: '100%', padding: '10px 12px', borderRadius: 14, background: 'var(--card2)', border: `1px solid ${color}55` }}>
      <span className="xs b" style={{ color, letterSpacing: '.06em', textTransform: 'uppercase' }}>{label}</span>
      <div className="small b" style={{ lineHeight: 1.35 }}>{r.headline}</div>
      {r.points.map((x, i) => <div key={i} className="xs" style={{ color: '#C9CDD4', lineHeight: 1.45 }}>• {x}</div>)}
      {r.next && <div className="xs" style={{ lineHeight: 1.45 }}><b>Next time:</b> {r.next}</div>}
      {r.target && <div className="xs" style={{ lineHeight: 1.45 }}><b>On track:</b> {r.target}</div>}
    </div>
  );
}
