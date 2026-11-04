import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { processUtterance } from '../services/intentService.js';

const router = Router();

// POST /api/voice/process  { text, now?, tzOffset? }
router.post('/process', asyncHandler(async (req, res) => {
  const { text, now, tzOffset } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) throw new HttpError(400, 'Field "text" is required.');
  if (text.length > 1000) throw new HttpError(400, 'Text is too long (max 1000 characters).');
  const ctx = {
    now: now && !Number.isNaN(Date.parse(now)) ? now : new Date().toISOString(),
    tzOffset: Number.isFinite(Number(tzOffset)) ? Number(tzOffset) : 0,
  };
  res.json(await processUtterance(text.trim(), ctx));
}));

export default router;
