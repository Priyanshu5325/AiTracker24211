import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_FILE = path.join(os.tmpdir(), `vat-llm-test-${Date.now()}.json`);
process.env.LLM_RETRY_DELAY_MS = '10';
process.env.ANTHROPIC_API_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.OPENAI_API_KEY = '';

const { createApp } = await import('../src/app.js');
const { setLlm, clearLlm } = await import('../src/services/llm/settings.js');
const { buildSnapshot } = await import('../src/services/snapshot.js');
const { sanitize } = await import('../src/services/llm/schema.js');

// Model output we pretend the provider returned (Hinglish, number words, two actions)
const MODEL_OUTPUT = {
  understood: 'Spent 80 at the canteen; reminder for the assignment tomorrow 8am',
  language: 'Hinglish',
  expenses: [{ amount: 80, category: 'Food', note: 'Canteen' }],
  reminders: [{ task: 'Submit assignment', due: '2026-11-05T08:00:00+05:30' }],
  reply: 'ठीक है, 80 रुपये दर्ज किए।',
};

const realFetch = globalThis.fetch;
let calls = [];
let providerResponse;

// Intercept ONLY calls to AI providers; local server calls pass through.
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('http://localhost')) return realFetch(url, opts);
  calls.push({ url: u, opts, body: opts.body ? JSON.parse(opts.body) : null });
  return providerResponse(u);
};
const ok = (json) => new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
const fail = (status, message = 'nope') => new Response(JSON.stringify({ error: { message } }), { status });

let server, base;
before(() => { server = createApp().listen(0); base = `http://localhost:${server.address().port}/api`; });
after(() => server.close());
beforeEach(() => { calls = []; clearLlm(); });

const say = async (text, extra = {}) => {
  const r = await fetch(`${base}/voice/process`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, now: '2026-11-04T04:30:00.000Z', tzOffset: -330, ...extra }) });
  return r.json();
};

test('Claude: forced tool use, structured result, data saved', async () => {
  setLlm({ provider: 'anthropic', apiKey: 'sk-ant-test-key', model: 'claude-haiku-5-5' });
  providerResponse = () => ok({ content: [{ type: 'tool_use', name: 'record_actions', input: MODEL_OUTPUT }] });
  const body = await say('aaj canteen mein 80 rupaye lage aur kal subah 8 baje assignment yaad dilana');

  assert.equal(body.brain.mode, 'llm');
  assert.equal(body.brain.label, 'Claude');
  assert.equal(body.language, 'Hinglish');
  assert.equal(body.created.expenses[0].amount, 80);
  assert.equal(body.created.reminders[0].due, '2026-11-05T02:30:00.000Z'); // 08:00 IST
  assert.equal(body.reply, MODEL_OUTPUT.reply);

  const c = calls[0];
  assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(c.opts.headers['x-api-key'], 'sk-ant-test-key');
  assert.deepEqual(c.body.tool_choice, { type: 'tool', name: 'record_actions' });
  assert.match(c.body.system, /Thursday|Wednesday/); // knows today's weekday
  assert.match(c.body.system, /\+05:30/);            // knows the user's UTC offset
});

test('Gemini: JSON mode request and response parsing', async () => {
  setLlm({ provider: 'gemini', apiKey: 'gem-test-key', model: 'gemini-flash-latest' });
  providerResponse = () => ok({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(MODEL_OUTPUT) + '\n```' }] } }] });
  const body = await say('spent eighty at canteen');
  assert.equal(body.brain.label, 'Gemini');
  assert.equal(body.created.expenses.length, 1);
  assert.equal(calls[0].opts.headers['x-goog-api-key'], 'gem-test-key');
  assert.equal(calls[0].body.generationConfig.responseMimeType, 'application/json');
});

test('OpenAI: JSON mode request and response parsing', async () => {
  setLlm({ provider: 'openai', apiKey: 'sk-openai-test', model: 'gpt-4o-mini' });
  providerResponse = () => ok({ choices: [{ message: { content: JSON.stringify(MODEL_OUTPUT) } }] });
  const body = await say('spent eighty at canteen');
  assert.equal(body.brain.label, 'OpenAI');
  assert.equal(calls[0].opts.headers.authorization, 'Bearer sk-openai-test');
  assert.deepEqual(calls[0].body.response_format, { type: 'json_object' });
});

test('Questions are answered from a data snapshot (nothing saved)', async () => {
  setLlm({ provider: 'anthropic', apiKey: 'sk-ant-test-key', model: 'm' });
  providerResponse = () => ok({ content: [{ type: 'tool_use', input: { understood: 'Asks total spend', expenses: [], reminders: [], reply: 'You have spent 80 rupees today.' } }] });
  const before = (await (await fetch(`${base}/expenses`)).json()).length;
  const body = await say('how much have I spent today?');
  assert.equal(body.acted, false);
  assert.equal(body.reply, 'You have spent 80 rupees today.');
  assert.equal((await (await fetch(`${base}/expenses`)).json()).length, before);
  assert.match(calls[0].body.messages[0].content, /spentToday/);
});

test('LLM failure falls back to offline parser and says why', async () => {
  setLlm({ provider: 'anthropic', apiKey: 'bad-key-12345', model: 'm' });
  providerResponse = () => fail(401, 'invalid x-api-key');
  const body = await say('Paid 40 rupees for auto');
  assert.equal(body.brain.mode, 'offline');
  assert.match(body.llmError, /key was rejected/);
  assert.equal(body.created.expenses[0].amount, 40); // still works
});

