import React, { useState } from 'react';
import { useNav } from '../nav';
import { useDB, today } from '../lib/store';
import { rings, streak, cardioMinutes } from '../lib/daily';
import { dateAdd } from '../lib/analytics';
import { ActivityRings, Back, C } from '../components/ui';

export default function RingsScreen() {
  const nav = useNav();
  const db = useDB();
  const st = db.settings;
  const d = today();
  const r = rings(d);
  const [month, setMonth] = useState(d.slice(0, 7));
  const first = new Date(month + '-01T12:00:00');
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const stats = cells.filter(Boolean).filter((x) => x! <= d).map((x) => rings(x!));
  const closed = stats.filter((x) => x.closed).length;
  const dietAvg = stats.length ? Math.round((stats.reduce((a, x) => a + x.diet, 0) / stats.length) * 100) : 0;
  const shift = (n: number) => { const x = new Date(first); x.setMonth(x.getMonth() + n); setMonth(x.toISOString().slice(0, 7)); };
  const Leg = ({ c, n, v, s, go }: { c: string; n: string; v: string; s: string; go?: string }) => (
    <button type="button" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => go && nav.go(go)}>
      <div className="row" style={{ gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: c }} /><span className="small b">{n}</span></div>
      <div className="display b" style={{ fontSize: 20, color: c }}>{v}</div><div className="xs muted">{s}</div>
    </button>
  );
  return (
    <div className="screen fadein">
      <Back onClick={nav.back} label="Home" />
      <h1 className="h1">Rings</h1>
      <section className="card row" style={{ gap: 18 }}>
        <ActivityRings size={150} train={r.train} cardio={r.cardio} diet={r.diet} label="Today's rings" />
        <div className="grow col" style={{ gap: 10 }}>
          <Leg c={C.lime} n="Train" v={r.train ? 'Done' : '0 / 1'} s="Any lift, or 15+ min of yoga" go="train" />
          <Leg c={C.orange} n="Cardio" v={`${cardioMinutes(d)} / ${st.cardio.dailyTarget} min`} s="Zone 2 or intervals" go="cardio" />
          <Leg c={C.blue} n="Diet" v={`${Math.round(r.diet * 100)}%`} s="From your macro rings ›" go="eat" />
        </div>
      </section>
      <div className="grid3">
        <div className="card" style={{ padding: 12 }}><div className="xs muted">All 3 closed</div><div className="b" style={{ fontSize: 18 }}>{closed} days</div></div>
        <div className="card" style={{ padding: 12 }}><div className="xs muted">Streak</div><div className="b" style={{ fontSize: 18 }}>{streak()} days</div></div>
        <div className="card" style={{ padding: 12 }}><div className="xs muted">Diet ring avg</div><div className="b" style={{ fontSize: 18 }}>{dietAvg}%</div></div>
      </div>
      <section className="card col">
        <div className="between">
          <button type="button" className="iconbtn" style={{ width: 36, height: 36 }} aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
          <span className="b">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
          <button type="button" className="iconbtn" style={{ width: 36, height: 36 }} aria-label="Next month" disabled={month >= d.slice(0, 7)} onClick={() => shift(1)}>›</button>
        </div>
        <div className="cal xs muted" style={{ textAlign: 'center' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i}>{x}</span>)}</div>
        <div className="cal">
          {cells.map((c, i) => {
            if (!c) return <span key={i} />;
            const future = c > d; const rr = future ? { train: 0, cardio: 0, diet: 0 } : rings(c);
            return <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, opacity: future ? 0.35 : 1 }}>
              <ActivityRings size={38} train={rr.train} cardio={rr.cardio} diet={rr.diet} label={c} />
              <span className="xs" style={{ color: c === d ? C.lime : 'var(--muted)', fontWeight: c === d ? 700 : 400 }}>{+c.slice(8)}</span>
            </div>;
          })}
        </div>
      </section>
      <div className="infobox"><div className="b" style={{ color: 'var(--text)', marginBottom: 4 }}>How the rings fill</div>Train closes with any finished lift or 15+ minutes of yoga. Cardio fills toward your daily cardio target ({st.cardio.dailyTarget} min). Diet blends your four macro rings: protein counts 40%, and fiber, carbs and fat 20% each, each capped at full; going more than 10% over your calorie target holds it at 90%.</div>
    </div>
  );
}
