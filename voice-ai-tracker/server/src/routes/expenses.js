import { Router } from 'express';
import { db } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { CATEGORY_NAMES, guessCategory } from '../utils/categories.js';

const router = Router();
const newestFirst = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

router.get('/', asyncHandler(async (req, res) => {
  res.json((await db.all('expenses')).sort(newestFirst));
}));

router.get('/summary', asyncHandler(async (req, res) => {
  const rows = await db.all('expenses');
  const byCategory = {};
  for (const r of rows) byCategory[r.category] = (byCategory[r.category] || 0) + r.amount;
  res.json({ total: rows.reduce((a, r) => a + r.amount, 0), count: rows.length, byCategory });
}));

router.get('/export.csv', asyncHandler(async (req, res) => {
  const rows = (await db.all('expenses')).sort(newestFirst);
  const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [['Date', 'Note', 'Category', 'Amount'], ...rows.map((r) => [r.createdAt, r.note, r.category, r.amount])]
    .map((r) => r.map(cell).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="expenses.csv"');
  res.send(csv);
}));

router.post('/', asyncHandler(async (req, res) => {
  const { amount, note = 'Expense', category } = req.body || {};
  if (!(Number(amount) > 0)) throw new HttpError(400, '"amount" must be a positive number.');
  const cat = CATEGORY_NAMES.includes(category) ? category : guessCategory(note);
  res.status(201).json(await db.insert('expenses', { amount: Number(amount), note: String(note).slice(0, 120), category: cat }));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  if (!(await db.remove('expenses', req.params.id))) throw new HttpError(404, 'Expense not found.');
  res.status(204).end();
}));

// Clears ALL expenses and reminders
router.delete('/', asyncHandler(async (req, res) => {
  await db.clear();
  res.status(204).end();
}));

export default router;
