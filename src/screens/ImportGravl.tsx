import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB, put } from '../lib/store';
import { readGravl, applyGravl, GravlPreview, Choice, NewEx, guessMuscles, suggestMatches } from '../lib/importGravl';
import { exById, exByName, searchExercises, MUSCLES, muscleLabel } from '../lib/exercises';
import { currentE1rm, weightFor, doneWorkouts } from '../lib/analytics';
import { Back, Sheet, I, Icon, wDisp, fmtDate, toast, C, Chips } from '../components/ui';

const EQ: [string, string][] = [['barbell', 'Barbell'], ['dumbbell', 'Dumbbell'], ['machine', 'Machine'], ['cable', 'Cable'], ['kettlebells', 'Kettlebell'], ['body only', 'Bodyweight'], ['bands', 'Band']];

export default function ImportGravl() {
  const nav = useNav();
  useDB();
  const [pv, setPv] = useState<GravlPreview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [draft, setDraft] = useState<NewEx | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [showMatched, setShowMatched] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof applyGravl> | null>(null);

  const onFile = async (f: File) => {
    setErr(null); setResult(null);
    try { const p = readGravl(await f.text()); setPv(p); setChoices({}); } catch (e: any) { setErr(e.message || 'Could not read that file.'); setPv(null); }
  };
  const lifts = pv ? pv.exercises.filter((x) => !x.cardio) : [];
  const chosen = (name: string, def: string | null): Choice => choices[name] ?? def ?? 'new';
  const asNew = (name: string, c: Choice): NewEx | null => (c === 'new' ? { n: name, ...guessMuscles(name) } : typeof c === 'object' ? c : null);
  const open = (name: string) => { setPicking(name); setQ(''); const c = chosen(name, lifts.find((x) => x.name === name)?.match.exId ?? null); setDraft(asNew(name, c) || { n: name, ...guessMuscles(name) }); };
  const choose = (c: Choice) => { setChoices({ ...choices, [picking!]: c }); setPicking(null); };
  // Adding a new exercise creates it in your library right away; that row then counts as matched.
  const addNew = (spec: NewEx) => {
    const existing = exByName(spec.n);
    const id = existing?.id || 'cx_gravl_' + spec.n.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    if (!existing) put('customEx', { id, u: 0, n: spec.n, p: spec.p, s: spec.s, eq: spec.eq, c: 'strength', i: 'Imported from GRAVL. Add your own how-to notes here.', m: spec.m, needs: [] });
    choose(id);
    toast(existing ? `Matched to ${existing.n}` : `Added ${spec.n} to your exercises`);
  };
  const decided = (name: string) => name in choices;
  const needs = lifts.filter((x) => !decided(x.name) && x.match.how === 'new');
  const similar = lifts.filter((x) => !decided(x.name) && x.match.how === 'similar');
  const yours = lifts.filter((x) => decided(x.name));
  const exact = lifts.filter((x) => !decided(x.name) && (x.match.how === 'exact' || x.match.how === 'alias'));
  const label = (name: string, c: Choice) => {
    const nw = asNew(name, c);
    if (nw) return { t: `＋ New exercise · ${nw.p.map(muscleLabel).join(', ') || 'no muscle set'} · ${EQ.find((x) => x[0] === nw.eq)?.[1] || nw.eq}`, col: C.amber };
    if (c === 'skip') return { t: 'Skipped', col: 'var(--dim)' };
    { const e = exById(c as string); return { t: `✓ ${e?.n || '?'}${e?.custom ? ' · in your exercises' : ''}`, col: C.lime }; }
  };
  const suggestions = useMemo(() => (picking ? suggestMatches(picking) : []), [picking]);
  const results = useMemo(() => {
    if (!q.trim()) return [];
    const r = searchExercises(q, { cats: ['strength', 'powerlifting'] });
    return (r.length ? r : suggestMatches(q, 15)).slice(0, 30);
  }, [q]);
  const doImport = () => { const r = applyGravl(pv!, choices); setResult(r); toast(`Imported ${r.workouts} workouts`); };

  const estimates = useMemo(() => {
    if (!result) return [];
    const ids = new Set<string>();
    for (const w of doneWorkouts().slice().reverse()) for (const e of w.ex) ids.add(e.exId);
    return Array.from(ids).map((id) => ({ id, est: currentE1rm(id) })).filter((x) => x.est).slice(0, 20);
  }, [result]);

  const Row = ({ x }: { x: GravlPreview['exercises'][number] }) => {
    const l = label(x.name, chosen(x.name, x.match.exId));
    return (
      <button type="button" className="listrow" onClick={() => open(x.name)}>
        <div className="grow"><div className="small b">{x.name}</div><div className="xs" style={{ color: l.col }}>{l.t}</div></div>
        <span className="xs muted">{x.sets} sets</span><span className="chev">›</span>
      </button>
    );
  };
  const cur = picking ? chosen(picking, lifts.find((x) => x.name === picking)?.match.exId ?? null) : null;
  const ExRow = ({ e }: { e: ReturnType<typeof exById> & {} }) => (
    <button type="button" className="listrow" onClick={() => choose(e.id)}>
      <div className="grow"><div className="small">{e.n}</div><div className="xs muted">{e.p.map(muscleLabel).join(', ')} · {e.eq}{e.custom ? ' · yours' : ''}</div></div>
      {cur === e.id ? <span className="small" style={{ color: C.lime }}>✓</span> : <span className="chev">›</span>}
    </button>
  );

  return (
    <div className="screen fadein">
      <Back onClick={nav.back} label="Settings" />
      <h1 className="h1">Import from GRAVL</h1>
      {!result && <div className="card col" style={{ gap: 8 }}>
        <div className="small" style={{ lineHeight: 1.5 }}>1. In GRAVL, open <b>Profile → Export Data</b>.<br />2. Save the file to <b>Files</b> (or AirDrop or email it to yourself).<br />3. Choose it here.</div>
        <label className="btn primary lg" style={{ cursor: 'pointer' }}>Choose GRAVL export (.csv)
          <input type="file" accept=".csv,text/csv,text/plain" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
        <div className="xs muted">Importing again later is safe: the same workouts are updated, not duplicated.</div>
      </div>}
      {err && <div className="warnbox">{err}</div>}

      {pv && !result && <>
        <div className="grid2">
          <div className="card" style={{ padding: 12 }}><div className="xs muted">Workouts</div><div className="b" style={{ fontSize: 20 }}>{pv.sessions.length}</div></div>
          <div className="card" style={{ padding: 12 }}><div className="xs muted">Sets</div><div className="b" style={{ fontSize: 20 }}>{pv.setCount.toLocaleString()}</div></div>
        </div>
        <div className="small muted">{fmtDate(pv.from, { month: 'short', day: 'numeric', year: 'numeric' })} – {fmtDate(pv.to, { month: 'short', day: 'numeric', year: 'numeric' })} · weights in {pv.unit}{pv.exercises.some((x) => x.cardio) ? ` · ${pv.exercises.filter((x) => x.cardio).map((x) => x.name).join(', ')} go to cardio` : ''}</div>

        {needs.length > 0 && <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Not in the library ({needs.length})</span><span className="xs muted">Tap to match</span></div>
          <div className="xs muted" style={{ paddingBottom: 6 }}>Tap each one to match it to a library exercise, or to check how it will be added as your own.</div>
          {needs.map((x) => <Row key={x.name} x={x} />)}
        </section>}
        {similar.length > 0 && <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Matched by similar name ({similar.length})</span><span className="xs muted">Check these</span></div>
          {similar.map((x) => <Row key={x.name} x={x} />)}
        </section>}
        {yours.length > 0 && <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Matched by you ({yours.length})</span><span className="xs muted">Tap to change</span></div>
          {yours.map((x) => <Row key={x.name} x={x} />)}
        </section>}
        <section className="card tight">
          <button type="button" className="between" style={{ width: '100%', background: 'none', border: 0, padding: '12px 0', textAlign: 'left' }} onClick={() => setShowMatched(!showMatched)} aria-expanded={showMatched}>
            <span className="b">Matched automatically ({exact.length})</span><span className="small muted">{showMatched ? 'Hide' : 'Show'}</span></button>
          {showMatched && exact.map((x) => <Row key={x.name} x={x} />)}
        </section>
        <button type="button" className="btn primary lg" onClick={doImport}>Import {pv.sessions.length} workouts</button>
      </>}

      {result && <>
        <div className="card col" style={{ borderColor: '#6F8A35', background: '#20241A' }}>
          <div className="b" style={{ color: C.lime }}>Imported</div>
          <div className="small">{result.workouts} workouts · {result.sets.toLocaleString()} sets{result.cardio ? ` · ${result.cardio} cardio sessions` : ''}{result.created ? ` · ${result.created} new exercises added` : ''}</div>
          <div className="xs muted" style={{ lineHeight: 1.45 }}>Your next workouts now start from this history. For each lift, Forge estimates your current 1-rep max from your last three sessions (counting GRAVL's Easy/Ideal/Hard effort as reps left in the tank), trims it a little if you haven't done the lift in 3+ weeks, and sets the weight so you finish with about 2 reps left. Lifts you haven't done start from your most similar one (e.g. dumbbell incline press from your barbell bench), and sets and reps lean toward what you usually do.</div>
        </div>
        {result.newIds.length > 0 && <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Added to your exercises</span><span className="xs muted">Tap to edit</span></div>
          {result.newIds.map((id) => { const e = exById(id); return e && <button key={id} type="button" className="listrow" onClick={() => nav.go('customExercise', { id })}>
            <div className="grow"><div className="small">{e.n}</div><div className="xs muted">{e.p.map(muscleLabel).join(', ')} · {e.eq}</div></div><span className="chev">›</span></button>; })}
        </section>}
        <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Estimated working weights</span><span className="xs muted">for 10 reps</span></div>
          {estimates.map(({ id, est }) => <div key={id} className="listrow">
            <div className="grow"><div className="small">{exById(id)?.n}</div><div className="xs muted">Est. 1RM {wDisp(Math.round(est!.e1rm))} · last {fmtDate(est!.lastDate, { month: 'short', day: 'numeric' })}{est!.days > 21 ? ' · adjusted for time off' : ''}</div></div>
            <span className="small b num">{wDisp(Math.floor(weightFor(est!.e1rm, 10) / 2.5) * 2.5)}</span></div>)}
        </section>
        <button type="button" className="btn primary lg" onClick={() => nav.tab('train')}>See my next workout</button>
      </>}

      <Sheet open={!!picking} onClose={() => setPicking(null)} label="Match exercise">
        {picking && draft && <>
          <div><div className="b">{picking}</div><div className="xs muted">Pick the same exercise from the library, or add it as a new one.</div></div>
          {suggestions.length > 0 && <div className="col" style={{ gap: 0 }}><div className="label">Closest in the library</div>{suggestions.map((e) => <ExRow key={e.id} e={e} />)}</div>}
          <label className="search"><I d={Icon.search} size={18} color="#9BA1AB" /><input placeholder="Search all exercises" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" /></label>
          {q.trim() && <div className="col" style={{ gap: 0 }}>{results.length ? results.map((e) => <ExRow key={e.id} e={e} />) : <div className="small muted">No matches. Add it as a new exercise below.</div>}</div>}
          <div className="card col" style={{ gap: 10, background: '#17191E' }}>
            <div className="b">Add as a new exercise</div>
            <label className="col"><span className="label">Name</span><input className="input" value={draft.n} onChange={(e) => setDraft({ ...draft, n: e.target.value })} /></label>
            <div className="col"><span className="label">Main muscles</span><Chips multi value={draft.p} onChange={(v: string[]) => setDraft({ ...draft, p: v })} options={MUSCLES.map((m) => [m.id, m.label] as [string, string])} /></div>
            <div className="col"><span className="label">Equipment</span><Chips value={draft.eq} onChange={(v: string) => setDraft({ ...draft, eq: v })} options={EQ} /></div>
            <div className="col"><span className="label">Movement</span><Chips value={draft.m} onChange={(v: string) => setDraft({ ...draft, m: v })} options={[['c', 'Compound'], ['i', 'Isolation']]} /></div>
            <button type="button" className="btn primary" disabled={!draft.n.trim() || !draft.p.length}
              onClick={() => addNew({ ...draft, n: draft.n.trim(), s: draft.s.filter((m) => !draft.p.includes(m)) })}>
              Add as new exercise</button>
            {!draft.p.length && <div className="xs" style={{ color: C.amber }}>Pick at least one main muscle.</div>}
          </div>
          <button type="button" className="btn" onClick={() => choose('skip')}>Don't import this exercise</button>
        </>}
      </Sheet>
    </div>
  );
}
