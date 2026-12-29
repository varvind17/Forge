import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, remove, uid, getDB, Workout } from '../lib/store';
import { searchExercises, exById, activeGym, available, requirements, muscleLabel, MUSCLES, FOCUS_GROUPS, FOCUS_OPTIONS, Ex, isCompound, EQUIPMENT_GROUPS } from '../lib/exercises';
import { exHistory, e1rm } from '../lib/analytics';
import { suggestLoad } from '../lib/programs';
import { startingShape } from '../lib/similar';
import { I, Icon, Back, Toggle, wDisp, fmtDate, toast, Chips, C } from '../components/ui';
import { Thumb, BigPicture, ImageSheet } from '../components/thumb';
import { exKey, builtinUrls, kindOf } from '../lib/images';

const CATS: [string, string, string[]][] = [['str', 'Strength', ['strength', 'powerlifting', 'olympic weightlifting', 'strongman']], ['yoga', 'Yoga & stretches', ['yoga', 'stretching']], ['cardio', 'Cardio & plyo', ['cardio', 'plyometrics']]];

export default function Library({ pickFor, replaceIndex }: { pickFor?: string; replaceIndex?: number }) {
  const nav = useNav();
  const db = useDB();
  const g = activeGym();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('All');
  const [cat, setCat] = useState('str');
  const [onlyMine, setOnlyMine] = useState(!!pickFor);
  const [open, setOpen] = useState<string | null>(null);
  const [pic, setPic] = useState<Ex | null>(null);
  const cats = CATS.find((c) => c[0] === cat)![2];
  const results = useMemo(() => searchExercises(q, { group, gym: onlyMine ? g : null, cats: [...cats, ...(cat === 'str' ? [] : [])] }), [q, group, cat, onlyMine, db.customEx, g]);
  const total = useMemo(() => searchExercises('', {}).length, [db.customEx]);
  const pick = (e: Ex) => {
    const w = db.workouts[pickFor!] as Workout;
    const shape = startingShape(e);
    const cur = replaceIndex !== undefined ? w.ex[replaceIndex] : null;
    const sug = cur ? suggestLoad(e, cur.repLo, cur.repHi, 'double', g) : suggestLoad(e, shape.lo, shape.hi, 'double', g);
    const log = { key: 'added', exId: e.id, rest: isCompound(e) ? db.settings.rest.compound : db.settings.rest.isolation, repLo: shape.lo, repHi: shape.hi, added: true, note: sug.note, sets: Array.from({ length: shape.sets }, () => ({ tw: sug.w, tr: sug.r, w: null, r: null, done: false })) };
    const ex = replaceIndex !== undefined ? w.ex.map((x, i) => (i === replaceIndex ? { ...x, exId: e.id, note: sug.note, sets: x.sets.map((s) => (s.done ? s : { ...s, tw: sug.w, tr: sug.r })) } : x)) : [...w.ex, log];
    put('workouts', { ...w, ex });
    toast(replaceIndex !== undefined ? `Swapped to ${e.n}` : `Added ${e.n}`);
    nav.back();
  };
  return (
    <div className="screen fadein">
      {pickFor && <Back onClick={nav.back} label="Workout" />}
      <div className="between">
        <div><h1 className="h1">{pickFor ? (replaceIndex !== undefined ? 'Swap exercise' : 'Add exercise') : 'Exercises'}</h1><div className="small muted">{total} exercises · {Object.values(db.customEx).filter((x) => !x.del).length} of yours</div></div>
        {!pickFor && <button type="button" className="btn primary" onClick={() => nav.go('customExercise', {})}>+ Your own</button>}
      </div>
      <label className="search"><I d={Icon.search} size={18} color="#9BA1AB" /><input placeholder="Search name, muscle or equipment" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" /></label>
      <div className="seg">{CATS.map(([id, l]) => <button key={id} type="button" className={cat === id ? 'on' : ''} aria-pressed={cat === id} onClick={() => setCat(id)}>{l}</button>)}</div>
      <div className="hscroll">{['All', ...FOCUS_OPTIONS].map((x) => <button key={x} type="button" className={'chip' + (group === x ? ' on' : '')} aria-pressed={group === x} onClick={() => setGroup(x)}>{x}</button>)}</div>
      <div className="between"><span className="small">Only what {g.name} has</span><Toggle on={onlyMine} onChange={setOnlyMine} label="Only available equipment" /></div>
      <div className="small muted">{results.length} shown</div>
      <div className="col" style={{ gap: 0 }}>
        {results.slice(0, 150).map((e) => {
          const isOpen = open === e.id;
          return (
            <div key={e.id} style={{ borderTop: '1px solid #22252B', padding: '8px 0' }}>
              <div className="row" style={{ gap: 12 }}>
              <Thumb k={exKey(e.id)} builtin={builtinUrls(e.id)[0]} kind={kindOf(e)} size={48} onClick={() => setPic(e)} label={`Picture of ${e.n}`} />
              <button type="button" aria-expanded={isOpen} className="row grow" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', minHeight: 44 }} onClick={() => setOpen(isOpen ? null : e.id)}>
                <div className="grow"><div className="b">{e.n}{e.custom && <span className="xs" style={{ color: C.lime }}> · yours</span>}</div><div className="xs muted" style={{ marginTop: 2 }}>{e.p.map(muscleLabel).join(', ')} · {e.eq}{!available(e, g) ? ' · needs other equipment' : ''}</div></div>
                <span className="muted" style={{ fontSize: 18 }}>{isOpen ? '–' : '+'}</span>
              </button>
              </div>
              {isOpen && <div className="col" style={{ gap: 8, marginTop: 6 }}>
                <p className="note" style={{ margin: 0 }}>{e.i || 'No description yet.'}</p>
                <div className="row">
                  {pickFor ? <button type="button" className="btn sm white" onClick={() => pick(e)}>{replaceIndex !== undefined ? 'Use this' : 'Add to workout'}</button>
                    : <button type="button" className="btn sm white" onClick={() => nav.go('exercise', { id: e.id })}>Details &amp; history</button>}
                </div>
              </div>}
            </div>
          );
        })}
        {results.length > 150 && <div className="empty">Showing 150 of {results.length}. Search to narrow it down.</div>}
        {!results.length && <div className="empty">Nothing matches. Turn off the equipment filter, or add your own exercise.</div>}
      </div>
      {pic && <ImageSheet open onClose={() => setPic(null)} k={exKey(pic.id)} name={pic.n} kind={kindOf(pic)} builtins={builtinUrls(pic.id)} />}
    </div>
  );
}

