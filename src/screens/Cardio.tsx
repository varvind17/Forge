import React, { useEffect, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, remove, uid, today, list, setSettings } from '../lib/store';
import { cardioPlan, maxHr } from '../lib/daily';
import { Back, I, Icon, Bar, fmtMin, toast, C, fmtDate, Chips, Stepper } from '../components/ui';
import { beep, keepAwake, unlockAudio } from '../lib/sound';

const MODES = ['Walk', 'Incline walk', 'Bike', 'Run', 'Row', 'Elliptical', 'Stairs', 'Swim', 'Other'];
const INTERVALS = [{ n: 'Warm-up', s: 300 }, ...[1, 2, 3, 4].flatMap((k) => [{ n: `Hard ${k} of 4`, s: 240, hard: true }, ...(k < 4 ? [{ n: 'Easy', s: 180 }] : [])]), { n: 'Cool-down', s: 300 }];
type Live = { startedAt: number; kind: 'z2' | 'intervals'; mode: string; pausedMs: number; pausedAt?: number };

export default function CardioScreen() {
  const nav = useNav();
  const db = useDB();
  const st = db.settings;
  const p = cardioPlan();
  const hr = maxHr();
  const [mode, setMode] = useState('Incline walk');
  const [kind, setKind] = useState<'z2' | 'intervals'>(p.nextKind as any);
  const [live, setLive] = useState<Live | null>(() => { try { return JSON.parse(localStorage.getItem('forge.cardio') || 'null'); } catch { return null; } });
  const [, tick] = useState(0);
  const [manual, setManual] = useState({ minutes: '', hr: '', kind: 'z2' as 'z2' | 'intervals' | 'other', date: today() });
  const [lastPhase, setLastPhase] = useState(-1);
  const saveLive = (l: Live | null) => { setLive(l); try { localStorage.setItem('forge.cardio', JSON.stringify(l)); } catch {} };
  useEffect(() => { if (!live) return; keepAwake(true); const t = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(t); }, [!!live]);
  const elapsed = live ? Math.floor(((live.pausedAt || Date.now()) - live.startedAt - live.pausedMs) / 1000) : 0;
  // interval phase
  let phase = -1, phaseLeft = 0;
  if (live?.kind === 'intervals') { let acc = 0; for (let i = 0; i < INTERVALS.length; i++) { if (elapsed < acc + INTERVALS[i].s) { phase = i; phaseLeft = acc + INTERVALS[i].s - elapsed; break; } acc += INTERVALS[i].s; } }
  useEffect(() => {
    if (live?.kind !== 'intervals' || live.pausedAt) return;
    if (phaseLeft <= 3 && phaseLeft > 0) beep(660, 0.1);
    if (phase !== lastPhase && lastPhase !== -1) beep(990, 0.4);
    setLastPhase(phase);
  }, [elapsed]);
  const start = () => { unlockAudio(); saveLive({ startedAt: Date.now(), kind, mode, pausedMs: 0 }); };
  const pause = () => { if (!live) return; saveLive(live.pausedAt ? { ...live, pausedMs: live.pausedMs + (Date.now() - live.pausedAt), pausedAt: undefined } : { ...live, pausedAt: Date.now() }); };
  const finish = () => {
    if (!live) return;
    const minutes = Math.max(1, Math.round(elapsed / 60));
    put('cardio', { id: uid('c'), u: 0, date: today(), kind: live.kind, mode: live.mode, minutes });
    saveLive(null); keepAwake(false); toast(`Logged ${minutes} min · +50 XP`);
  };
  const logManual = () => {
    const m = parseInt(manual.minutes, 10); if (!(m > 0)) return;
    put('cardio', { id: uid('c'), u: 0, date: manual.date, kind: manual.kind, mode, minutes: m, avgHr: manual.hr ? +manual.hr : undefined });
    setManual({ ...manual, minutes: '', hr: '' }); toast('Logged');
  };
  const recent = list('cardio').sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <div><h1 className="h1">Cardio</h1><div className="sub">Aerobic base plan · week {p.week}</div></div>
      {live ? (
        <section className="card col" style={{ borderColor: '#5A3A28', background: '#1E1611', gap: 12 }}>
          <div className="label" style={{ color: C.orange }}>{live.kind === 'intervals' ? 'Intervals' : 'Zone 2'} · {live.mode}</div>
          {live.kind === 'intervals' && phase >= 0 ? <>
            <div className="display" style={{ fontSize: 26, fontWeight: 600, color: (INTERVALS[phase] as any).hard ? C.orange : 'var(--text)' }}>{INTERVALS[phase].n}</div>
            <div className="display num" style={{ fontSize: 56, fontWeight: 600, lineHeight: 1 }} role="timer">{fmtMin(phaseLeft)}</div>
            <div className="small muted">{(INTERVALS[phase] as any).hard ? `Hard: ${p.hardHr ? `${p.hardHr[0]}–${p.hardHr[1]} bpm, ` : ''}breathing heavy, short phrases only` : 'Easy: recover, keep moving'} · total {fmtMin(elapsed)}</div>
          </> : <>
            <div className="display num" style={{ fontSize: 56, fontWeight: 600, lineHeight: 1 }} role="timer">{fmtMin(elapsed)}</div>
            <div className="small muted">Target {p.nextMinutes || 30} min{p.z2Hr ? ` · keep HR ${p.z2Hr[0]}–${p.z2Hr[1]}` : ''} · you can still talk in full sentences</div>
            <Bar v={elapsed / 60 / (p.nextMinutes || 30)} color={C.orange} track={C.orangeT} />
          </>}
          {live.kind === 'intervals' && phase === -1 && <div className="b" style={{ color: C.lime }}>Session complete</div>}
          <div className="row"><button type="button" className="btn grow" onClick={pause}>{live.pausedAt ? 'Resume' : 'Pause'}</button><button type="button" className="btn orange grow" onClick={finish}>Finish &amp; log</button></div>
          <button type="button" className="btn sm danger" onClick={() => { saveLive(null); keepAwake(false); }}>Discard</button>
        </section>
      ) : (
        <section className="card col" style={{ borderColor: '#5A3A28', background: '#1E1611', gap: 12 }}>
          <div className="label" style={{ color: C.orange }}>Next session</div>
          <div className="seg"><button type="button" className={kind === 'z2' ? 'on' : ''} onClick={() => setKind('z2')}>Zone 2</button><button type="button" className={kind === 'intervals' ? 'on' : ''} onClick={() => setKind('intervals')}>Intervals</button></div>
          <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>{kind === 'z2' ? `${p.nextMinutes || 30} min, steady and easy` : '4 × 4 min hard, 3 min easy'}</div>
          <div className="small muted" style={{ lineHeight: 1.4 }}>{kind === 'z2' ? (p.z2Hr ? `Keep heart rate ${p.z2Hr[0]}–${p.z2Hr[1]} bpm (60–70% of max). ` : 'Conversational pace: you can speak in full sentences. ') + 'Most of your cardio should feel like this.' : `Norwegian 4×4: ${p.hardHr ? `${p.hardHr[0]}–${p.hardHr[1]} bpm (85–95% of max)` : 'hard enough that you can only say a few words'} on each hard bout. About 38 minutes with warm-up and cool-down.`}</div>
          <div className="chips">{MODES.slice(0, 7).map((m) => <button key={m} type="button" className={'chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{m}</button>)}</div>
          <button type="button" className="btn orange lg" onClick={start}><I d={Icon.play} size={14} fill="#0B0C0E" />Start session</button>
        </section>
      )}
      <section className="card col">
        <span className="b">This week</span>
        <div><div className="between small" style={{ marginBottom: 6 }}><span>Easy Zone 2</span><span className="num"><b>{p.z2Done}</b> / {p.z2Target} min</span></div><Bar v={p.z2Done / p.z2Target} color={C.orange} track={C.orangeT} h={10} /></div>
        {p.intervalTarget > 0 && <div><div className="between small" style={{ marginBottom: 6 }}><span>Hard intervals</span><span className="num"><b>{p.intervalsDone}</b> / {p.intervalTarget}</span></div><Bar v={p.intervalsDone / p.intervalTarget} color={C.orange} track={C.orangeT} h={10} /></div>}
        <div className="xs muted" style={{ lineHeight: 1.45 }}>Weekly Zone 2 minutes start at {st.cardio.startMinutes} and grow about 10% a week up to {st.cardio.capMinutes}; one interval session a week starts in week 3. Mostly easy, a little hard.</div>
      </section>
      <section className="card col">
        <span className="b">Log a session</span>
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
        <div className="between"><span className="small">Starting Zone 2 / week</span><Stepper value={st.cardio.startMinutes} step={15} min={30} max={300} onChange={(v) => setSettings({ cardio: { ...st.cardio, startMinutes: v } })} label="minutes" fmt={(v) => `${v}m`} /></div>
        <div className="between"><span className="small">Cardio-day minimum</span><Stepper value={st.cardio.dailyTarget} step={5} min={5} max={120} onChange={(v) => setSettings({ cardio: { ...st.cardio, dailyTarget: v } })} label="minutes" fmt={(v) => `${v}m`} /></div>
        <label className="between"><span className="small">Max heart rate {hr && !st.cardio.maxHr ? `(est. ${hr})` : ''}</span><input className="input num" style={{ width: 90 }} inputMode="numeric" placeholder={hr ? String(hr) : 'bpm'} value={st.cardio.maxHr || ''} onChange={(e) => setSettings({ cardio: { ...st.cardio, maxHr: +e.target.value || null } })} /></label>
        <button type="button" className="btn sm" onClick={() => setSettings({ cardio: { ...st.cardio, planStart: today() } })}>Restart plan from this week</button>
      </section>
      {recent.length > 0 && <section className="col" style={{ gap: 0 }}><span className="label" style={{ marginBottom: 4 }}>Recent</span>
        {recent.map((c) => <div key={c.id} className="listrow"><div className="grow"><div className="small">{c.mode} · {c.kind === 'z2' ? 'Zone 2' : c.kind === 'intervals' ? 'Intervals' : 'Other'}</div><div className="xs muted">{fmtDate(c.date)}{c.avgHr ? ` · ${c.avgHr} bpm` : ''}</div></div><span className="small b">{c.minutes} min</span><button type="button" className="btn sm" aria-label="Delete" onClick={() => remove('cardio', c.id)}><I d={Icon.trash} size={14} /></button></div>)}
      </section>}
    </div>
  );
}
