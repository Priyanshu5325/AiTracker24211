import { ACTION_SCHEMA } from '../schema.js';
import { ProviderError, errorDetail } from './errors.js';

// Claude, using forced tool use so the output is always structured.
export async function callAnthropic({ apiKey, model, system, user, signal }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model,
      max_tokens: 800,
      temperature: 0.1,
      system,
      messages: [{ role: 'user', content: user }],
      tools: [{ name: 'record_actions', description: 'Record the expenses, reminders and spoken reply for this utterance.', input_schema: ACTION_SCHEMA }],
      tool_choice: { type: 'tool', name: 'record_actions' },
    }),
  });
  if (!res.ok) throw new ProviderError('Claude', res.status, await errorDetail(res));
  const data = await res.json();
  const block = (data.content || []).find((b) => b.type === 'tool_use');
  if (!block) throw new Error('Claude returned no structured output');
  return block.input;
}
