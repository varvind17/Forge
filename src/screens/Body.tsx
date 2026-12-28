import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, remove, today, list } from '../lib/store';
import { strain, overallStrain, setsByMuscle, weeklyTarget, strengthByMuscle, currentLevel, weightSeries, trendRate, phaseOf, phases, dateAdd, weekStart } from '../lib/analytics';
import { MUSCLES, FOCUS_GROUPS, muscleLabel } from '../lib/exercises';
import { Rings, Seg, wDisp, wIn, unitW, toast, C, fmtDate, Sheet } from '../components/ui';

const col = (p: number, th: number) => (p >= th ? '#FF7A45' : p >= 40 ? C.amber : '#4C9BFF');

export function BodyPanel() {
  const db = useDB();
  const st = db.settings;
  const lvl = currentLevel().level;
  const focus = st.focus.flatMap((f) => FOCUS_GROUPS[f] || []);
  const s = useMemo(() => strain(Date.now(), lvl, focus), [db.workouts, lvl]);
  const overall = overallStrain(s);
  const sets = setsByMuscle(weekStart(today()));
  const sets7 = setsByMuscle(dateAdd(today(), -6));
  const rows = MUSCLES.map((m) => ({ ...m, pct: s[m.id] || 0, sets: sets7[m.id] || 0, target: weeklyTarget(m.id, lvl, focus), focus: focus.includes(m.id) })).sort((a, b) => b.pct - a.pct);
  const str = strengthByMuscle(8);
  const highLegs = rows.filter((r) => r.pct >= st.strainThreshold);
  const msg = !highLegs.length ? 'Everything is ready to train' : highLegs.every((r) => ['quadriceps', 'hamstrings', 'glutes', 'lower back', 'calves', 'adductors', 'abductors'].includes(r.id)) ? 'Upper body ready, legs need a day' : highLegs.every((r) => !['quadriceps', 'hamstrings', 'glutes', 'lower back'].includes(r.id)) ? 'Legs ready, upper body needs a day' : 'Several muscles need recovery';
  return (
    <>
      <section className="card row" style={{ gap: 16 }}>
        <div style={{ position: 'relative', width: 88, height: 88 }}>
          <Rings size={88} rings={[{ r: 37, w: 9, color: col(overall, st.strainThreshold), track: '#26292F', v: overall / 100 }]} label={`Overall strain ${overall}%`} />
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}><span className="display b" style={{ fontSize: 22 }}>{overall}%</span><span style={{ fontSize: 10 }} className="muted">overall</span></div>
        </div>
        <div className="grow"><div className="b">{msg}</div><div className="small muted" style={{ marginTop: 4, lineHeight: 1.4 }}>{highLegs.length ? `${highLegs.map((r) => r.label).slice(0, 3).join(', ')} above ${st.strainThreshold}%. Yoga is suggested if you'd rather rest.` : 'No muscle group is above your threshold.'}</div></div>
      </section>
      <section className="card col" style={{ gap: 0 }}>
        <div className="between" style={{ marginBottom: 6 }}><span className="b">Muscle strain</span><span className="xs muted">sets last 7 days / weekly target</span></div>
        {rows.map((m) => (
          <div key={m.id} style={{ display: 'grid', gridTemplateColumns: '108px minmax(0,1fr) 40px 46px', gap: 10, alignItems: 'center', height: 38 }}>
            <span className="small" style={{ whiteSpace: 'nowrap' }}>{m.label}{m.focus && <span style={{ color: C.lime, fontSize: 10, fontWeight: 700 }}> FOCUS</span>}</span>
            <div className="bar" style={{ height: 10, background: '#23262C' }}><div style={{ width: `${m.pct}%`, background: col(m.pct, st.strainThreshold) }} /></div>
            <span className="small b num" style={{ textAlign: 'right' }}>{m.pct}%</span>
            <span className="xs muted num" style={{ textAlign: 'right' }}>{Math.round(m.sets)}/{m.target}</span>
          </div>
        ))}
        <div className="row xs muted" style={{ gap: 14, marginTop: 8 }}>
          <span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#4C9BFF' }} />Fresh &lt;40</span>
          <span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: C.amber }} />Working</span>
          <span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#FF7A45' }} />High {st.strainThreshold}+</span>
        </div>
      </section>
      <div className="infobox"><div className="b" style={{ marginBottom: 4, color: 'var(--text)' }}>How strain is calculated</div>Every completed set adds load to the muscles it works: full credit for the main mover, half for helpers. The load fades with a 48-hour half-life (72 hours for legs and low back). Strain is today's load compared with 60% of your weekly set target for that muscle, capped at 100%. Weekly targets scale with your level and are 40% higher for focus muscles.</div>
      <section className="card col" style={{ gap: 0 }}>
        <div className="between" style={{ marginBottom: 6 }}><span className="b">Strength by muscle</span><span className="xs muted">last 8 weeks</span></div>
        {str.length ? str.map((x) => (
          <div key={x.m} style={{ display: 'grid', gridTemplateColumns: '100px minmax(0,1fr) 48px', gap: 10, alignItems: 'center', height: 36 }}>
            <span className="small">{muscleLabel(x.m)}</span>
            <div className="bar" style={{ background: '#23262C' }}><div style={{ width: `${Math.max(4, Math.min(100, Math.abs(x.pct) * 8))}%`, background: x.pct > 0 ? C.lime : x.pct < 0 ? C.amber : '#5A5F68' }} /></div>
            <span className="small b" style={{ textAlign: 'right', color: x.pct > 0 ? C.lime : 'var(--muted)' }}>{x.pct > 0 ? '+' : ''}{x.pct}%</span>
          </div>
        )) : <div className="small muted">Shows once you have two weeks of lifting at the start and end of an 8-week window.</div>}
        <div className="xs muted" style={{ marginTop: 8 }}>From estimated 1-rep maxes (sets of 12 reps or fewer) of the lifts that train each muscle.</div>
      </section>
      <section className="card col" style={{ gap: 4 }}>
        <span className="b">Sets this week (since Monday)</span>
        <div className="chips" style={{ marginTop: 6 }}>{MUSCLES.filter((m) => sets[m.id]).map((m) => <span key={m.id} className="tag">{m.label} {Math.round(sets[m.id])}</span>)}{!Object.keys(sets).length && <span className="small muted">None yet.</span>}</div>
      </section>
    </>
  );
}

