import { effortOf } from '../lib/programs';
import React from 'react';
import { useNav } from '../nav';
import { useDB, remove } from '../lib/store';
import { doneWorkouts, e1rm } from '../lib/analytics';
import { exById } from '../lib/exercises';
import { Thumb } from '../components/thumb';
import { exKey, builtinUrls, kindOf } from '../lib/images';
import { Back, ListRow, wDisp, fmtDate, fmtMin, ConfirmButton } from '../components/ui';

export default function History() {
  const nav = useNav();
  useDB();
  const ws = doneWorkouts().slice().reverse();
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <h1 className="h1">Past workouts</h1>
      {!ws.length && <div className="empty">Finished workouts show up here.</div>}
      <div className="col" style={{ gap: 0 }}>
        {ws.map((w) => {
          const sets = w.ex.reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warm).length, 0);
          return <ListRow key={w.id} title={w.title} sub={`${fmtDate(w.date)} · ${w.endedAt ? fmtMin((w.endedAt - w.startedAt) / 1000) : ''} · ${sets} sets`} onClick={() => nav.go('workoutView', { id: w.id })} />;
        })}
      </div>
    </div>
  );
}
export function WorkoutView({ id }: { id: string }) {
  const nav = useNav();
  const db = useDB();
  const w = db.workouts[id];
  if (!w || w.del) return <div className="screen"><Back onClick={nav.back} /><div className="empty">Not found.</div></div>;
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <div><h1 className="h1">{w.title}</h1><div className="sub">{fmtDate(w.date)}{w.endedAt ? ` · ${fmtMin((w.endedAt - w.startedAt) / 1000)}` : ''}</div></div>
      {w.ex.map((e, i) => {
        const ex = exById(e.exId);
        return <section key={i} className="card col" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 10 }}>{ex && <Thumb k={exKey(ex.id)} builtin={builtinUrls(ex.id)[0]} kind={kindOf(ex)} size={40} />}<div className="b grow">{ex?.n}</div>{e.feel && <span className={'effort-tag ' + e.feel}>{{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }[e.feel]}</span>}</div>
          {e.sets.map((s, j) => <div key={j} className="between small"><span className="muted">{s.warm ? 'Warm-up' : `Set ${e.sets.slice(0, j + 1).filter((x) => !x.warm).length}`}{!s.warm && effortOf(s.rir) ? ` · ${{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }[effortOf(s.rir)!]}` : ''}</span><span className="num">{!s.warm && s.tw != null && s.w != null && s.w < s.tw - 1e-9 ? <span style={{ color: '#F2C14E' }}>↓ </span> : null}{wDisp(s.w)} × {s.r}{!s.warm && s.tr && (s.r || 0) < s.tr ? <span className="muted">/{s.tr}</span> : null}{(s.r || 0) <= 12 && s.w ? <span className="muted"> · e1RM {wDisp(e1rm(s.w, s.r), false)}</span> : null}</span></div>)}
        </section>;
      })}
      <div className="row"><button type="button" className="btn" onClick={() => nav.go('workout', { id: w.id })}>Edit sets</button>
        <ConfirmButton label="Delete" onConfirm={() => { remove('workouts', w.id); nav.back(); }} /></div>
    </div>
  );
}
