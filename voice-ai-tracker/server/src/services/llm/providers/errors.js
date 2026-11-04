export class ProviderError extends Error {
  constructor(provider, status, detail = '') {
    const friendly =
      status === 401 || status === 403 ? 'the API key was rejected'
      : status === 404 ? 'the model name was not found (check the model setting)'
      : status === 429 ? 'rate limit or free quota reached, try again shortly'
      : status >= 500 ? 'the service is overloaded or down right now (temporary, your key is probably fine)'
      : status === 400 ? `the request was rejected${detail ? `: ${detail}` : ''}`
      : `HTTP ${status}`;
    super(`${provider}: ${friendly}`);
    this.status = status;
    this.transient = status >= 500 || status === 429;
  }
}

export async function errorDetail(res) {
  try {
    const j = await res.json();
    return String(j?.error?.message || j?.error || '').slice(0, 160);
  } catch {
    return '';
  }
}

export function parseJsonLoose(text) {
  const cleaned = String(text).replace(/```json|```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('Model did not return valid JSON');
  }
}