export function ExerciseDetail({ id }: { id: string }) {
  const nav = useNav();
  const db = useDB();
  const e = exById(id);
  const [pic, setPic] = useState(false);
  if (!e) return <div className="screen"><Back onClick={nav.back} /><div className="empty">Not found.</div></div>;
  const hist = exHistory(id).slice().reverse();
  const req = requirements(e).filter((r) => r.length && r[0] !== '__special__');
  const gyms = Object.values(db.gyms).filter((x) => !x.del);
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <div><h1 className="h1">{e.n}</h1><div className="sub" style={{ marginTop: 4 }}>{e.p.map(muscleLabel).join(', ')}{e.s.length ? ` · also ${e.s.map(muscleLabel).join(', ')}` : ''}</div></div>
      <BigPicture k={exKey(e.id)} builtins={builtinUrls(e.id)} height={170} onEdit={() => setPic(true)} />
      <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setPic(true)}><I d={Icon.camera} size={14} />{builtinUrls(e.id).length ? 'Change picture' : 'Add a picture'}</button>
      <ImageSheet open={pic} onClose={() => setPic(false)} k={exKey(e.id)} name={e.n} kind={kindOf(e)} builtins={builtinUrls(e.id)} />
      <div className="chips"><span className="tag">{e.eq}</span><span className="tag">{['Beginner', 'Intermediate', 'Advanced'][e.lv]}</span>{e.m && <span className="tag">{e.m === 'c' ? 'Compound' : 'Isolation'}</span>}</div>
      <div className="card"><div className="label" style={{ marginBottom: 6 }}>How to</div><p className="note" style={{ margin: 0 }}>{e.i || 'No description.'}</p></div>
      {req.length > 0 && <div className="card"><div className="label" style={{ marginBottom: 6 }}>Needs</div><div className="small">{req.map((r) => r.slice(0, 3).join(' or ')).join(' + ')}</div>
        <div className="xs muted" style={{ marginTop: 6 }}>{gyms.map((x) => `${x.name}: ${available(e, x) ? 'yes' : 'no'}`).join(' · ')}</div></div>}
      <div className="card col">
        <div className="label">Your history</div>
        {hist.length ? hist.slice(0, 12).map((h, k) => (
          <div key={k} className="between small"><span>{fmtDate(h.date)}</span><span className="muted num">{h.sets.map((s) => `${wDisp(s.w, false)}×${s.r}`).join('  ')}</span></div>
        )) : <div className="small muted">Not logged yet.</div>}
        {hist.length > 0 && <div className="xs muted">Best estimated 1RM: {wDisp(Math.max(...hist.flatMap((h) => h.sets.map((s) => ((s.r || 0) <= 12 ? e1rm(s.w, s.r) : 0)))))}</div>}
      </div>
      {e.custom && <div className="row"><button type="button" className="btn" onClick={() => nav.go('customExercise', { id: e.id })}>Edit</button><button type="button" className="btn danger" onClick={() => { remove('customEx', e.id); nav.back(); }}>Delete</button></div>}
    </div>
  );
}