export default function Body() {
  const nav = useNav();
  return (
    <div className="screen fadein">
      <h1 className="h1">Body</h1>
      <Seg value="strain" options={[['strain', 'Strain & strength'], ['weight', 'Weight']]} onChange={(v) => v === 'weight' && nav.replace('weight')} />
      <BodyPanel />
    </div>
  );
}

export function WeightScreen() {
  const nav = useNav();
  const db = useDB();
  const series = useMemo(() => weightSeries(), [db.weights]);
  const [range, setRange] = useState(90);
  const [val, setVal] = useState('');
  const [date, setDate] = useState(today());
  const [edit, setEdit] = useState(false);
  const r = trendRate(series);
  const ph = phases(series);
  const last = series[series.length - 1];
  const shown = series.filter((p) => p.date >= dateAdd(today(), -range));
  const log = () => { const v = parseFloat(val); if (!(v > 0)) return; put('weights', { id: 'w' + date, u: 0, date, lb: wIn(v) }); setVal(''); toast('Saved'); };
  const W = 320, H = 170;
  const lo = shown.length ? Math.min(...shown.map((p) => Math.min(p.lb, p.trend))) - 1 : 0, hi = shown.length ? Math.max(...shown.map((p) => Math.max(p.lb, p.trend))) + 1 : 1;
  const t0 = shown.length ? new Date(shown[0].date).getTime() : 0, t1 = shown.length ? new Date(shown[shown.length - 1].date).getTime() : 1;
  const x = (d: string) => (t1 === t0 ? W / 2 : ((new Date(d).getTime() - t0) / (t1 - t0)) * (W - 30) + 30);
  const y = (v: number) => 10 + ((hi - v) / (hi - lo || 1)) * (H - 20);
  const trendPath = shown.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.trend).toFixed(1)}`).join('');
  const phaseColor: Record<string, string> = { cut: '#13243F', maintain: '#1B1D22', bulk: '#1E2A12' };
  return (
    <div className="screen fadein">
      <h1 className="h1">Body</h1>
      <Seg value="weight" options={[['strain', 'Strain & strength'], ['weight', 'Weight']]} onChange={(v) => v === 'strain' && nav.replace('body')} />
      <div className="between" style={{ alignItems: 'flex-end' }}>
        <div><div className="label">Trend weight</div><div className="display" style={{ fontSize: 40, fontWeight: 600, lineHeight: 1.1 }}>{last ? wDisp(last.trend, false) : '—'} <span className="muted" style={{ fontSize: 17 }}>{unitW()}</span></div>
          <div className="small muted">{last ? `Last ${wDisp(last.lb)} · ${fmtDate(last.date)}` : 'No weigh-ins yet'}</div></div>
        {r && <div style={{ textAlign: 'right' }}><span className="tag b" style={{ letterSpacing: '0.06em' }}>{phaseOf(r.pctPerWeek).toUpperCase()}</span><div className="small muted" style={{ marginTop: 6 }}>{r.lbPerWeek >= 0 ? '+' : '−'}{wDisp(Math.abs(r.lbPerWeek))} / week</div></div>}
      </div>
      <div className="card row" style={{ paddingRight: 12 }}>
        <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} style={{ width: 150, flex: 'none' }} aria-label="Date" />
        <input className="input num" inputMode="decimal" placeholder={unitW()} value={val} onChange={(e) => setVal(e.target.value)} aria-label={`Weight in ${unitW()}`} onKeyDown={(e) => e.key === 'Enter' && log()} />
        <button type="button" className="btn primary" onClick={log}>Log</button>
      </div>
      <div className="chips">{[[30, '1 mo'], [90, '3 mo'], [180, '6 mo'], [365, '1 yr'], [3650, 'All']].map(([d, l]) => <button key={d} type="button" className={'chip' + (range === d ? ' on' : '')} onClick={() => setRange(d as number)}>{l}</button>)}</div>
      <section className="card col" style={{ gap: 8 }}>
        {shown.length >= 2 ? <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Weight chart with daily weigh-ins and trend">
          {ph.map((p, k) => { const a = Math.max(30, x(p.from < shown[0].date ? shown[0].date : p.from)), b = x(p.to > shown[shown.length - 1].date ? shown[shown.length - 1].date : p.to); return b > a ? <rect key={k} x={a} y={0} width={b - a} height={H} fill={phaseColor[p.phase]} /> : null; })}
          {[0.25, 0.5, 0.75].map((f) => { const v = hi - (hi - lo) * f; return <g key={f}><line x1={30} x2={W} y1={y(v)} y2={y(v)} stroke="#2A2D33" /><text x={0} y={y(v) + 4} fontSize="10" fill="#9BA1AB">{wDisp(v, false)}</text></g>; })}
          {shown.map((p) => <circle key={p.date} cx={x(p.date)} cy={y(p.lb)} r={2} fill="#6B717C" />)}
          <path d={trendPath} fill="none" stroke="#F3F4F6" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        </svg> : <div className="empty">Log a few mornings to see your trend.</div>}
        <div className="row xs muted" style={{ gap: 14 }}><span className="row" style={{ gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: '#6B717C' }} />Daily</span><span className="row" style={{ gap: 5 }}><span style={{ width: 14, height: 3, background: '#F3F4F6' }} />Trend</span><span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, background: '#13243F' }} />Cut</span><span className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 10, background: '#1E2A12' }} />Bulk</span></div>
      </section>
      {ph.length > 0 && <section className="col" style={{ gap: 0 }}><span className="label" style={{ marginBottom: 4 }}>Phases</span>
        {ph.slice().reverse().map((p, k) => <div key={k} className="listrow"><span style={{ width: 10, height: 10, borderRadius: 3, background: p.phase === 'cut' ? '#4C9BFF' : p.phase === 'bulk' ? C.lime : '#C9CDD4' }} /><div className="grow"><div className="b">{p.phase[0].toUpperCase() + p.phase.slice(1)} · {fmtDate(p.from, { month: 'short', day: 'numeric' })} – {p.to === today() ? 'now' : fmtDate(p.to, { month: 'short', day: 'numeric' })}</div><div className="xs muted">{p.lbPerWeek >= 0 ? '+' : '−'}{wDisp(Math.abs(p.lbPerWeek))}/wk</div></div></div>)}
      </section>}
      <div className="infobox">The trend is a smoothed average of about 10 days, so water swings don't flip your phase. Losing more than 0.25% of body weight a week is a cut, gaining more than 0.25% is a bulk, and anything between is maintenance.</div>
      <button type="button" className="btn" onClick={() => setEdit(true)}>Edit weigh-ins</button>
      <Sheet open={edit} onClose={() => setEdit(false)} label="Weigh-ins">
        <div className="b">Weigh-ins</div>
        {series.slice().reverse().slice(0, 60).map((p) => <div key={p.date} className="listrow"><span className="grow small">{fmtDate(p.date)}</span><span className="small num">{wDisp(p.lb)}</span><button type="button" className="btn sm danger" onClick={() => remove('weights', 'w' + p.date)}>Delete</button></div>)}
      </Sheet>
    </div>
  );
}
