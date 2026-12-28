import React, { useState } from 'react';
import { useNav } from '../nav';
import { useDB, getSecrets, setSecrets } from '../lib/store';
import { importHealth, latestHealth, METRICS, MetricId, hashText, ImportSummary } from '../lib/health';
import { dropboxConnected, syncNow } from '../lib/dropbox';
import { Back, toast, C, fmtDate } from '../components/ui';

const LINES: [string, string, string][] = [
  ['rhr', 'Resting Heart Rate', 'last 90 days'],
  ['vo2', 'Cardio Fitness (VO₂ max)', 'last 365 days'],
  ['hrv', 'Heart Rate Variability', 'last 90 days'],
  ['exercise', 'Exercise Minutes', 'last 90 days, Group By Day'],
  ['steps', 'Steps', 'last 90 days, Group By Day'],
  ['weight', 'Weight (optional)', 'last 90 days'],
];

export default function Health() {
  const nav = useNav();
  useDB();
  const [text, setText] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [last, setLast] = useState<ImportSummary | null>(null);
  const at = getSecrets().healthAt;
  const run = (t: string) => {
    if (!t.trim()) { toast('Nothing to import'); return; }
    const r = importHealth(t);
    setSecrets({ healthHash: hashText(t), healthAt: Date.now() });
    setLast(r);
    toast(r.days || r.workouts ? `Imported ${r.days} days${r.workouts ? `, ${r.workouts} workouts` : ''}` : "Couldn't read any Health data from that");
  };
  const paste = async () => {
    // Home-screen web apps on iPhone sometimes get an empty clipboard back; fall back to a box you paste into.
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) { run(t); return; }
    } catch {}
    setShowPaste(true);
    toast('Long-press the box below and tap Paste');
  };
  const file = async (f: File) => run(await f.text());
  const latest = (Object.keys(METRICS) as MetricId[]).filter((m) => m !== 'weight').map((m) => [m, latestHealth(m)] as const).filter(([, v]) => v);

  return (
    <div className="screen fadein">
      <Back onClick={nav.back} />
      <h1 className="h1">Apple Health</h1>
      <div className="infobox" style={{ lineHeight: 1.5 }}>Web apps can't read Apple Health directly, so a Shortcut on your iPhone reads it and passes it to Forge. You set it up once. After that it can run each morning on its own, and Forge picks it up on its next sync.</div>

      <section className="card col" style={{ gap: 10 }}>
        <div className="b">Import now</div>
        <div className="small muted">{at ? `Last import ${fmtDate(new Date(at).toISOString().slice(0, 10), { month: 'short', day: 'numeric' })} at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Nothing imported yet.'}</div>
        <button type="button" className="btn primary lg" onClick={paste}>Paste from Shortcut</button>
        <div className="row">
          <label className="btn grow" style={{ cursor: 'pointer' }}>Choose file<input type="file" accept=".txt,.csv,.json,text/plain,application/json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && file(e.target.files[0])} /></label>
          {dropboxConnected() && <button type="button" className="btn grow" onClick={() => { setSecrets({ healthHash: undefined }); syncNow().then(() => toast('Checked Dropbox')); }}>Check Dropbox</button>}
        </div>
        {!showPaste ? <button type="button" className="back" onClick={() => setShowPaste(true)}>Paste text by hand instead ›</button> : <>
          <textarea className="input" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'rhr;Dec 28, 2026 at 6:58 AM;54\nvo2;Dec 27, 2026 at 5:10 PM;44.8'} aria-label="Health data text" />
          <button type="button" className="btn" onClick={() => run(text)}>Import text</button>
        </>}
        {last && <div className="small" style={{ color: last.days || last.workouts ? C.lime : C.amber, lineHeight: 1.45 }}>
          {last.days || last.workouts ? <>Read {last.days} days of {last.metrics.map((m) => METRICS[m].label.toLowerCase()).join(', ')}{last.workouts ? ` and ${last.workouts} cardio workouts` : ''}{last.weights ? `; ${last.weights} weigh-ins added to days you hadn't logged` : ''}.</> : 'No Health lines found. Check the Shortcut matches the steps below.'}
          {last.skipped > 0 && <span className="muted"> {last.skipped} line{last.skipped === 1 ? '' : 's'} couldn't be read.</span>}
        </div>}
      </section>

      {latest.length > 0 && <section className="card col" style={{ gap: 0 }}>
        <div className="b" style={{ marginBottom: 4 }}>Latest values</div>
        {latest.map(([m, v]) => <div key={m} className="listrow"><span className="grow small">{METRICS[m].label}</span><span className="small num"><b>{METRICS[m].digits ? v!.value.toFixed(METRICS[m].digits) : Math.round(v!.value).toLocaleString()}</b> <span className="muted">{METRICS[m].unit} · {fmtDate(v!.date, { month: 'short', day: 'numeric' })}</span></span></div>)}
        <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => nav.go('stats', { tab: 'cardio' })}>See charts</button>
      </section>}

      <section className="card col" style={{ gap: 10 }}>
        <div className="b">Set up the Shortcut (once)</div>
        <ol className="small" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <li>Open the <b>Shortcuts</b> app, tap <b>+</b>, and name it <b>Forge Health</b>.</li>
          <li>Add <b>Find Health Samples</b>. Set <i>Type</i> to <b>Resting Heart Rate</b>, add the filter <i>Start Date is in the last 90 days</i>, and sort by <i>Start Date</i>.</li>
          <li>Add <b>Repeat with Each</b> (it uses the Health Samples). Inside it, add a <b>Text</b> action and type <code>rhr;</code> then insert the <i>Repeat Item</i> variable, tap it and choose <b>Start Date</b>. Type a semicolon, insert <i>Repeat Item</i> again and choose <b>Value</b>. It should read <code>rhr;Start Date;Value</code>.</li>
          <li>Still inside the repeat, add <b>Add to Variable</b> and name the variable <b>Lines</b>.</li>
          <li>Repeat steps 2–4 for each row below. Long-press the Find Health Samples action and choose <b>Duplicate</b> to save time. Change the Type and the first word of the Text each time:
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', marginTop: 6 }}>
              {LINES.map(([k, type, note]) => <React.Fragment key={k}><code>{k};</code><span>{type} <span className="muted">· {note}</span></span></React.Fragment>)}
            </div>
            <div className="xs muted" style={{ marginTop: 4 }}>If Find Health Samples shows <i>Group By</i>, set it to <b>Day</b> for steps and exercise minutes. It makes the Shortcut much faster.</div></li>
          <li>After the last repeat, add <b>Combine Text</b>: combine <i>Lines</i> with <b>New Lines</b>.</li>
          <li>Add <b>Copy to Clipboard</b>. Then run the Shortcut once, allow Health access, come back here, and tap <b>Paste from Shortcut</b>.</li>
        </ol>
        <div className="b" style={{ marginTop: 6 }}>Make it automatic (optional)</div>
        <ol className="small" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <li>With the Dropbox app installed, add <b>Save File</b> after Combine Text. Turn off <i>Ask Where to Save</i>, pick the folder <b>Dropbox › Apps › {'<'}your Forge app name{'>'}</b>, set the subpath to <code>health.txt</code>, and turn on <i>Overwrite If File Exists</i>.</li>
          <li>In Shortcuts → <b>Automation</b> → <b>+</b>, pick <b>Time of Day</b> (e.g. 7:30 AM, daily), choose <b>Run Immediately</b>, and select <b>Forge Health</b>.</li>
          <li>Forge reads <code>health.txt</code> every time it syncs, so new numbers show up when you open the app.</li>
        </ol>
        <div className="xs muted" style={{ lineHeight: 1.45 }}>iPhone keeps Health data locked while the phone is locked, so pick a time you've usually unlocked it. Importing the same data twice doesn't create duplicates. Exported files from the <i>Health Auto Export</i> app (JSON) work with Choose file too, including its workouts.</div>
      </section>
    </div>
  );
}
