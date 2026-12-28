import React, { useState } from 'react';
import { useNav } from '../nav';
import { setSettings, put, today, getDB } from '../lib/store';
import { Seg, Chips, wIn } from '../components/ui';
import { PROGRAMS } from '../lib/programs';
import { DIET_TYPES } from '../lib/nutrition';

export default function Welcome() {
  const nav = useNav();
  const st = getDB().settings;
  const [name, setName] = useState(st.name);
  const [units, setUnits] = useState<'lb' | 'kg'>(st.units);
  const [weight, setWeight] = useState('');
  const [exp, setExp] = useState(st.experience);
  const [diet, setDiet] = useState<string>(st.diet.type);
  const [program, setProgram] = useState(st.programId);
  const [gym, setGym] = useState(st.activeGymId);
  const finish = () => {
    setSettings({ name: name.trim(), units, experience: exp, programId: program, activeGymId: gym, diet: { ...getDB().settings.diet, type: diet as any } });
    const w = parseFloat(weight);
    if (w > 0) put('weights', { id: 'w' + today(), u: 0, date: today(), lb: units === 'kg' ? w * 2.20462 : w });
    nav.replace('home');
  };
  return (
    <div className="screen notab">
      <div>
        <div className="label" style={{ color: 'var(--lime)' }}>Welcome</div>
        <h1 className="h1" style={{ marginTop: 4 }}>Set up Forge</h1>
        <div className="sub" style={{ marginTop: 4 }}>A few basics. You can change all of this in Settings.</div>
      </div>
      <label className="col"><span className="label">Your name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" /></label>
      <div className="col"><span className="label">Units</span><Seg value={units} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={setUnits} label="Units" /></div>
      <label className="col"><span className="label">This morning's weight ({units})</span><input className="input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="Optional" /></label>
      <div className="col"><span className="label">Lifting experience</span><Seg value={exp} options={[['novice', 'Novice'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]} onChange={setExp} label="Experience" /></div>
      <div className="col"><span className="label">Where do you usually train?</span><Chips value={gym} onChange={setGym} options={Object.values(getDB().gyms).filter((g) => !g.del).map((g) => [g.id, g.name] as [string, string])} /></div>
      <div className="col"><span className="label">Program</span><Chips value={program} onChange={setProgram} options={PROGRAMS.map((p) => [p.id, p.name] as [string, string])} /></div>
      <div className="col"><span className="label">Diet type</span><Chips value={diet} onChange={setDiet} options={DIET_TYPES.map((d) => [d.id, d.label] as [string, string])} /></div>
      <button type="button" className="btn primary lg" onClick={finish}>Start</button>
      <button type="button" className="btn" onClick={() => { finish(); nav.go('importGravl'); }}>Start and import my GRAVL history</button>
    </div>
  );
}
