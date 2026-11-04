import { Router } from 'express';
import { db } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const rows = await db.all('reminders');
  rows.sort((a, b) => (a.done - b.done) || ((a.due ? +new Date(a.due) : Infinity) - (b.due ? +new Date(b.due) : Infinity)));
  res.json(rows);
}));

// Reminders that are due and have not been announced yet
router.get('/due', asyncHandler(async (req, res) => {
  const now = Date.now();
  res.json((await db.all('reminders')).filter((r) => r.due && !r.done && !r.notified && +new Date(r.due) <= now));
}));

router.post('/', asyncHandler(async (req, res) => {
  const { task, due = null } = req.body || {};
  if (!task || typeof task !== 'string') throw new HttpError(400, '"task" is required.');
  if (due && Number.isNaN(Date.parse(due))) throw new HttpError(400, '"due" must be an ISO date.');
  res.status(201).json(await db.insert('reminders', { task: task.slice(0, 200), due: due ? new Date(due).toISOString() : null, done: false, notified: false }));
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const patch = {};
  for (const k of ['done', 'notified']) if (typeof req.body?.[k] === 'boolean') patch[k] = req.body[k];
  if (typeof req.body?.task === 'string') patch.task = req.body.task.slice(0, 200);
  const row = await db.update('reminders', req.params.id, patch);
  if (!row) throw new HttpError(404, 'Reminder not found.');
  res.json(row);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  if (!(await db.remove('reminders', req.params.id))) throw new HttpError(404, 'Reminder not found.');
  res.status(204).end();
}));

export default router;
