import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'am' : 'pm'}`;
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const pick = (p) => ({ email: p.email, remindersEnabled: p.remindersEnabled, weeklyEnabled: p.weeklyEnabled, weeklyDay: p.weeklyDay, weeklyHour: p.weeklyHour });

export default function MailPanel() {
  const [mail, setMail] = useState(null);   // { mode, ready, host }
  const [saved, setSaved] = useState(null); // what the server has
  const [form, setForm] = useState(null);   // what is on screen
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState(null);   // { ok, text }

  useEffect(() => {
    api.mailStatus()
      .then((s) => { setMail(s.mail); setSaved(pick(s.prefs)); setForm(pick(s.prefs)); })
      .catch((e) => setNote({ ok: false, text: e.message }));
  }, []);

  const dirty = useMemo(() => form && saved && JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  if (!form) return (
    <section className="card" aria-label="Email"><div className="card-head"><h2>Email</h2></div>
      <p className="hint" role={note ? 'alert' : undefined}>{note ? note.text : 'Loading…'}</p></section>
  );

  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setNote(null); };
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  const run = (name, fn, done) => async () => {
    setBusy(name); setNote(null);
    try { const r = await fn(); setNote({ ok: true, text: done(r) }); }
    catch (e) { setNote({ ok: false, text: e.message }); }
    finally { setBusy(''); }
  };

  const save = run('save', async () => {
    const s = await api.saveMail({ ...form, email: form.email.trim(), timeZone });
    setMail(s.mail); setSaved(pick(s.prefs)); setForm(pick(s.prefs));
  }, () => 'Saved.');
  const sendTest = run('test', api.sendTestMail, (r) => r.mode === 'dry-run' ? 'Dry run: the test email was printed in the server console.' : `Test email sent to ${r.to}.`);
  const sendWeekly = run('weekly', api.sendWeeklyNow, (r) => r.mode === 'dry-run' ? 'Dry run: the summary was printed in the server console.' : `This week's summary was sent to ${r.to}.`);

  const pillClass = mail.mode === 'smtp' ? 'ready' : mail.mode === 'dry-run' ? 'dry' : 'off';
  const pillText = mail.mode === 'smtp' ? `Sending through ${mail.host || 'SMTP'}` : mail.mode === 'dry-run' ? 'Dry run, nothing is sent' : 'Mail server not set up';
  // Test/summary buttons use the SAVED address, so they stay disabled while edits are unsaved.
  const canSend = mail.ready && saved.email && !dirty && !busy;

  return (
    <section className="card" aria-label="Email">
      <div className="card-head"><h2>Email</h2><span className={`pill ${pillClass}`}>{pillText}</span></div>

      {mail.mode === 'off' && (
        <p className="setup">
          To send real emails, add <code>SMTP_HOST</code>, <code>SMTP_USER</code> and <code>SMTP_PASS</code> to <code>server/.env</code> and restart.
          To try it without an account, set <code>MAIL_DRY_RUN=true</code>.
        </p>
      )}

      <div className="mail-form" style={mail.mode === 'off' ? { marginTop: 16 } : undefined}>
        <div className="field">
          <label htmlFor="mail-to">Send emails to</label>
          <input id="mail-to" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@example.com" autoComplete="email" />
          {form.email && !emailOk && <span className="err" role="alert">Enter a full address, like you@example.com.</span>}
        </div>

        <div className={`opt ${form.remindersEnabled ? '' : 'off-state'}`}>
          <input id="mail-rem" type="checkbox" checked={form.remindersEnabled} onChange={(e) => set({ remindersEnabled: e.target.checked })} />
          <div className="opt-body">
            <label htmlFor="mail-rem"><b>Email me when a reminder is due</b></label>
            <span>Sent from the server at the due time, even if this page is closed.</span>
          </div>
        </div>

        <div className={`opt ${form.weeklyEnabled ? '' : 'off-state'}`}>
          <input id="mail-week" type="checkbox" checked={form.weeklyEnabled} onChange={(e) => set({ weeklyEnabled: e.target.checked })} />
          <div className="opt-body">
            <label htmlFor="mail-week"><b>Email me a weekly spending summary</b></label>
            <span>Totals, daily and category breakdown, biggest expenses and reminders coming up, for the last 7 days.</span>
            <div className="opt-when">
              <select aria-label="Day of the week" value={form.weeklyDay} disabled={!form.weeklyEnabled} onChange={(e) => set({ weeklyDay: Number(e.target.value) })}>
                {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
              <select aria-label="Time of day" value={form.weeklyHour} disabled={!form.weeklyEnabled} onChange={(e) => set({ weeklyHour: Number(e.target.value) })}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
              <span className="hint" style={{ alignSelf: 'center' }}>{timeZone}</span>
            </div>
          </div>
        </div>

        <div className="mail-actions">
          <button className="btn" onClick={save} disabled={!dirty || busy || (form.email && !emailOk)}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button>
          <button className="btn ghost" onClick={sendTest} disabled={!canSend}>{busy === 'test' ? 'Sending…' : 'Send a test email'}</button>
          <button className="btn ghost" onClick={sendWeekly} disabled={!canSend}>{busy === 'weekly' ? 'Sending…' : 'Send this week now'}</button>
          <a className="btn ghost" href={api.weeklyPreviewUrl} target="_blank" rel="noreferrer">Preview summary</a>
        </div>

        {dirty && <span className="hint">Save your changes to send a test.</span>}
        {note && <div className={`notice ${note.ok ? 'ok' : 'bad'}`} role={note.ok ? 'status' : 'alert'}>{note.text}</div>}
      </div>
    </section>
  );
}
