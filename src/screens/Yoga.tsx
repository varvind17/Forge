import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, uid, today, list } from '../lib/store';
import { FLOWS, flowSeconds, TESTS } from '../data/yoga';
import { exById, muscleLabel } from '../lib/exercises';
import { yogaSuggestion } from '../lib/daily';
import { I, Icon, Back, Sheet, fmtMin, toast, C, fmtDate, ListRow } from '../components/ui';
import { beep, keepAwake, unlockAudio } from '../lib/sound';

export default function Yoga() {
  const nav = useNav();
  const db = useDB();
  const ys = yogaSuggestion();
  const [testOpen, setTestOpen] = useState<string | null>(null);
  const [l, setL] = useState(''); const [r, setR] = useState('');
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
      {sessions.length > 0 && <section className="col" style={{ gap: 0 }}><span className="label">Recent sessions</span>{sessions.map((s) => <ListRow key={s.id} title={s.name} value={`${s.minutes} min`} sub={fmtDate(s.date)} />)}</section>}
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
  const flow = FLOWS.find((f) => f.id === flowId) || FLOWS[0];
  const steps = useMemo(() => flow.items.flatMap(([id, sec, sides]) => (sides ? [1, 2].map((k) => ({ id, sec, side: k === 1 ? 'Left side' : 'Right side' })) : [{ id, sec, side: '' }])), [flow]);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(steps[0].sec);
  const [running, setRunning] = useState(false);
  const [prep, setPrep] = useState(0);
  const startedAt = useRef<number | null>(null);
  const activeSec = useRef(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => { keepAwake(true); return () => { keepAwake(false); }; }, []);
  useEffect(() => {
    if (!running || finished) return;
    const t = setInterval(() => {
      activeSec.current += 1;
      if (prep > 0) { setPrep((p) => { if (p - 1 === 0) beep(880, 0.2); return p - 1; }); return; }
      setLeft((x) => {
        if (x - 1 <= 3 && x - 1 > 0) beep(660, 0.1);
        if (x - 1 <= 0) {
          if (i + 1 >= steps.length) { beep(990, 0.4); setFinished(true); setRunning(false); return 0; }
          beep(990, 0.25); setI(i + 1); setPrep(5); return steps[i + 1].sec;
        }
        return x - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, i, prep, finished]);

  const step = steps[i]; const ex = exById(step.id); const nextStep = steps[i + 1]; const nextEx = nextStep ? exById(nextStep.id) : null;
  const total = flowSeconds(flow);
  const log = () => {
    const minutes = Math.max(1, Math.round(activeSec.current / 60)) || Math.round(total / 60);
    put('yoga', { id: uid('y'), u: 0, date: today(), flowId: flow.id, name: flow.name, minutes });
    toast(`Logged ${minutes} min · +40 XP`); nav.back();
  };
  const goto = (k: number) => { if (k < 0 || k >= steps.length) return; setI(k); setLeft(steps[k].sec); setPrep(0); };
  const circ = 2 * Math.PI * 110;
  return (
    <div className="screen notab">
      <div className="between"><Back onClick={nav.back} label="Yoga" /><span className="small muted">{i + 1} / {steps.length}</span></div>
      <div className="label" style={{ color: '#C9B8FF' }}>{flow.name}</div>
      {finished ? (
        <div className="col" style={{ alignItems: 'center', textAlign: 'center', marginTop: 40 }}>
          <div className="display" style={{ fontSize: 28, fontWeight: 600 }}>Nice work</div>
          <div className="sub">{Math.round(activeSec.current / 60)} minutes</div>
          <button type="button" className="btn violet lg" onClick={log}>Save session</button>
        </div>
      ) : <>
        <div style={{ position: 'relative', width: 240, height: 240, margin: '8px auto 0' }}>
          <svg width="240" height="240" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="110" fill="none" stroke="#2A2340" strokeWidth="12" />
            <circle cx="120" cy="120" r="110" fill="none" stroke={C.violet} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${circ * (prep ? 1 : left / step.sec)} ${circ}`} transform="rotate(-90 120 120)" /></svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }} role="timer" aria-label="Pose timer">
            <div className="display num" style={{ fontSize: 52, fontWeight: 600 }}>{prep ? prep : fmtMin(left)}</div>
            <div className="small muted">{prep ? 'Get into position' : step.side || 'Hold'}</div>
          </div>
        </div>
        <div style={{ textAlign: 'center' }}><div className="display" style={{ fontSize: 26, fontWeight: 600 }}>{ex?.n}</div>{step.side && <div className="small" style={{ color: '#C9B8FF' }}>{step.side}</div>}</div>
        <p className="note" style={{ margin: 0, textAlign: 'center' }}>{ex?.i}</p>
        <div className="row" style={{ justifyContent: 'center', gap: 12 }}>
          <button type="button" className="btn" onClick={() => goto(i - 1)} disabled={i === 0}>‹ Back</button>
          <button type="button" className="btn violet" style={{ minWidth: 120 }} onClick={() => { unlockAudio(); if (!startedAt.current) startedAt.current = Date.now(); setRunning(!running); }}>{running ? 'Pause' : startedAt.current ? 'Resume' : 'Start'}</button>
          <button type="button" className="btn" onClick={() => (i + 1 < steps.length ? goto(i + 1) : setFinished(true))}>Skip ›</button>
        </div>
        {nextEx && <div className="card between"><span className="small muted">Next</span><span className="small b">{nextEx.n}{nextStep.side ? ` · ${nextStep.side.split(' ')[0]}` : ''}</span></div>}
        <button type="button" className="btn" onClick={() => setFinished(true)}>End &amp; save</button>
      </>}
    </div>
  );
}
