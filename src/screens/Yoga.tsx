import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, uid, today, list, getDB, remove } from '../lib/store';
import { FLOWS, flowSeconds, flowSteps, TESTS, PREP } from '../data/yoga';
import { exById, muscleLabel } from '../lib/exercises';
import { yogaSuggestion } from '../lib/daily';
import { I, Icon, Back, Sheet, fmtMin, toast, C, fmtDate, ListRow } from '../components/ui';
import { keepAwake, unlockAudio, countdownCue, chime, goTone, doneTone, say, spokenTime } from '../lib/sound';
import { BigPicture, ImageSheet } from '../components/thumb';
import { exKey, builtinUrls, userImage } from '../lib/images';
import { LogActivitySheet, markYogaDone } from '../components/logActivity';
import { yogaMinutes } from '../lib/daily';

export default function Yoga() {
  const nav = useNav();
  const db = useDB();
  const ys = yogaSuggestion();
  const [testOpen, setTestOpen] = useState<string | null>(null);
  const [l, setL] = useState(''); const [r, setR] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const doneToday = yogaMinutes(today());
  const sessions = list('yoga').sort((a, b) => b.u - a.u).slice(0, 5);
  const tests = list('tests');
  const latest = (id: string) => tests.filter((t) => t.test === id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const sugg = ys.flow || FLOWS[0];
  const saveTest = () => {
    const t = TESTS.find((x) => x.id === testOpen)!;
    const lv = parseFloat(l), rv = parseFloat(r);
    if (t.sides ? isNaN(lv) && isNaN(rv) : isNaN(lv)) return;
    put('tests', { id: uid('t'), u: 0, date: today(), test: t.id, ...(t.sides ? { left: isNaN(lv) ? undefined : lv, right: isNaN(rv) ? undefined : rv } : { value: lv }) });
    setTestOpen(null); setL(''); setR(''); toast('Test saved');
  };
  return (
    <div className="screen fadein">
      <div><h1 className="h1">Yoga &amp; mobility</h1><div className="sub" style={{ marginTop: 2 }}>Flexibility, balance and recovery days</div></div>
      <section className="card pill-violet col">
        <div className="label" style={{ color: '#C9B8FF' }}>{ys.high.length ? 'Suggested · recovery day' : 'Suggested'}</div>
        <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>{sugg.name} · {Math.round(flowSeconds(sugg) / 60)} min</div>
        <div className="small" style={{ color: '#B7B0CF', lineHeight: 1.4 }}>{ys.high.length ? `${ys.high.slice(0, 3).map(([m, v]) => `${muscleLabel(m)} ${v}%`).join(', ')} strain. This low-effort session can replace today's lift or cardio without adding strain.` : "Fills your Mobility ring at 5 minutes, and counts as the day's session at 15 minutes or more."}</div>
        <div className="chips">{sugg.tags.map((t) => <span key={t} className="tag" style={{ background: '#2A2340', color: '#E4DEFA' }}>{t}</span>)}</div>
        <button type="button" className="btn violet lg" onClick={() => nav.go('yogaPlayer', { flowId: sugg.id })}>Start flow</button>
      </section>
      <section className="card col" style={{ gap: 8 }}>
        <div><div className="b">Did yoga somewhere else?</div><div className="xs muted" style={{ lineHeight: 1.4 }}>Apple Fitness+, a class, your own stretching. {doneToday ? `${doneToday} min logged today.` : 'Log it, or just mark today done.'}</div></div>
        <div className="grid2">
          <button type="button" className="btn" disabled={list('yoga').some((y) => y.date === today() && y.flowId === 'manual' && y.name.endsWith('marked done'))} onClick={() => markYogaDone()}>Mark today done</button>
          <button type="button" className="btn white" onClick={() => setLogOpen(true)}>Log my own session</button>
        </div>
      </section>
      <LogActivitySheet open={logOpen} onClose={() => setLogOpen(false)} initial="yoga" />
      <section className="col" style={{ gap: 0 }}>
        <span className="label" style={{ marginBottom: 4 }}>All flows</span>
        {FLOWS.map((f) => <ListRow key={f.id} title={f.name} sub={f.tags.join(' · ')} value={`${Math.round(flowSeconds(f) / 60)} min`} onClick={() => nav.go('yogaPlayer', { flowId: f.id })} />)}
        <ListRow title="Pose & stretch library" sub="All yoga poses and stretches with how-tos" onClick={() => nav.go('library', {})} />
      </section>
      <section className="card tight">
        <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Mobility &amp; balance tests</span><span className="xs muted">Retest monthly</span></div>
        {TESTS.map((t) => {
          const h = latest(t.id); const last = h[0], prev = h[1];
          const val = (x: any) => (t.sides ? `L ${x.left ?? '—'} · R ${x.right ?? '—'}` : `${x.value}`) + ` ${t.unit}`;
          const delta = last && prev ? (t.sides ? ((last.left || 0) + (last.right || 0)) / 2 - ((prev.left || 0) + (prev.right || 0)) / 2 : (last.value || 0) - (prev.value || 0)) : null;
          const asym = last && t.sides && last.left !== undefined && last.right !== undefined && Math.abs(last.left - last.right) / Math.max(1, Math.max(last.left, last.right)) > 0.15;
          return <ListRow key={t.id} title={t.name} sub={last ? <span style={{ color: asym ? C.amber : delta && delta > 0 ? C.green : undefined }}>{asym ? 'Sides differ by more than 15%' : delta !== null ? `${delta >= 0 ? '↑' : '↓'} ${Math.abs(Math.round(delta * 10) / 10)} ${t.unit} since ${fmtDate(prev!.date, { month: 'short', day: 'numeric' })}` : `Tested ${fmtDate(last.date, { month: 'short', day: 'numeric' })}`}</span> : 'Not tested yet'}
            value={last ? val(last) : ''} onClick={() => setTestOpen(t.id)} />;
        })}
      </section>
      {sessions.length > 0 && <section className="col" style={{ gap: 0 }}><span className="label">Recent sessions</span>{sessions.map((s) => <div key={s.id} className="listrow"><div className="grow"><div>{s.name}</div><div className="xs muted">{fmtDate(s.date)}{s.elsewhere ? ' · logged' : ''}</div></div><span className="small b">{s.minutes} min</span><button type="button" className="btn sm" aria-label={`Delete ${s.name}`} onClick={() => remove('yoga', s.id)}><I d={Icon.trash} size={14} /></button></div>)}</section>}
      <Sheet open={!!testOpen} onClose={() => setTestOpen(null)} label="Log a test">
        {testOpen && (() => { const t = TESTS.find((x) => x.id === testOpen)!; return <>
          <div className="b">{t.name}</div><div className="note">{t.how}</div>
          {t.sides ? <div className="grid2"><label className="col"><span className="label">Left ({t.unit})</span><input className="input" inputMode="decimal" value={l} onChange={(e) => setL(e.target.value)} /></label>
            <label className="col"><span className="label">Right ({t.unit})</span><input className="input" inputMode="decimal" value={r} onChange={(e) => setR(e.target.value)} /></label></div>
            : <label className="col"><span className="label">Result ({t.unit})</span><input className="input" inputMode="decimal" value={l} onChange={(e) => setL(e.target.value)} /></label>}
          <button type="button" className="btn primary lg" onClick={saveTest}>Save</button>
        </>; })()}
      </Sheet>
    </div>
  );
}

export function YogaPlayer({ flowId }: { flowId: string }) {
  const nav = useNav();
  const db = useDB();
  const flow = FLOWS.find((f) => f.id === flowId) || FLOWS[0];
  const steps = useMemo(() => flowSteps(flow), [flow, db.settings.yogaHold, db.settings.yogaRepeat]);
  const [t, setT] = useState({ i: 0, left: steps[0].sec, prep: PREP });
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [pic, setPic] = useState(false);
  const started = useRef(false);
  const activeSec = useRef(0);
  const cur = useRef(t); cur.current = t;

  // "Next: pigeon, left side. 45 seconds." / "Switch sides." / "Last one: …"
  const announce = (k: number) => {
    const s = steps[k], prev = steps[k - 1], e = exById(s.id);
    if (prev && prev.id === s.id && prev.round === s.round && s.side) { say('Switch sides.'); return; }
    const lead = k === 0 ? '' : k === steps.length - 1 ? 'Last one: ' : 'Next: ';
    say(`${lead}${e?.n || 'next pose'}${s.side ? ', ' + s.side.toLowerCase() : ''}${s.rounds > 1 && s.round === 2 ? ', second round' : ''}. ${spokenTime(s.sec)}.`);
  };
  useEffect(() => { keepAwake(true); return () => { keepAwake(false); }; }, []);
  useEffect(() => {
    if (!running || finished) return;
    const h = setInterval(() => {
      activeSec.current += 1;
      const s = cur.current;
      if (s.prep > 0) { const p = s.prep - 1; if (p === 0) goTone(); setT({ ...s, prep: p }); return; }
      const left = s.left - 1;
      if (left > 0) { countdownCue(left); setT({ ...s, left }); return; }
      if (s.i + 1 >= steps.length) { doneTone(); say('All done. Nice work.'); setT({ ...s, left: 0 }); setFinished(true); setRunning(false); return; }
      if (getDB().settings.beepEnd) chime();
      const n = s.i + 1;
      setT({ i: n, left: steps[n].sec, prep: PREP });
      setTimeout(() => announce(n), 650);
    }, 1000);
    return () => clearInterval(h);
  }, [running, finished, steps]);

  const step = steps[t.i]; const ex = exById(step.id); const nextStep = steps[t.i + 1]; const nextEx = nextStep ? exById(nextStep.id) : null;
  const total = flowSeconds(flow);
  const log = () => {
    const minutes = Math.max(1, Math.round(activeSec.current / 60)) || Math.round(total / 60);
    put('yoga', { id: uid('y'), u: 0, date: today(), flowId: flow.id, name: flow.name, minutes });
    toast(`Logged ${minutes} min · +40 XP`); nav.back();
  };
  const goto = (k: number) => { if (k < 0 || k >= steps.length) return; setT({ i: k, left: steps[k].sec, prep: running ? PREP : 0 }); if (running) announce(k); };
  const toggle = () => {
    unlockAudio();
    if (!started.current) { started.current = true; announce(t.i); }
    setRunning(!running);
  };
  const circ = 2 * Math.PI * 110;
  const frac = t.prep ? 1 : Math.min(1, t.left / Math.max(step.sec, t.left));
  return (
    <div className="screen notab">
      <div className="between"><Back onClick={nav.back} label="Yoga" /><span className="small muted">{t.i + 1} / {steps.length} · ~{Math.round(total / 60)} min</span></div>
      <div className="label" style={{ color: '#C9B8FF' }}>{flow.name}</div>
      {finished ? (
        <div className="col" style={{ alignItems: 'center', textAlign: 'center', marginTop: 40 }}>
          <div className="display" style={{ fontSize: 28, fontWeight: 600 }}>Nice work</div>
          <div className="sub">{Math.max(1, Math.round(activeSec.current / 60))} minutes</div>
          <button type="button" className="btn violet lg" onClick={log}>Save session</button>
        </div>
      ) : <>
        <div style={{ position: 'relative', width: 220, height: 220, margin: '4px auto 0' }}>
          <svg width="220" height="220" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="110" fill="none" stroke="#2A2340" strokeWidth="12" />
            <circle cx="120" cy="120" r="110" fill="none" stroke={t.prep ? '#5A4E80' : C.violet} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${circ * frac} ${circ}`} transform="rotate(-90 120 120)" /></svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }} role="timer" aria-label="Pose timer">
            <div className="display num" style={{ fontSize: 52, fontWeight: 600 }}>{t.prep && started.current ? t.prep : fmtMin(t.left)}</div>
            <div className="small muted">{!started.current ? 'Tap Start' : t.prep ? 'Get into position' : step.side || 'Hold'}</div>
          </div>
        </div>
        <div style={{ textAlign: 'center' }}><div className="display" style={{ fontSize: 26, fontWeight: 600 }}>{ex?.n}</div>
          <div className="small" style={{ color: '#C9B8FF' }}>{[step.side, step.rounds > 1 ? `round ${step.round} of 2` : '', `${step.sec} s hold`].filter(Boolean).join(' · ')}</div></div>
        {ex && <BigPicture k={exKey(ex.id)} builtins={builtinUrls(ex.id)} height={170} onEdit={() => setPic(true)} />}
        <p className="note" style={{ margin: 0, textAlign: 'center' }}>{ex?.i}</p>
        <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
          <button type="button" className="btn" onClick={() => goto(t.i - 1)} disabled={t.i === 0}>‹ Back</button>
          <button type="button" className="btn violet" style={{ minWidth: 110 }} onClick={toggle}>{running ? 'Pause' : started.current ? 'Resume' : 'Start'}</button>
          <button type="button" className="btn" aria-label="Add 15 seconds" disabled={!!t.prep} onClick={() => setT({ ...t, left: t.left + 15 })}>+15</button>
          <button type="button" className="btn" onClick={() => (t.i + 1 < steps.length ? goto(t.i + 1) : setFinished(true))}>Skip ›</button>
        </div>
        {nextEx && <div className="card between"><span className="small muted">Next</span><span className="small b">{nextEx.n}{nextStep.side ? ` · ${nextStep.side.split(' ')[0]}` : ''}</span></div>}
        {ex && <button type="button" className="btn sm" style={{ alignSelf: 'center' }} onClick={() => setPic(true)}><I d={Icon.camera} size={14} />{userImage(exKey(ex.id)) || builtinUrls(ex.id).length ? 'Change picture' : 'Add a picture of this pose'}</button>}
        <button type="button" className="btn" onClick={() => setFinished(true)}>End &amp; save</button>
        {ex && <ImageSheet open={pic} onClose={() => setPic(false)} k={exKey(ex.id)} name={ex.n} kind="stretch" builtins={builtinUrls(ex.id)} />}
      </>}
    </div>
  );
}