const EQ_TYPES = ['body only', 'dumbbell', 'barbell', 'e-z curl bar', 'kettlebells', 'cable', 'machine', 'bands', 'medicine ball', 'exercise ball', 'foam roll', 'other'];
export function CustomExercise({ id }: { id?: string }) {
  const nav = useNav();
  const db = useDB();
  const cur = id ? db.customEx[id] : undefined;
  const [n, setN] = useState(cur?.n || '');
  const [p, setP] = useState<string[]>(cur?.p || []);
  const [s, setS] = useState<string[]>(cur?.s || []);
  const [eq, setEq] = useState(cur?.eq || 'body only');
  const [needs, setNeeds] = useState<string[]>(cur?.needs || []);
  const [m, setM] = useState(cur?.m || 'c');
  const [cat, setCat] = useState(cur?.c || 'strength');
  const [how, setHow] = useState(cur?.i || '');
  const allEq = [...EQUIPMENT_GROUPS.flatMap(([, l]) => l), ...Object.values(db.gyms).flatMap((g) => g.custom)];
  const save = () => {
    if (!n.trim() || !p.length) { toast('Add a name and a main muscle'); return; }
    put('customEx', { id: cur?.id || uid('cx_'), u: 0, n: n.trim(), p, s, eq, c: cat, i: how.trim(), m, needs });
    toast('Saved'); nav.back();
  };
  const mus = MUSCLES.map((x) => [x.id, x.label] as [string, string]);
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <h1 className="h1">{cur ? 'Edit exercise' : 'Your own exercise'}</h1>
      <label className="col"><span className="label">Name</span><input className="input" value={n} onChange={(e) => setN(e.target.value)} placeholder="e.g. Landmine press" /></label>
      <div className="col"><span className="label">Type</span><Chips value={cat} onChange={setCat} options={[['strength', 'Strength'], ['yoga', 'Yoga / mobility'], ['cardio', 'Cardio']]} /></div>
      <div className="col"><span className="label">Main muscles</span><Chips multi value={p} onChange={setP} options={mus} /></div>
      <div className="col"><span className="label">Helper muscles</span><Chips multi value={s} onChange={setS} options={mus} /></div>
      <div className="col"><span className="label">Movement</span><Chips value={m} onChange={setM} options={[['c', 'Compound (multi-joint)'], ['i', 'Isolation']]} /></div>
      <label className="col"><span className="label">Equipment type</span><select className="input" value={eq} onChange={(e) => setEq(e.target.value)}>{EQ_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
      <div className="col"><span className="label">Needs any of (optional)</span><div className="xs muted">Only shows up in workouts when your gym has one of these.</div>
        <Chips multi value={needs} onChange={setNeeds} options={Array.from(new Set(allEq)).map((x) => [x, x] as [string, string])} /></div>
      <label className="col"><span className="label">How to do it</span><textarea className="input" rows={4} value={how} onChange={(e) => setHow(e.target.value)} placeholder="Setup, movement, cues" /></label>
      <button type="button" className="btn primary lg" onClick={save}>Save exercise</button>
    </div>
  );
}
