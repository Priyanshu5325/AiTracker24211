// Orchestrates: understand -> act -> reply. This is the core of the app.
import { db } from '../db.js';
import { getLlm, PROVIDER_LABELS, rememberModel } from './llm/settings.js';
import { extractIntent } from './llm/index.js';
import { offlineParse } from './offlineParser.js';
import { buildSnapshot } from './snapshot.js';

function describe(created) {
  const bits = [];
  const { expenses, reminders } = created;
  if (expenses.length === 1) bits.push(`${expenses[0].note.toLowerCase()} for ${expenses[0].amount} rupees saved`);
  else if (expenses.length > 1) bits.push(`${expenses.length} expenses saved, ${expenses.reduce((a, e) => a + e.amount, 0)} rupees in total`);
  if (reminders.length) {
    const r = reminders[0];
    const when = r.due ? ` for ${new Date(r.due).toDateString()}` : '';
    bits.push(`reminder set${when}${reminders.length > 1 ? `, plus ${reminders.length - 1} more` : ''}`);
  }
  if (!bits.length) return '';
  // The note is lowercased to read well mid-sentence, so capitalise the first word of the sentence.
  const text = bits.join(' and ');
  return `Done. ${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export async function processUtterance(text, ctx) {
  const snapshot = buildSnapshot(await db.all('expenses'), await db.all('reminders'), ctx);
  const llm = getLlm();

  const t0 = Date.now(); // what the user actually waits for, failed AI attempts included
  let parsed;
  let brain = { mode: 'offline', provider: null, label: 'Offline parser', model: null };
  let latencyMs = 0;
  let llmWaitedMs = 0; // time lost to an AI call that failed
  let llmError = null;

  if (llm) {
    try {
      const r = await extractIntent(text, ctx, snapshot, llm);
      parsed = r.parsed;
      rememberModel(r.provider, r.model);
      latencyMs = r.latencyMs;
      brain = { mode: 'llm', provider: r.provider, label: PROVIDER_LABELS[r.provider], model: r.model };
    } catch (err) {
      llmWaitedMs = Date.now() - t0;
      llmError = err.message;
      console.error(`LLM failed after ${llmWaitedMs} ms, using offline parser: ${llmError}`);
    }
  }
  if (!parsed) {
    parsed = offlineParse(text, ctx);
    latencyMs = Date.now() - t0; // total, not just the parser's own few milliseconds
  }

  const created = { expenses: [], reminders: [] };
  for (const e of parsed.expenses) created.expenses.push(await db.insert('expenses', e));
  for (const r of parsed.reminders) created.reminders.push(await db.insert('reminders', { ...r, done: false, notified: false }));

  const acted = created.expenses.length + created.reminders.length > 0;
  const fallbackReply = acted ? describe(created) : "Sorry, I didn't catch an expense or a reminder. Try saying an amount, or the word remind.";

  return {
    brain,
    latencyMs,
    llmWaitedMs,
    llmError,
    understood: parsed.understood || '',
    language: parsed.language || '',
    parsed,
    created,
    acted,
    reply: parsed.reply || fallbackReply,
  };
}
