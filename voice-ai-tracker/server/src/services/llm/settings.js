// Which LLM is active. Comes from .env at startup, and can be changed at runtime
// from the UI (held in memory only, never written to disk).
const DEFAULT_MODELS = {
  anthropic: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
  gemini: process.env.GEMINI_MODEL || 'gemini-flash-latest',
  openai: process.env.OPENAI_MODEL || 'gpt-4o-mini',
};

export const PROVIDER_LABELS = { anthropic: 'Claude', gemini: 'Gemini', openai: 'OpenAI' };
export const PROVIDERS = Object.keys(DEFAULT_MODELS);

function fromEnv() {
  const keys = {
    anthropic: process.env.ANTHROPIC_API_KEY,
    gemini: process.env.GEMINI_API_KEY,
    openai: process.env.OPENAI_API_KEY,
  };
  const pref = process.env.LLM_PROVIDER;
  const provider = pref && keys[pref] ? pref : PROVIDERS.find((p) => keys[p]);
  return provider ? { provider, apiKey: keys[provider], model: DEFAULT_MODELS[provider], source: 'env' } : null;
}

let current = fromEnv();

export const getLlm = () => current;
export const defaultModel = (provider) => DEFAULT_MODELS[provider];
export const setLlm = (s) => { current = { ...s, source: 'ui' }; };
export const clearLlm = () => { current = null; };

// Safe to send to the browser: never includes the key.
export function publicStatus() {
  if (!current) return { connected: false, provider: null, model: null, source: null };
  return { connected: true, provider: current.provider, label: PROVIDER_LABELS[current.provider], model: current.model, source: current.source };
}

// Remember a model that worked so the next call skips the failed names.
export const rememberModel = (provider, model) => { if (current && current.provider === provider) current.model = model; };
