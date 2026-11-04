import { ProviderError, errorDetail, parseJsonLoose } from './errors.js';

// Gemini (has a free tier). JSON mode via responseMimeType.
// Gemini 3 models "think" before answering by default, which can take 10+ seconds. Pulling an amount
// out of one sentence needs no deep thinking, so ask for the minimum. If a model rejects that setting,
// the request is repeated without it.
const thinkingFor = (model) => (/gemini-3|flash-latest/.test(model) ? { thinkingLevel: 'minimal' } : null);

export async function callGemini({ apiKey, model, system, user, signal }) {
  const send = (thinking) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1, ...(thinking ? { thinkingConfig: thinking } : {}) },
    }),
  });

  const thinking = thinkingFor(model);
  let res = await send(thinking);
  if (res.status === 400 && thinking && /think/i.test(await errorDetail(res.clone()))) res = await send(null);
  if (!res.ok) throw new ProviderError('Gemini', res.status, await errorDetail(res));
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
  if (!text) throw new Error('Gemini returned an empty response');
  return parseJsonLoose(text);
}

// Ask Google which models this key can actually use (model names get retired often).
export async function listGeminiModels({ apiKey, signal }) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    signal,
    headers: { 'x-goog-api-key': apiKey },
  });
  if (!res.ok) throw new ProviderError('Gemini', res.status, await errorDetail(res));
  const data = await res.json();
  return (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name).replace(/^models\//, ''));
}

// Newest stable "flash" text models first. Skips image, audio, live, TTS and experimental variants.
export function pickGeminiModels(names) {
  const version = (n) => Number((n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]);
  return names
    .filter((n) => /^gemini-\d/.test(n) && /flash/.test(n) && !/image|audio|tts|live|native|robotics|computer|exp|thinking|embedding|vision/.test(n))
    .sort((a, b) =>
      version(b) - version(a)
      || (/lite/.test(a) - /lite/.test(b))        // full flash before lite
      || (/preview/.test(a) - /preview/.test(b))  // stable before preview
      || a.localeCompare(b))
    .slice(0, 4);
}