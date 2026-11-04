import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { clearLlm, defaultModel, publicStatus, PROVIDERS, setLlm } from '../services/llm/settings.js';
import { extractIntent } from '../services/llm/index.js';

const router = Router();

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const localOnly = (req, res, next) =>
  LOOPBACK.has(req.socket.remoteAddress) ? next() : next(new HttpError(403, 'LLM settings can only be changed from the same machine.'));

// Which brain is active (never includes the key)
router.get('/llm', (req, res) => res.json(publicStatus()));

// Connect an LLM from the UI. The key is tested first, then held in memory only.
router.post('/llm', localOnly, asyncHandler(async (req, res) => {
  const { provider, apiKey, model } = req.body || {};
  if (!PROVIDERS.includes(provider)) throw new HttpError(400, `provider must be one of: ${PROVIDERS.join(', ')}`);
  if (typeof apiKey !== 'string' || apiKey.trim().length < 8) throw new HttpError(400, 'Paste a valid API key.');
  const candidate = { provider, apiKey: apiKey.trim(), model: (model || '').trim() || defaultModel(provider) };
  const ctx = { now: new Date().toISOString(), tzOffset: 0 };
  let warning = null;
  try {
    const r = await extractIntent('Spent 10 rupees on tea', ctx, {}, candidate);
    candidate.model = r.model; // use whichever model actually worked
  } catch (err) {
    if (!err.transient) throw new HttpError(400, `Could not connect: ${err.name === 'TimeoutError' ? 'timed out' : err.message}`);
    // The provider is busy, not rejecting the key. Save it and retry on each sentence.
    warning = `${err.message}. Saved anyway; the app will retry on every sentence.`;
  }
  setLlm(candidate);
  res.json({ ...publicStatus(), warning });
}));

router.delete('/llm', localOnly, (req, res) => {
  clearLlm();
  res.json(publicStatus());
});

export default router;
