import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.js';
import { useSpeechRecognition } from './hooks/useSpeechRecognition.js';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis.js';
import { useReminderAlerts } from './hooks/useReminderAlerts.js';
import Header from './components/Header.jsx';
import MicButton from './components/MicButton.jsx';
import PipelineSteps from './components/PipelineSteps.jsx';
import ManualInput from './components/ManualInput.jsx';
import ExampleChips from './components/ExampleChips.jsx';
import ExpenseTable from './components/ExpenseTable.jsx';
import ReminderList from './components/ReminderList.jsx';
import LlmSetup from './components/LlmSetup.jsx';
import UnderstoodPanel from './components/UnderstoodPanel.jsx';
import MailPanel from './components/MailPanel.jsx';

const IDLE = 'Tap the microphone and speak';

export default function App() {
  const [expenses, setExpenses] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [llm, setLlm] = useState(null);
  const [result, setResult] = useState(null);
  const [lang, setLang] = useState('en-IN');
  const [speakReplies, setSpeakReplies] = useState(true);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState(IDLE);
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  const speak = useSpeechSynthesis({ lang, enabled: speakReplies });

  const refresh = useCallback(async () => {
    const [e, r] = await Promise.all([api.listExpenses(), api.listReminders()]);
    setExpenses(e);
    setReminders(r);
  }, []);

  useEffect(() => {
    refresh().catch(() => setStatus('Cannot reach the server. Is it running on port 5000?'));
    api.llmStatus().then(setLlm).catch(() => {});
    const id = setInterval(() => refresh().catch(() => {}), 30000);
    return () => clearInterval(id);
  }, [refresh]);

  // The full voice loop: text -> server (understand + act) -> speak the reply
  const handleUtterance = useCallback(async (text) => {
    setTranscript(text);
    setReply('');
    setResult(null);
    setBusy(true);
    setStep(2);
    setStatus('Understanding…');
    try {
      const result = await api.processVoice(text);
      setStep(3);
      if (result.acted) {
        if ('Notification' in window && Notification.permission === 'default' && result.created.reminders.length) Notification.requestPermission();
        await refresh();
      }
      setResult(result);
      setReply(result.reply);
      setStatus(result.acted ? 'Saved' : 'Nothing to save');
      setStep(4);
      await speak(result.reply);
      setStep(5);
    } catch (err) {
      setReply(err.message);
      setStatus('Something went wrong');
      setStep(0);
    } finally {
      setBusy(false);
      setTimeout(() => { setStep(0); setStatus(IDLE); }, 1500);
    }
  }, [refresh, speak]);

  const { supported, listening, interim, error, start, stop } = useSpeechRecognition({ lang, onFinal: handleUtterance });

  useReminderAlerts({
    onFire: (r) => {
      const msg = `Reminder: ${r.task}`;
      setReply(msg);
      speak(msg);
      refresh();
    },
  });

  const onMic = () => {
    if (listening) return stop();
    window.speechSynthesis?.cancel();
    setStep(1);
    setStatus('Listening…');
    start();
  };

  const liveStatus = error || (!supported ? "Speech input isn't supported here. Use Chrome or Edge, or type below." : listening ? 'Listening…' : status);
  const shownText = listening ? interim : transcript;

  const toggleReminder = async (id, done) => { await api.updateReminder(id, { done }); refresh(); };
  const deleteReminder = async (id) => { await api.deleteReminder(id); refresh(); };
  const deleteExpense = async (id) => { await api.deleteExpense(id); refresh(); };
  const clearAll = async () => {
    if (window.confirm('Delete all expenses and reminders?')) { await api.clearAll(); refresh(); }
  };

  return (
    <main className="wrap">
      <Header llm={llm} />
      <LlmSetup llm={llm} onConnect={async (p, k, m) => setLlm(await api.connectLlm(p, k, m))} onDisconnect={async () => setLlm(await api.disconnectLlm())} />
      <div className="grid">
        <section className="card stage" aria-label="Voice input">
          <MicButton listening={listening} disabled={!supported || busy} onClick={onMic} />
          <div className="status" aria-live="polite">{liveStatus}</div>
          <PipelineSteps step={listening ? 1 : step} />
          <div className={`transcript ${shownText ? '' : 'empty'}`}>{shownText || 'Your words appear here…'}</div>
          {reply && <div className="reply" aria-live="polite">{reply}</div>}
          <UnderstoodPanel result={result} />
          <ManualInput busy={busy} onSubmit={(t) => { setStep(1); handleUtterance(t); }} />
          <ExampleChips disabled={busy} onPick={(t) => { setStep(1); handleUtterance(t); }} />
          <div className="row">
            <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Speech language">
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">हिन्दी</option>
              <option value="en-US">English (US)</option>
            </select>
            <label className="check">
              <input type="checkbox" checked={speakReplies} onChange={(e) => setSpeakReplies(e.target.checked)} /> Speak replies
            </label>
          </div>
        </section>

        <div className="right">
          <ExpenseTable expenses={expenses} onDelete={deleteExpense} onClear={clearAll} />
          <ReminderList reminders={reminders} onToggle={toggleReminder} onDelete={deleteReminder} />
          <MailPanel />
        </div>
      </div>
    </main>
  );
}
