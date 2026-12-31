import React, { useEffect, useRef, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put, remove, setSettings, Workout, ExLog, SetLog, getDB } from '../lib/store';
import { exById, searchExercises, activeGym, muscleLabel, isCompound, Ex, loadOptions, roundTo, platesPerSide } from '../lib/exercises';
import { Thumb, ImageSheet, BigPicture } from '../components/thumb';
import { exKey, builtinUrls, kindOf } from '../lib/images';
import { bestE1rm, e1rm, prFor, exHistory } from '../lib/analytics';
import { similarExercises, suggestLoad, adjustAfterSet, warmupSets, EFFORT_RIR, effortOf, Effort, previewNext, readSession } from '../lib/programs';
import { startingShape } from '../lib/similar';
import { I, Icon, Sheet, wDisp, wIn, unitW, fmtMin, toast, C, fmtDate, ConfirmButton } from '../components/ui';
import { startRest, stopRest, adjustRest, getRest, onRest, keepAwake, unlockAudio } from '../lib/sound';
import { hasKey, parseWorkoutCommand } from '../lib/claude';

export default function WorkoutScreen({ id }: { id: string }) {
  const nav = useNav();
  const db = useDB();
  const w = db.workouts[id] as Workout | undefined;
  const [, tick] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [howOpen, setHowOpen] = useState<Record<number, boolean>>({});
  const [swapIdx, setSwapIdx] = useState<number | null>(null);
  const [histIdx, setHistIdx] = useState<number | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [cmd, setCmd] = useState('');
  const [cmdMsg, setCmdMsg] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [rateKey, setRateKey] = useState<string | null>(null);
  const [picIdx, setPicIdx] = useState<number | null>(null);
  const g = activeGym();

  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); const off = onRest(() => tick((x) => x + 1)); keepAwake(true); return () => { clearInterval(t); off(); }; }, []);
  if (!w) return <div className="screen"><div className="empty">Workout not found.</div><button className="btn" onClick={() => nav.tab('train')}>Back</button></div>;
  const done = w.status === 'done';

  const save = (next: Partial<Workout>) => put('workouts', { ...w, ...next });
  const setEx = (i: number, ex: ExLog) => save({ ex: w.ex.map((e, j) => (j === i ? ex : e)) });
  const dk = (i: number, j: number, f: string) => `${i}-${j}-${f}`;
  const draft = (i: number, j: number, f: 'w' | 'r', s: SetLog) => {
    const k = dk(i, j, f);
    if (k in drafts) return drafts[k];
    const v = f === 'w' ? s.w : s.r;
    return v === null || v === undefined ? '' : f === 'w' ? wDisp(v, false) : String(v);
  };
  const commit = (i: number, j: number, extra: Partial<SetLog> = {}) => {
    const ex = w.ex[i]; const s = ex.sets[j];
    const wd = drafts[dk(i, j, 'w')], rd = drafts[dk(i, j, 'r')];
    const nw = wd !== undefined ? (wd.trim() === '' ? null : wIn(parseFloat(wd))) : s.w;
    const nr = rd !== undefined ? (rd.trim() === '' ? null : parseInt(rd, 10)) : s.r;
    const ns: SetLog = { ...s, w: nw !== null && isNaN(nw) ? null : nw, r: nr !== null && isNaN(nr) ? null : nr, ...extra };
    setDrafts((d) => { const x = { ...d }; delete x[dk(i, j, 'w')]; delete x[dk(i, j, 'r')]; return x; });
    setEx(i, { ...ex, sets: ex.sets.map((y, k) => (k === j ? ns : y)) });
    return ns;
  };
  const toggleDone = (i: number, j: number) => {
    unlockAudio();
    const ex = w.ex[i]; const s = ex.sets[j];
    if (s.done) { commit(i, j, { done: false, rir: undefined }); return; }
    const wd = drafts[dk(i, j, 'w')], rd = drafts[dk(i, j, 'r')];
    const prevW = ex.sets.slice(0, j).reverse().find((x) => x.done && !x.warm)?.w ?? null;
    const fillW = (wd === undefined || wd === '') && s.w === null ? (s.tw ?? prevW) : undefined;
    const fillR = (rd === undefined || rd === '') && s.r === null ? s.tr : undefined;
    const ns = commit(i, j, { done: true, t: Date.now(), ...(fillW !== undefined ? { w: fillW } : {}), ...(fillR !== undefined ? { r: fillR } : {}) });
    // Lowered the weight (or raised it)? Carry it to the sets still to do, so you don't retype it.
    const nw0 = ns.w, tw0 = s.tw;
    if (!ns.warm && nw0 != null && tw0 != null && Math.abs(nw0 - tw0) > 1e-9) {
      const ex2 = getDB().workouts[w.id]?.ex[i];
      if (ex2) {
        const later = ex2.sets.map((y, k) => (k > j && !y.done && !y.warm && y.tw === tw0 ? { ...y, tw: nw0 } : y));
        if (later.some((y, k) => y !== ex2.sets[k])) {
          setDrafts((d) => { const x = { ...d }; ex2.sets.forEach((_, k) => { if (k > j) delete x[dk(i, k, 'w')]; }); return x; });
          put('workouts', { ...getDB().workouts[w.id], ex: getDB().workouts[w.id].ex.map((e2, q) => (q === i ? { ...ex2, sets: later, adj: `${nw0 < tw0 ? 'Lowered' : 'Raised'} to ${wDisp(nw0)} for the rest of the sets · noted for next time` } : e2)) });
        }
      }
    }
    const pr = !ns.warm ? prFor(ex.exId, ns, w.startedAt) : null;
    if (pr) toast(pr === 'e1rm' ? '🏆 New estimated 1RM!' : '🏆 Rep PR!');
    const st = getDB().settings;
    const isLast = j === ex.sets.length - 1 && i === w.ex.length - 1;
    if (st.autoRest && !isLast && w.status !== 'done') {
      const nxt = j < ex.sets.length - 1 ? `set ${ex.sets.slice(0, j + 2).filter((x) => !x.warm).length}` : `${exById(w.ex[i + 1]?.exId)?.n || 'next exercise'}`;
      startRest(ns.warm ? 60 : ex.rest, nxt);
    }
  };
  // Effort rating after a working set: store reps in reserve and re-aim the sets still to do.
  const rate = (i: number, j: number, eff: Effort) => {
    const ex = w.ex[i]; const s = ex.sets[j];
    const a = adjustAfterSet(exById(ex.exId), { w: s.w, r: s.r }, eff, ex.repLo, ex.repHi, g);
    const later = ex.sets.some((y, k) => k > j && !y.done && !y.warm);
    const sets = ex.sets.map((y, k) => (k === j ? { ...y, rir: EFFORT_RIR[eff] } : a && k > j && !y.done && !y.warm ? { ...y, tw: a.w ?? y.tw, tr: a.r } : y));
    setDrafts((d) => { const x = { ...d }; ex.sets.forEach((y, k) => { if (k > j && !y.done && !y.warm) { delete x[dk(i, k, 'w')]; delete x[dk(i, k, 'r')]; } }); return x; });
    const label = { easy: 'felt easy', medium: 'right on target', hard: 'felt hard' }[eff];
    const changed = a && (a.w !== s.w || a.r !== s.r);
    const adj = !later || !a ? undefined : eff === 'medium' ? `Set ${ex.sets.slice(0, j + 1).filter((x) => !x.warm).length} ${label}: keep ${a.w ? `${wDisp(a.w)} × ` : ''}${a.r}` : `Set ${ex.sets.slice(0, j + 1).filter((x) => !x.warm).length} ${label} → next ${a.w ? `${wDisp(a.w)} × ` : ''}${a.r}${changed ? '' : ' (no change)'}`;
    setEx(i, { ...ex, sets, adj });
    setRateKey(null);
  };
  // Overall rating for an exercise: fills the sets you didn't rate, and steers next time.
  const rateExercise = (i: number, eff: Effort) => {
    const ex = w.ex[i];
    const fromFeel = (y: SetLog) => y.rir === undefined || (!!ex.feel && y.rir === EFFORT_RIR[ex.feel]);
    const sets = ex.sets.map((y) => (y.done && !y.warm && fromFeel(y) ? { ...y, rir: EFFORT_RIR[eff] } : y));
    setEx(i, { ...ex, sets, feel: eff });
  };
  const addSet = (i: number) => { const ex = w.ex[i]; const last = [...ex.sets].reverse().find((x) => !x.warm); setEx(i, { ...ex, sets: [...ex.sets, { tw: last?.w ?? last?.tw ?? null, tr: last?.r ?? last?.tr ?? ex.repLo, w: null, r: null, done: false }] }); };
  const removeSet = (i: number) => { const ex = w.ex[i]; if (ex.sets.length > 1) setEx(i, { ...ex, sets: ex.sets.slice(0, -1) }); };
  const removeEx = (i: number) => save({ ex: w.ex.filter((_, j) => j !== i) });
  const newExLog = (e: Ex, sets = 3, lo = 8, hi = 12): ExLog => {
    const sug = suggestLoad(e, lo, hi, 'double', g);
    return { key: 'added', exId: e.id, rest: isCompound(e) ? getDB().settings.rest.compound : getDB().settings.rest.isolation, repLo: lo, repHi: hi, added: true, note: sug.note,
      sets: [...(getDB().settings.warmups ? warmupSets(e, sug.w, sug.r, false, g) : []), ...Array.from({ length: sets }, () => ({ tw: sug.w, tr: sug.r, w: null, r: null, done: false }))] };
  };
  const swapTo = (i: number, e: Ex) => {
    const old = w.ex[i];
    const sug = suggestLoad(e, old.repLo, old.repHi, 'double', g);
    const doneSets = old.sets.filter((s) => s.done);
    const todo = old.sets.filter((s) => !s.done && !s.warm).map((s) => ({ ...s, tw: sug.w, tr: sug.r, w: null, r: null, rir: undefined }));
    const warm = getDB().settings.warmups && !doneSets.some((s) => !s.warm) ? warmupSets(e, sug.w, sug.r, i === 0, g) : [];
    setEx(i, { ...old, exId: e.id, note: sug.note, adj: undefined, sets: [...doneSets.filter((s) => !s.warm || doneSets.some((x) => !x.warm)), ...warm, ...todo] });
    if (old.key !== 'added') setSettings((st) => ({ slotPrefs: { ...st.slotPrefs, [old.key]: e.id } }));
    setSwapIdx(null);
  };

  // ---- spoken / typed commands ----
  const findEx = (name: string) => {
    const r = searchExercises(name.replace(/s\b/g, ''), { gym: g, cats: ['strength', 'powerlifting', 'plyometrics'] });
    return r.sort((a, b) => a.n.length - b.n.length)[0] || searchExercises(name, { cats: ['strength', 'powerlifting'] })[0];
  };
  const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  const runCmd = async (text: string) => {
    const t = text.trim().toLowerCase(); if (!t) return;
    setCmdMsg('…');
    let m = t.match(/^(?:add|do)\s+(?:(\d+|one|two|three|four|five|six)\s+sets?\s+of\s+)?(.+?)(?:\s+(?:for|x)\s+(\d+)(?:\s*(?:-|to)\s*(\d+))?\s*(?:reps)?)?(?:\s+at the end)?$/);
    if (m) {
      const e = findEx(m[2]);
      if (e) {
        const shape = startingShape(e);
        const sets = m[1] ? (NUM[m[1]] || parseInt(m[1], 10)) : shape.sets;
        const lo = m[3] ? +m[3] : shape.lo, hi = m[4] ? +m[4] : m[3] ? +m[3] : shape.hi;
        save({ ex: [...w.ex, newExLog(e, sets, lo, hi)] }); setCmd(''); setCmdMsg(`Added ${e.n} · ${sets} × ${lo === hi ? lo : `${lo}–${hi}`}`); return;
      }
    }
    m = t.match(/^(?:swap|replace)\s+(.+?)\s+(?:for|with)\s+(.+)$/);
    if (m) {
      const i = w.ex.findIndex((x) => exById(x.exId)?.n.toLowerCase().includes(m![1].replace(/s$/, '')));
      const e = findEx(m[2]);
      if (i >= 0 && e) { swapTo(i, e); setCmd(''); setCmdMsg(`Swapped to ${e.n}`); return; }
    }
    if (hasKey() && getDB().settings.ai.voice) {
      try {
        const j = await parseWorkoutCommand(text, w.ex.map((x) => exById(x.exId)?.n || ''));
        const e = j.exercise ? findEx(String(j.exercise)) : null;
        const reps = String(j.reps || '8-12').split(/[-–]/).map((x: string) => parseInt(x, 10));
        if (j.action === 'add' && e) { save({ ex: [...w.ex, newExLog(e, +j.sets || startingShape(e).sets, reps[0] || startingShape(e).lo, reps[1] || reps[0] || startingShape(e).hi)] }); setCmd(''); setCmdMsg(`Added ${e.n}`); return; }
        if (j.action === 'swap' && e) {
          const i = w.ex.findIndex((x) => (exById(x.exId)?.n || '').toLowerCase() === String(j.replace || '').toLowerCase());
          if (i >= 0) { swapTo(i, e); setCmd(''); setCmdMsg(`Swapped to ${e.n}`); return; }
        }
        setCmdMsg("Couldn't match that to an exercise. Try the library."); return;
      } catch (e: any) { setCmdMsg(e.message); return; }
    }
    setCmdMsg('Try "add 3 sets of face pulls" or "swap curls for hammer curls".');
  };
  const listen = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setCmdMsg('Speech isn\'t available in this browser. Use the keyboard microphone instead.'); return; }
    const r = new SR(); r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 1;
    setListening(true);
    r.onresult = (e: any) => { const t = e.results[0][0].transcript; setCmd(t); runCmd(t); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    r.start();
  };

  // ---- finishing ----
  const doneSets = w.ex.reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warm).length, 0);
  const totalSets = w.ex.reduce((a, e) => a + e.sets.filter((s) => !s.warm).length, 0);
  const volume = w.ex.reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warm).reduce((b, s) => b + (s.w || 0) * (s.r || 0), 0), 0);
  const prs = w.ex.flatMap((e) => e.sets.filter((s) => s.done && !s.warm).map((s) => prFor(e.exId, s, w.startedAt))).filter(Boolean).length;
  const elapsed = Math.floor(((w.endedAt || Date.now()) - w.startedAt) / 1000);
  const finish = () => {
    const ex = w.ex.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);
    put('workouts', { ...w, ex, status: 'done', endedAt: Date.now() });
    if (w.programId === '531') {
      const main = ex[0]; const st = getDB().settings;
      if (main && !st.tm531[main.exId]) { const best = Math.max(0, ...main.sets.map((s) => e1rm(s.w, s.r))); if (best) setSettings({ tm531: { ...st.tm531, [main.exId]: Math.round(best * 0.9) } }); }
    }
    stopRest(); keepAwake(false); setFinishOpen(false);
    toast(`Saved · +100 XP${prs ? ` · ${prs} PR${prs > 1 ? 's' : ''}` : ''}`);
    nav.tab('home');
  };
  const discard = () => { remove('workouts', w.id); stopRest(); keepAwake(false); nav.tab('home'); };

  const activeI = w.ex.findIndex((e) => e.sets.some((s) => !s.done));
  const rest = getRest();
  const restLeft = rest ? Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000)) : 0;

  return (
    <div className="screen notab" style={{ paddingBottom: 'calc(200px + var(--safe-b))' }}>
      <div className="row" style={{ height: 52 }}>
        <button type="button" className="iconbtn" aria-label="Back" onClick={() => nav.back()}><I d={Icon.back} /></button>
        <div className="grow" style={{ textAlign: 'center' }}>
          <h1 className="display" style={{ fontSize: 18, fontWeight: 600 }}>{w.title}</h1>
          <div className="small muted num row" style={{ justifyContent: 'center', gap: 6 }}><I d={Icon.clock} size={13} color={C.lime} w={2.4} /><span role="timer" aria-label="Workout time" style={{ color: 'var(--text)', fontWeight: 600 }}>{fmtMin(elapsed)}</span>{!done && <> of ~{w.minutes} min</>}</div>
        </div>
        {done ? <span style={{ width: 44 }} /> : <button type="button" className="btn white" onClick={() => setFinishOpen(true)}>Finish</button>}
      </div>
      <div className="col" style={{ gap: 6 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, w.ex.length)}, minmax(0, 1fr))`, gap: 4 }}>
          {w.ex.map((e, i) => { const n = e.sets.length, d = e.sets.filter((s) => s.done).length; return <span key={i} style={{ height: 5, borderRadius: 3, background: d === n ? C.lime : d > 0 ? '#6F8A35' : '#2A2D33' }} />; })}
        </div>
        <div className="label" style={{ fontSize: 11 }}>{doneSets} of {totalSets} sets · {wDisp(volume)} volume</div>
      </div>

      {w.ex.map((ex, i) => {
        const e = exById(ex.exId);
        const best = bestE1rm(ex.exId, w.startedAt);
        const nowBest = Math.max(0, ...ex.sets.filter((s) => s.done && !s.warm && (s.r || 0) <= 12).map((s) => e1rm(s.w, s.r)));
        const firstOpen = ex.sets.findIndex((s) => !s.done);
        return (
          <section key={i} className="card col" style={{ gap: 10, borderColor: i === activeI ? '#3A4A22' : undefined }}>
            <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
              {e && <Thumb k={exKey(e.id)} builtin={builtinUrls(e.id)[0]} kind={kindOf(e)} size={56} onClick={() => setPicIdx(i)} label={`Picture of ${e.n}`} />}
              <div className="grow">
                <h2 className="display" style={{ fontSize: 20, fontWeight: 600 }}>{e?.n || 'Unknown exercise'}</h2>
                <div className="small muted" style={{ marginTop: 2 }}>{e?.p.map(muscleLabel).join(' · ')}{e?.s.length ? ' · ' + e.s.slice(0, 2).map(muscleLabel).join(' · ') : ''}</div>
              </div>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" aria-expanded={!!howOpen[i]} className={'chip' + (howOpen[i] ? ' on' : '')} onClick={() => setHowOpen((h) => ({ ...h, [i]: !h[i] }))}>How to</button>
              {!done && <button type="button" className="chip" onClick={() => setSwapIdx(i)}><I d={Icon.swap} size={14} />Swap</button>}
              <button type="button" className="chip" onClick={() => setHistIdx(i)}>History</button>
              {!done && <button type="button" className="chip" style={{ marginLeft: 'auto' }} aria-label="Remove exercise" onClick={() => removeEx(i)}><I d={Icon.trash} size={14} /></button>}
            </div>
            {howOpen[i] && e && <div className="col" style={{ gap: 8, padding: 10, borderRadius: 12, background: 'var(--card2)' }}>
              <BigPicture k={exKey(e.id)} builtins={builtinUrls(e.id)} height={140} onEdit={() => setPicIdx(i)} />
              {builtinUrls(e.id).length > 1 && <div className="between xs dim" style={{ marginTop: -4 }}><span>Start</span><span>Finish</span></div>}
              <p className="note" style={{ margin: 0 }}>{e.i}</p>
            </div>}
            {ex.note && <div className="xs" style={{ color: C.lime }}>{ex.note}</div>}
            <div className="xs muted">{ex.sets.some((s) => s.warm) ? `${ex.sets.filter((s) => s.warm).length} warm-up${ex.sets.filter((s) => s.warm).length > 1 ? 's' : ''} + ` : ''}{ex.sets.filter((s) => !s.warm).length} × {ex.repLo === ex.repHi ? ex.repLo : `${ex.repLo}–${ex.repHi}`} · stop with 1–2 reps left · rest {fmtMin(ex.rest)}</div>
            {ex.adj && <div className="xs" style={{ color: C.lime }}>{ex.adj}</div>}
            {(best > 0 || nowBest > 0) && (
              <div className="row small" style={{ gap: 8, padding: '8px 12px', borderRadius: 12, background: nowBest > best && best > 0 ? '#2A2414' : 'var(--card2)', color: nowBest > best && best > 0 ? '#F6DC93' : '#C9CDD4' }}>
                <I d={Icon.trophy} size={16} color={nowBest > best && best > 0 ? C.amber : '#9BA1AB'} />
                {nowBest > best && best > 0 ? <span>New estimated 1RM: <b>{wDisp(nowBest)}</b> (was {wDisp(best)})</span> : <span>Estimated 1RM: <b>{wDisp(Math.max(best, nowBest))}</b></span>}
              </div>
            )}
            <div className="setgrid xs b muted" style={{ letterSpacing: '0.06em' }}><span>SET</span><span style={{ textAlign: 'center' }}>{unitW().toUpperCase()}</span><span style={{ textAlign: 'center' }}>REPS</span><span>%1RM</span><span /></div>
            {ex.sets.map((s, j) => {
              const isNext = !done && i === activeI && j === firstOpen;
              const ref = best || nowBest;
              const wv = s.w ?? (s.done ? null : s.tw);
              const pct = ref && wv && (s.r ?? s.tr) <= 12 ? Math.round((wv / ref) * 100) + '%' : '—';
              const pr = s.done && !s.warm ? prFor(ex.exId, s, w.startedAt) : null;
              const eff = s.warm ? null : effortOf(s.rir);
              const lastDone = ex.sets.reduce((a, y, k) => (y.done && !y.warm ? k : a), -1);
              const rk = `${i}-${j}`;
              const lastWorking = ex.sets.reduce((a, y, k) => (!y.warm ? k : a), -1);
              const askEffort = !done && s.done && !s.warm && (rateKey === rk || (s.rir === undefined && j === lastDone && j !== lastWorking && !ex.feel && rateKey === null));
              const setNo = ex.sets.slice(0, j + 1).filter((x) => !x.warm).length;
              return (
                <React.Fragment key={j}>
                <div className={'setgrid setrow' + (isNext ? ' active' : '') + (s.warm ? ' warm' : '')}>
                  <span className="b" style={{ color: isNext ? C.lime : s.done ? 'var(--text)' : 'var(--dim)' }}>{s.warm ? 'W' : ex.sets.slice(0, j + 1).filter((x) => !x.warm).length}</span>
                  <input className="input num" inputMode="decimal" aria-label={`Set ${j + 1} weight`} placeholder={s.tw !== null ? wDisp(s.tw, false) : (ex.sets.slice(0, j).reverse().find((x) => x.done && !x.warm)?.w != null ? wDisp(ex.sets.slice(0, j).reverse().find((x) => x.done && !x.warm)!.w, false) : '—')} value={draft(i, j, 'w', s)}
                    onChange={(ev) => setDrafts((d) => ({ ...d, [dk(i, j, 'w')]: ev.target.value }))} onBlur={() => drafts[dk(i, j, 'w')] !== undefined && commit(i, j)} />
                  <input className="input num" inputMode="numeric" aria-label={`Set ${j + 1} reps`} placeholder={String(s.tr)} value={draft(i, j, 'r', s)}
                    onChange={(ev) => setDrafts((d) => ({ ...d, [dk(i, j, 'r')]: ev.target.value }))} onBlur={() => drafts[dk(i, j, 'r')] !== undefined && commit(i, j)} />
                  <span className="small num row" style={{ gap: 4, color: '#C9CDD4', flexWrap: 'wrap' }}>{s.warm ? <span className="xs muted">warm-up</span> : pct}{pr && <span className="pr">{pr === 'e1rm' ? '1RM PR' : 'REP PR'}</span>}
                    {eff && <button type="button" className={'effort-tag ' + eff} disabled={done} aria-label={`Set ${setNo} rated ${eff}. Change rating`} onClick={() => setRateKey(rk)}>{{ easy: 'Easy', medium: 'Med', hard: 'Hard' }[eff]}</button>}</span>
                  <button type="button" aria-label={(s.done ? 'Undo set ' : 'Complete set ') + (j + 1)} className={'check' + (s.done ? ' done' : isNext ? ' next' : '')} onClick={() => toggleDone(i, j)}>
                    {(s.done || isNext) && <I d={Icon.check} size={18} color={s.done ? '#0B0C0E' : C.lime} w={3} />}
                  </button>
                </div>
                {isNext && (() => { const dw = drafts[dk(i, j, 'w')]; const pl = platesPerSide(dw ? wIn(parseFloat(dw)) : wv, e, g); return pl ? <div className="xs muted" style={{ paddingLeft: 36 }}>{pl.per.length ? <>Each side: <b style={{ color: 'var(--text)' }}>{pl.per.join(' + ')}</b> lb</> : 'Empty bar'} · {pl.bar} lb bar{!pl.exact ? ' · not exact with your plates' : ''}</div> : null; })()}
                {askEffort && (
                  <div className="effort-ask" role="group" aria-label={`Set ${setNo}: how many more reps could you have done?`}>
                    <div className="xs muted">Set {setNo}: how many more reps could you have done?</div>
                    <div className="effort-btns">
                      {(['easy', 'medium', 'hard'] as Effort[]).map((k) => (
                        <button key={k} type="button" className={'effort-btn ' + k + (eff === k ? ' on' : '')} onClick={() => rate(i, j, k)}>
                          <b>{{ easy: '3+', medium: '1–2', hard: '0' }[k]}</b><span>{{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }[k]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                </React.Fragment>
              );
            })}
            <ExerciseWrap ex={ex} done={done} programId={w.programId} g={g} onRate={(k) => rateExercise(i, k)} />
            {!done && <div className="row"><button type="button" className="btn sm" onClick={() => addSet(i)}>+ Set</button><button type="button" className="btn sm" onClick={() => removeSet(i)}>− Set</button></div>}
          </section>
        );
      })}

      {!done && <>
        <button type="button" className="btn lg" onClick={() => nav.go('library', { pickFor: w.id })}><I d={Icon.plus} size={16} />Add exercise</button>
        <div className="card col" style={{ gap: 8 }}>
          <div className="row">
            <button type="button" className="iconbtn" style={{ background: listening ? C.lime : undefined }} aria-label="Dictate a change" onClick={listen}><I d={Icon.mic} color={listening ? '#0B0C0E' : C.lime} /></button>
            <input className="input" placeholder='"add 3 sets of face pulls"' value={cmd} onChange={(e) => setCmd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runCmd(cmd)} aria-label="Workout command" />
            <button type="button" className="btn sm white" onClick={() => runCmd(cmd)}>Go</button>
          </div>
          {cmdMsg && <div className="xs" style={{ color: cmdMsg.startsWith('Added') || cmdMsg.startsWith('Swapped') ? C.lime : 'var(--muted)' }}>{cmdMsg}</div>}
        </div>
        <ConfirmButton label="Discard workout" confirmLabel="Tap again to discard all sets" onConfirm={discard} />
      </>}

      {rest && !done && (
        <div role="timer" aria-label="Rest timer" className={'restbar' + (restLeft === 0 ? ' ready' : '')}>
          <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" style={{ flex: 'none' }}><circle cx="28" cy="28" r="24" fill="none" stroke="#2C3519" strokeWidth="6" /><circle cx="28" cy="28" r="24" fill="none" stroke={C.lime} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 24 * (rest.total ? restLeft / rest.total : 0)} ${2 * Math.PI * 24}`} transform="rotate(-90 28 28)" /></svg>
          <div className="grow">
            <div className="xs b" style={{ letterSpacing: '0.06em', color: restLeft === 0 ? C.lime : 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{restLeft === 0 ? 'GO · ' : 'NEXT: '}{rest.label}</div>
            <div className="display num" style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.05 }}>{restLeft === 0 ? 'Go' : fmtMin(restLeft)}</div>
          </div>
          <button type="button" className="btn sm" aria-label="15 seconds less" onClick={() => adjustRest(-15)}>−15</button>
          <button type="button" className="btn sm" aria-label="15 seconds more" onClick={() => adjustRest(15)}>+15</button>
          <button type="button" className="btn sm white" onClick={stopRest}>{restLeft === 0 ? 'OK' : 'Skip'}</button>
        </div>
      )}

      {picIdx !== null && (() => { const pe = exById(w.ex[picIdx]?.exId); return pe ? <ImageSheet open onClose={() => setPicIdx(null)} k={exKey(pe.id)} name={pe.n} kind={kindOf(pe)} builtins={builtinUrls(pe.id)} /> : null; })()}
      <Sheet open={swapIdx !== null} onClose={() => setSwapIdx(null)} label="Swap exercise">
        {swapIdx !== null && <>
          <div className="b">Swap {exById(w.ex[swapIdx].exId)?.n}</div>
          <div className="xs muted">Same main muscle, using equipment in {g.name}.</div>
          <div className="col" style={{ gap: 0 }}>{similarExercises(w.ex[swapIdx].exId, g, 2).map((e) => (
            <button key={e.id} type="button" className="listrow" onClick={() => swapTo(swapIdx, e)}><div className="grow"><div>{e.n}</div><div className="xs muted">{e.eq}</div></div><span className="chev">›</span></button>
          ))}</div>
          <button type="button" className="btn" onClick={() => { setSwapIdx(null); nav.go('library', { pickFor: w.id, replaceIndex: swapIdx }); }}>Search all exercises</button>
        </>}
      </Sheet>
      <Sheet open={histIdx !== null} onClose={() => setHistIdx(null)} label="Exercise history">
        {histIdx !== null && <>
          <div className="b">{exById(w.ex[histIdx].exId)?.n}</div>
          {exHistory(w.ex[histIdx].exId, w.startedAt).slice(-6).reverse().map((h, k) => (
            <div key={k} className="listrow"><div className="grow"><div className="small">{fmtDate(h.date)}</div><div className="xs muted">{h.sets.map((s) => `${wDisp(s.w, false)}×${s.r}`).join('  ')}</div></div>
              <span className="small muted">{wDisp(Math.max(...h.sets.map((s) => (s.r || 0) <= 12 ? e1rm(s.w, s.r) : 0)))}</span></div>
          ))}
          {!exHistory(w.ex[histIdx].exId, w.startedAt).length && <div className="empty">No history yet.</div>}
        </>}
      </Sheet>
      <Sheet open={finishOpen} onClose={() => setFinishOpen(false)} label="Finish workout">
        <div className="display" style={{ fontSize: 22, fontWeight: 600 }}>Finish {w.title}?</div>
        <div className="grid3">
          <Stat l="Time" v={fmtMin(elapsed)} /><Stat l="Sets" v={`${doneSets}/${totalSets}`} /><Stat l="PRs" v={String(prs)} />
        </div>
        {doneSets < totalSets && <div className="xs muted">Unfinished sets are dropped.</div>}
        <NextTimeList w={w} g={g} />
        <button type="button" className="btn primary lg" onClick={finish}>Save workout</button>
        <button type="button" className="btn" onClick={() => setFinishOpen(false)}>Keep going</button>
      </Sheet>
    </div>
  );
}
const Stat = ({ l, v }: { l: string; v: string }) => <div style={{ background: 'var(--card2)', borderRadius: 12, padding: '10px 12px' }}><div className="xs muted">{l}</div><div className="b num" style={{ fontSize: 18 }}>{v}</div></div>;

