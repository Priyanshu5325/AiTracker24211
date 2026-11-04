import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { mailStatus, sendMail } from '../services/mail/mailer.js';
import { getPrefs, savePrefs } from '../services/mail/prefs.js';
import { buildWeekly } from '../services/mail/scheduler.js';
import { renderTestEmail } from '../services/mail/templates.js';

const router = Router();
let lastSend = 0;

const status = async () => ({ mail: mailStatus(), prefs: await getPrefs() });

// Sending is user-triggered and slow, so a short cooldown stops double clicks from sending twice.
async function deliver(build) {
  const prefs = await getPrefs();
  if (!prefs.email) throw new HttpError(400, 'Save your email address first.');
  if (Date.now() - lastSend < 3000) throw new HttpError(429, 'Please wait a moment before sending another email.');
  lastSend = Date.now();
  try {
    const result = await sendMail({ to: prefs.email, ...(await build(prefs)) });
    return { ok: true, to: prefs.email, mode: result.mode };
  } catch (err) {
    lastSend = 0;
    throw new HttpError(424, err.message); // 4xx so the message reaches the screen
  }
}

router.get('/status', asyncHandler(async (req, res) => res.json(await status())));

router.put('/settings', asyncHandler(async (req, res) => {
  await savePrefs(req.body || {});
  res.json(await status());
}));

router.post('/test', asyncHandler(async (req, res) => res.json(await deliver(() => renderTestEmail(mailStatus())))));

// Send this week's summary right now. It does not use up the automatic weekly send.
router.post('/weekly/send', asyncHandler(async (req, res) => res.json(await deliver((prefs) => buildWeekly(prefs)))));

// The same HTML that would be emailed, for a quick look in the browser.
router.get('/weekly/preview', asyncHandler(async (req, res) => {
  res.type('html').send((await buildWeekly(await getPrefs())).html);
}));

export default router;
