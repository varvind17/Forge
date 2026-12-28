import React, { useMemo, useState } from 'react';
import { useNav } from '../nav';
import { useDB } from '../lib/store';
import { readGravl, applyGravl, GravlPreview } from '../lib/importGravl';
import { exById, searchExercises } from '../lib/exercises';
import { currentE1rm, weightFor, doneWorkouts } from '../lib/analytics';
import { Back, Sheet, I, Icon, wDisp, fmtDate, toast, C } from '../components/ui';

export default function ImportGravl() {
  const nav = useNav();
  useDB();
  const [pv, setPv] = useState<GravlPreview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [showMatched, setShowMatched] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof applyGravl> | null>(null);

  const onFile = async (f: File) => {
    setErr(null); setResult(null);
    try { const p = readGravl(await f.text()); setPv(p); setChoices({}); } catch (e: any) { setErr(e.message || 'Could not read that file.'); setPv(null); }
  };
  const lifts = pv ? pv.exercises.filter((x) => !x.cardio) : [];
  const chosen = (name: string, def: string | null) => choices[name] ?? def ?? 'new';
  const needs = lifts.filter((x) => x.match.how === 'new');
  const similar = lifts.filter((x) => x.match.how === 'similar');
  const exact = lifts.filter((x) => x.match.how === 'exact' || x.match.how === 'alias');
  const label = (c: string) => (c === 'new' ? 'Add as my own exercise' : c === 'skip' ? 'Skip' : exById(c)?.n || '?');
  const results = useMemo(() => (picking ? searchExercises(q || picking.split(' ').slice(-2).join(' '), { cats: ['strength', 'powerlifting'] }).slice(0, 40) : []), [picking, q]);
  const doImport = () => { const r = applyGravl(pv!, choices); setResult(r); toast(`Imported ${r.workouts} workouts`); };

  const estimates = useMemo(() => {
    if (!result) return [];
    const ids = new Set<string>();
    for (const w of doneWorkouts().slice().reverse()) for (const e of w.ex) ids.add(e.exId);
    return Array.from(ids).map((id) => ({ id, est: currentE1rm(id) })).filter((x) => x.est).slice(0, 20);
  }, [result]);

  const Row = ({ x }: { x: GravlPreview['exercises'][number] }) => {
    const c = chosen(x.name, x.match.exId);
    return (
      <button type="button" className="listrow" onClick={() => { setPicking(x.name); setQ(''); }}>
        <div className="grow"><div className="small b">{x.name}</div><div className="xs" style={{ color: c === 'new' ? C.amber : c === 'skip' ? 'var(--dim)' : C.lime }}>→ {label(c)}</div></div>
        <span className="xs muted">{x.sets} sets</span><span className="chev">›</span>
      </button>
    );
  };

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
          <div className="xs muted" style={{ paddingBottom: 6 }}>These are added as your own exercises unless you match them to one in the library.</div>
          {needs.map((x) => <Row key={x.name} x={x} />)}
        </section>}
        {similar.length > 0 && <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Matched by similar name ({similar.length})</span><span className="xs muted">Check these</span></div>
          {similar.map((x) => <Row key={x.name} x={x} />)}
        </section>}
        <section className="card tight">
          <button type="button" className="between" style={{ width: '100%', background: 'none', border: 0, padding: '12px 0', textAlign: 'left' }} onClick={() => setShowMatched(!showMatched)} aria-expanded={showMatched}>
            <span className="b">Matched ({exact.length})</span><span className="small muted">{showMatched ? 'Hide' : 'Show'}</span></button>
          {showMatched && exact.map((x) => <Row key={x.name} x={x} />)}
        </section>
        <button type="button" className="btn primary lg" onClick={doImport}>Import {pv.sessions.length} workouts</button>
      </>}

      {result && <>
        <div className="card col" style={{ borderColor: '#6F8A35', background: '#20241A' }}>
          <div className="b" style={{ color: C.lime }}>Imported</div>
          <div className="small">{result.workouts} workouts · {result.sets.toLocaleString()} sets{result.cardio ? ` · ${result.cardio} cardio sessions` : ''}{result.created ? ` · ${result.created} new exercises added` : ''}</div>
          <div className="xs muted" style={{ lineHeight: 1.45 }}>Your next workouts now start from this history. For each lift, Forge estimates your current 1-rep max from your last three sessions (counting GRAVL's Easy/Ideal/Hard effort as reps left in the tank), trims it a little if you haven't done the lift in 3+ weeks, and sets the weight so you finish with about 2 reps left.</div>
        </div>
        <section className="card tight">
          <div className="between" style={{ padding: '12px 0 4px' }}><span className="b">Estimated working weights</span><span className="xs muted">for 10 reps</span></div>
          {estimates.map(({ id, est }) => <div key={id} className="listrow">
            <div className="grow"><div className="small">{exById(id)?.n}</div><div className="xs muted">Est. 1RM {wDisp(Math.round(est!.e1rm))} · last {fmtDate(est!.lastDate, { month: 'short', day: 'numeric' })}{est!.days > 21 ? ' · adjusted for time off' : ''}</div></div>
            <span className="small b num">{wDisp(Math.floor(weightFor(est!.e1rm, 10) / 2.5) * 2.5)}</span></div>)}
        </section>
        <button type="button" className="btn primary lg" onClick={() => nav.tab('train')}>See my next workout</button>
      </>}

      <Sheet open={!!picking} onClose={() => setPicking(null)} label="Match exercise">
        {picking && <>
          <div className="b">Match “{picking}”</div>
          <label className="search"><I d={Icon.search} size={18} color="#9BA1AB" /><input autoFocus placeholder="Search the library" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" /></label>
          <div className="row"><button type="button" className="btn sm" onClick={() => { setChoices({ ...choices, [picking]: 'new' }); setPicking(null); }}>Add as my own</button>
            <button type="button" className="btn sm" onClick={() => { setChoices({ ...choices, [picking]: 'skip' }); setPicking(null); }}>Skip it</button></div>
          <div className="col" style={{ gap: 0 }}>{results.map((e) => <button key={e.id} type="button" className="listrow" onClick={() => { setChoices({ ...choices, [picking]: e.id }); setPicking(null); }}>
            <div className="grow"><div className="small">{e.n}</div><div className="xs muted">{e.eq}</div></div><span className="chev">›</span></button>)}</div>
        </>}
      </Sheet>
    </div>
  );
}