test('Settings: key is tested, then stored in memory and never echoed', async () => {
  providerResponse = () => fail(401);
  let r = await fetch(`${base}/settings/llm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'gemini', apiKey: 'wrong-key-123456' }) });
  assert.equal(r.status, 400);
  assert.equal((await (await fetch(`${base}/settings/llm`)).json()).connected, false);

  providerResponse = () => ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(MODEL_OUTPUT) }] } }] });
  r = await fetch(`${base}/settings/llm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'gemini', apiKey: 'good-key-123456' }) });
  const status = await r.json();
  assert.equal(r.status, 200);
  assert.equal(status.connected, true);
  assert.equal(status.provider, 'gemini');
  assert.ok(!JSON.stringify(status).includes('good-key'));

  r = await fetch(`${base}/settings/llm`, { method: 'DELETE' });
  assert.equal((await r.json()).connected, false);
});

test('sanitize drops junk from model output', () => {
  const s = sanitize({ expenses: [{ amount: -5 }, { amount: '120', category: 'Nonsense', note: 'x' }, null], reminders: [{ task: 'T', due: 'garbage' }, { task: '' }], reply: 42 });
  assert.equal(s.expenses.length, 1);
  assert.equal(s.expenses[0].category, 'Other');
  assert.equal(s.reminders[0].due, null);
  assert.equal(s.reminders.length, 1);
  assert.equal(s.reply, '');
});

test('snapshot totals respect the user timezone', () => {
  // 23:30 UTC on 3 Nov is 05:00 on 4 Nov in IST, so it counts as today
  const exp = [{ amount: 100, category: 'Food', note: 'a', createdAt: '2026-11-03T23:30:00.000Z' }, { amount: 50, category: 'Food', note: 'b', createdAt: '2026-10-20T10:00:00.000Z' }];
  const snap = buildSnapshot(exp, [], { now: '2026-11-04T04:30:00.000Z', tzOffset: -330 });
  assert.equal(snap.spentToday, 100);
  assert.equal(snap.spentThisMonth, 100);
  assert.equal(snap.spentAllTime, 150);
});

test('503 on the main model: retries, then falls back to another Gemini model', async () => {
  setLlm({ provider: 'gemini', apiKey: 'gem-test-key', model: 'gemini-flash-latest' });
  providerResponse = (url) => (url.includes('gemini-2.5-flash:') ? ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(MODEL_OUTPUT) }] } }] }) : fail(503, 'overloaded'));
  const body = await say('spent eighty at canteen');
  assert.equal(body.brain.mode, 'llm');
  assert.equal(body.brain.model, 'gemini-2.5-flash');
  assert.equal(calls.filter((c) => c.url.includes('gemini-flash-latest')).length, 2); // retried once
});

test('503 everywhere: falls back to offline parser with a clear reason', async () => {
  setLlm({ provider: 'gemini', apiKey: 'gem-test-key', model: 'gemini-flash-latest' });
  providerResponse = () => fail(503, 'overloaded');
  const body = await say('Paid 40 rupees for auto');
  assert.equal(body.brain.mode, 'offline');
  assert.match(body.llmError, /overloaded or down/);
  assert.equal(body.created.expenses[0].amount, 40);
});

test('Connect while the provider is busy: key is saved with a warning, not rejected', async () => {
  providerResponse = () => fail(503, 'overloaded');
  const r = await fetch(`${base}/settings/llm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'gemini', apiKey: 'good-key-123456' }) });
  const status = await r.json();
  assert.equal(r.status, 200);
  assert.equal(status.connected, true);
  assert.match(status.warning, /Saved anyway/);
});

test('All hard-coded Gemini names are 404: discovers a working model from the key', async () => {
  setLlm({ provider: 'gemini', apiKey: 'AQ.Ab-new-style-key', model: 'gemini-flash-latest' });
  const good = () => ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(MODEL_OUTPUT) }] } }] }); // fresh Response per call
  providerResponse = (url) => {
    if (url.includes('/v1beta/models?')) {
      return ok({ models: [
        { name: 'models/gemini-3-flash-preview', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3-flash-image', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3-flash-lite', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/text-embedding-9', supportedGenerationMethods: ['embedContent'] },
      ] });
    }
    return url.includes('gemini-3-flash:') ? good() : fail(404, 'model not found');
  };
  const body = await say('spent eighty at canteen');
  assert.equal(body.brain.mode, 'llm');
  assert.equal(body.brain.model, 'gemini-3-flash'); // stable, non-image, non-lite is picked first
  assert.equal(calls[0].opts.headers['x-goog-api-key'], 'AQ.Ab-new-style-key');
  // the working model is remembered: next sentence goes straight to it
  calls.length = 0;
  await say('paid 20 for tea');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /gemini-3-flash:generateContent/);
});

test('Gemini 404 and nothing usable: clear error', async () => {
  setLlm({ provider: 'gemini', apiKey: 'AQ.Ab-new-style-key', model: 'gemini-flash-latest' });
  providerResponse = (url) => (url.includes('/v1beta/models?') ? ok({ models: [] }) : fail(404));
  const body = await say('paid 20 for tea');
  assert.equal(body.brain.mode, 'offline');
  assert.match(body.llmError, /no usable Flash model/);
});