const FEEL_LABEL: Record<Effort, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
// After an exercise's working sets: rate it Easy / Medium / Hard, and see what next time will ask for.
function ExerciseWrap({ ex, done, programId, g, onRate }: { ex: ExLog; done: boolean; programId: string; g: ReturnType<typeof activeGym>; onRate: (e: Effort) => void }) {
  const working = ex.sets.filter((s) => !s.warm);
  const doneW = working.filter((s) => s.done);
  if (!doneW.length) return null;
  const allDone = doneW.length === working.length;
  const rs = readSession(doneW);
  const nx = previewNext(ex, programId, g);
  const e = exById(ex.exId);
  const changed = rs.cutW || rs.shortR;
  return (
    <div className="col" style={{ gap: 8, padding: '10px 12px', borderRadius: 12, background: 'var(--card2)', border: allDone && !ex.feel && !done ? '1px solid #6F8A35' : '1px solid transparent' }}>
      {(allDone || ex.feel) && <>
        <div className="xs" style={{ color: ex.feel ? 'var(--muted)' : C.lime, fontWeight: 600 }}>{ex.feel ? `${e?.n || 'Exercise'} felt ${FEEL_LABEL[ex.feel].toLowerCase()}` : `How did ${e?.n || 'this'} feel overall?`}</div>
        <div className="effort-btns" role="group" aria-label="Overall effort for this exercise">
          {(['easy', 'medium', 'hard'] as Effort[]).map((k) => (
            <button key={k} type="button" disabled={done && !!ex.feel && ex.feel !== k} className={'effort-btn ' + k + (ex.feel === k ? ' on' : '')} onClick={() => onRate(k)}>
              <b>{FEEL_LABEL[k]}</b><span>{{ easy: '3+ reps left', medium: '1–2 left', hard: 'nothing left' }[k]}</span>
            </button>
          ))}
        </div>
      </>}
      {changed && <div className="xs" style={{ color: C.amber }}>{rs.cutW ? `Lowered ${wDisp(rs.fromW)} → ${wDisp(rs.workW)}` : 'Fewer reps than planned'} · saved for next time</div>}
      {nx && <div className="small"><span className="muted">Next time: </span><b className="num">{nx.w ? `${wDisp(nx.w)} × ${nx.r}` : `${nx.r} reps`}</b>{nx.note ? <span className="xs muted"> · {nx.note}</span> : null}</div>}
    </div>
  );
}

// Finish sheet: the changes each exercise will get next time.
function NextTimeList({ w, g }: { w: Workout; g: ReturnType<typeof activeGym> }) {
  const rows = w.ex.map((ex) => ({ ex, nx: previewNext(ex, w.programId, g), e: exById(ex.exId) })).filter((x) => x.nx && x.e);
  if (!rows.length) return null;
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="label" style={{ fontSize: 11 }}>Next time</div>
      {rows.map(({ ex, nx, e }, k) => (
        <div key={k} className="between small" style={{ gap: 8 }}>
          <span className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e!.n}{ex.feel ? <span className={'effort-tag ' + ex.feel} style={{ marginLeft: 6 }}>{FEEL_LABEL[ex.feel]}</span> : null}</span>
          <b className="num">{nx!.w ? `${wDisp(nx!.w)} × ${nx!.r}` : `${nx!.r} reps`}</b>
        </div>
      ))}
    </div>
  );
}
