// Time-budget and fallback behaviour. These tests talk to the services directly (no HTTP server),
// with the AI providers faked, so they run in milliseconds even for "slow network" cases.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_FILE = path.join(os.tmpdir(), `vat-resilience-${Date.now()}.json`);
process.env.LLM_RETRY_DELAY_MS = '5';
process.env.LLM_TIMEOUT_MS = '300';   // per attempt
process.env.LLM_BUDGET_MS = '1500';   // total
process.env.ANTHROPIC_API_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.OPENAI_API_KEY = '';

const { extractIntent } = await import('../src/services/llm/index.js');
const { processUtterance } = await import('../src/services/intentService.js');
const { setLlm, clearLlm } = await import('../src/services/llm/settings.js');
const { offlineParse } = await import('../src/services/offlineParser.js');
const { wordsToDigits } = await import('../src/utils/numberWords.js');

const ctx = { now: '2026-11-04T04:30:00.000Z', tzOffset: -330 };
const realFetch = globalThis.fetch;
let calls;
let provider;

// A request that never answers until it is aborted: what a dropped/blocked connection looks like.
// (The keep-alive timer stands in for the open socket a real request would hold.)
const hang = (_url, opts) => new Promise((_, reject) => {
  const keepAlive = setInterval(() => {}, 50);
  opts.signal.addEventListener('abort', () => { clearInterval(keepAlive); reject(opts.signal.reason); });
});
globalThis.fetch = async (url, opts) => { calls.push(String(url)); return provider(String(url), opts); };
const ok = (json) => new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
const fail = (status) => new Response(JSON.stringify({ error: { message: 'x' } }), { status });

beforeEach(() => { calls = []; clearLlm(); });

test('timeout: one attempt only, no retry, no other model (Gemini)', async () => {
  setLlm({ provider: 'gemini', apiKey: 'k-123456789', model: 'gemini-flash-latest' });
  provider = hang;
  const t0 = Date.now();
  await assert.rejects(() => extractIntent('paid 40 for auto', ctx, {}), (e) => e.timedOut && e.transient && /gave no answer/.test(e.message));
  assert.equal(calls.length, 1, 'a timeout must not trigger retries or fallback models');
  assert.ok(Date.now() - t0 < 1000, 'bounded by the per-attempt cap, not 2 x 10 s (or 4 x 10 s for Gemini)');
});

test('total budget caps repeated 503s', async () => {
  setLlm({ provider: 'gemini', apiKey: 'k-123456789', model: 'gemini-flash-latest' });
  provider = async () => { await new Promise((r) => setTimeout(r, 400)); return fail(503); };
  const t0 = Date.now();
  await assert.rejects(() => extractIntent('x', ctx, {}), /overloaded or down/);
  assert.ok(Date.now() - t0 < 2200, 'all attempts together stay near the total budget');
});

test('503 still retries, then falls back to another Gemini model', async () => {
  setLlm({ provider: 'gemini', apiKey: 'k-123456789', model: 'gemini-flash-latest' });
  const good = { candidates: [{ content: { parts: [{ text: JSON.stringify({ expenses: [{ amount: 40, category: 'Travel', note: 'Auto' }], reminders: [], reply: 'ok' }) }] } }] };
  provider = (url) => (url.includes('gemini-2.5-flash:') ? ok(good) : fail(503));
  const r = await extractIntent('x', ctx, {});
  assert.equal(r.model, 'gemini-2.5-flash');
  assert.equal(calls.filter((u) => u.includes('gemini-flash-latest')).length, 2);
});

test('network error: retried once, other models skipped, cause shown', async () => {
  setLlm({ provider: 'gemini', apiKey: 'k-123456789', model: 'gemini-flash-latest' });
  provider = () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); };
  await assert.rejects(() => extractIntent('x', ctx, {}), /could not reach the API \(ENOTFOUND\)/);
  assert.equal(calls.length, 2);
});

test('slow AI: the reported latency includes the time spent waiting, and the reason is honest', async () => {
  setLlm({ provider: 'anthropic', apiKey: 'k-123456789', model: 'claude-haiku-5-5' });
  provider = hang;
  const r = await processUtterance('Paid 40 rupees for auto', ctx);
  assert.equal(r.brain.mode, 'offline');
  assert.ok(r.llmWaitedMs >= 250, `waited ${r.llmWaitedMs} ms`);
  assert.ok(r.latencyMs >= r.llmWaitedMs, 'latency must not hide the failed AI call');
  assert.match(r.llmError, /gave no answer/);
  assert.equal(r.created.expenses[0].amount, 40);
  assert.equal(r.reply, 'Done. Auto for 40 rupees saved.'); // capitalised after "Done."
});

test('reply keeps lowercase for later parts of the sentence', async () => {
  const r = await processUtterance('Spent 250 rupees on lunch and remind me to submit the form on Friday', ctx);
  assert.match(r.reply, /^Done\. Lunch for 250 rupees saved and reminder set for /);
});

test('offline parser reads number words', () => {
  const amt = (t) => offlineParse(t, ctx).expenses.map((e) => e.amount);
  assert.deepEqual(amt('spent forty rupees on auto'), [40]);
  assert.deepEqual(amt('paid two fifty for lunch'), [250]);
  assert.deepEqual(amt('spent one hundred and twenty on books'), [120]);
  assert.deepEqual(amt('canteen mein do sau rupaye lage'), [200]);
  assert.deepEqual(amt('paid 40 rupees for auto'), [40]);
  // lone small numbers are not amounts
  assert.deepEqual(amt('bought one coffee for fifty rupees'), [50]);
  // reminder wording untouched
  assert.equal(offlineParse('remind me to call twenty people tomorrow', ctx).reminders[0].task, 'Call twenty people');
});

test('wordsToDigits', () => {
  assert.equal(wordsToDigits('twenty-five'), '25');
  assert.equal(wordsToDigits('two fifty five'), '255');
  assert.equal(wordsToDigits('three thousand'), '3000');
  assert.equal(wordsToDigits('one'), 'one');
  assert.equal(wordsToDigits('ek hazaar'), '1000');
});
