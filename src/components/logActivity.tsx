// Log something you did outside Forge (Apple Fitness, a class, a walk outside), or just mark today done.
import React, { useState } from 'react';
import { put, uid, today, list, getDB, Cardio } from '../lib/store';
import { cardioPlan } from '../lib/daily';
import { planState, storedWeek } from '../lib/runplans';
import { Sheet, toast, C } from './ui';

const CARDIO_TYPES = ['Run', 'Walk', 'Treadmill', 'Incline walk', 'Bike', 'Elliptical', 'Row', 'Stairs', 'HIIT', 'Dance', 'Swim', 'Other'];
const YOGA_TYPES = ['Yoga', 'Pilates', 'Stretching', 'Mobility', 'Core', 'Meditation', 'Other'];
type Group = 'cardio' | 'yoga';

export const cardioTargetToday = () => { const st = getDB().settings; const p = cardioPlan(); return Math.max(p.nextMinutes || 0, st.cardio.dailyTarget); };

// One tap: today's cardio is done (done elsewhere, minutes = today's target).
export function markCardioDone(date = today()) {
  const minutes = cardioTargetToday();
  put('cardio', { id: uid('c'), u: 0, date, kind: 'z2', mode: 'Elsewhere', minutes, title: 'Cardio · marked done', elsewhere: true, src: 'manual' });
  toast(`Cardio marked done · ${minutes} min`);
}
// One tap: today's mobility is done (10 minutes).
export function markYogaDone(date = today()) {
  put('yoga', { id: uid('y'), u: 0, date, flowId: 'manual', name: 'Yoga / mobility · marked done', minutes: 10, elsewhere: true });
  toast('Mobility marked done');
}

export function LogActivitySheet({ open, onClose, initial = 'cardio' }: { open: boolean; onClose: () => void; initial?: Group }) {
  return <Sheet open={open} onClose={onClose} label="Log an activity">{open && <Form initial={initial} onDone={onClose} />}</Sheet>;
}

function Form({ initial, onDone }: { initial: Group; onDone: () => void }) {
  const st = getDB().settings;
  const [group, setGroup] = useState<Group>(initial);
  const [type, setType] = useState(initial === 'cardio' ? 'Run' : 'Yoga');
  const [minutes, setMinutes] = useState(String(initial === 'cardio' ? cardioTargetToday() : 15));
  const [effort, setEffort] = useState<Cardio['kind']>('z2');
  const [hr, setHr] = useState('');
  const [dist, setDist] = useState('');
  const [date, setDate] = useState(today());
  const [name, setName] = useState('');
  const ps = planState(date);
  const planOpen = ps && !ps.finished && !list('cardio').some((c) => c.date === date && c.plan) ? ps : null;
  const [forPlan, setForPlan] = useState(false);
  const switchGroup = (g: Group) => { setGroup(g); setType(g === 'cardio' ? 'Run' : 'Yoga'); setMinutes(String(g === 'cardio' ? cardioTargetToday() : 15)); };
  const pickType = (t: string) => { setType(t); if (t === 'HIIT') setEffort('intervals'); };

  const save = () => {
    const mm = parseInt(minutes, 10);
    if (!(mm > 0)) { toast('Enter the minutes'); return; }
    if (group === 'yoga') {
      put('yoga', { id: uid('y'), u: 0, date, flowId: 'manual', name: name.trim() || type, minutes: mm, elsewhere: true });
      toast(`Logged ${type.toLowerCase()} · ${mm} min`);
    } else {
      const d = parseFloat(dist);
      const sess = forPlan && planOpen ? planOpen.sessions[planOpen.next] : null;
      put('cardio', { id: uid('c'), u: 0, date, kind: sess ? sess.kind : effort, mode: type, minutes: mm, elsewhere: true, src: 'manual',
        ...(name.trim() ? { title: name.trim() } : {}), ...(hr ? { avgHr: +hr } : {}), ...(d > 0 ? { dist: st.dist === 'km' ? d : d * 1.609344 } : {}),
        ...(sess && planOpen ? { plan: planOpen.plan.id, pw: storedWeek(planOpen), pd: planOpen.next, title: name.trim() || sess.title, feel: 'ok' as const } : {}) });
      toast(`Logged ${type.toLowerCase()} · ${mm} min`);
    }
    onDone();
  };

  return <>
    <div className="b">Log an activity</div>
    <div className="xs muted" style={{ marginTop: -6 }}>For workouts done elsewhere, like Apple Fitness+. It counts toward today's rings and your plan.</div>
    <div className="seg"><button type="button" className={group === 'cardio' ? 'on' : ''} onClick={() => switchGroup('cardio')}>Cardio</button><button type="button" className={group === 'yoga' ? 'on' : ''} onClick={() => switchGroup('yoga')}>Yoga &amp; mobility</button></div>
    <div className="chips">{(group === 'cardio' ? CARDIO_TYPES : YOGA_TYPES).map((t) => <button key={t} type="button" aria-pressed={type === t} className={'chip' + (type === t ? ' on' : '')} onClick={() => pickType(t)}>{t}</button>)}</div>
    <div className="grid3">
      <label className="col" style={{ gap: 4 }}><span className="xs muted">Minutes</span><input className="input num" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} /></label>
      {group === 'cardio' ? <label className="col" style={{ gap: 4 }}><span className="xs muted">Avg HR</span><input className="input num" inputMode="numeric" placeholder="opt." value={hr} onChange={(e) => setHr(e.target.value.replace(/\D/g, ''))} /></label> : <span />}
      <label className="col" style={{ gap: 4 }}><span className="xs muted">Date</span><input className="input" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} style={{ padding: '0 6px' }} /></label>
    </div>
    {group === 'cardio' && <>
      <div className="col" style={{ gap: 4 }}><span className="xs muted">How hard was it?</span>
        <div className="seg">{([['z2', 'Easy'], ['intervals', 'Hard'], ['other', 'Other']] as [Cardio['kind'], string][]).map(([k, l]) => <button key={k} type="button" className={effort === k ? 'on' : ''} onClick={() => setEffort(k)}>{l}</button>)}</div></div>
      <label className="col" style={{ gap: 4 }}><span className="xs muted">Distance ({st.dist}, optional)</span><input className="input num" inputMode="decimal" value={dist} onChange={(e) => /^\d*\.?\d*$/.test(e.target.value) && setDist(e.target.value)} /></label>
      {planOpen && <label className="row small" style={{ gap: 10 }}><input type="checkbox" checked={forPlan} onChange={(e) => setForPlan(e.target.checked)} style={{ width: 20, height: 20, accentColor: C.orange }} />Count as today's plan session ({planOpen.sessions[planOpen.next]?.title})</label>}
    </>}
    <label className="col" style={{ gap: 4 }}><span className="xs muted">Name (optional)</span><input className="input" placeholder={group === 'cardio' ? 'e.g. Apple Fitness+ treadmill run' : 'e.g. Apple Fitness+ yoga, 20 min'} value={name} onChange={(e) => setName(e.target.value)} /></label>
    <button type="button" className={'btn lg ' + (group === 'cardio' ? 'orange' : 'violet')} onClick={save}>Save</button>
  </>;
}
