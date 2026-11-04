import { CATEGORY_NAMES } from '../../utils/categories.js';

// JSON schema for structured output (used as the Claude tool input schema).
export const ACTION_SCHEMA = {
  type: 'object',
  properties: {
    understood: { type: 'string', description: 'One short English sentence: what the user said or wants.' },
    language: { type: 'string', description: 'Language the user spoke: English, Hindi, Hinglish, ...' },
    expenses: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          amount: { type: 'number', description: 'Amount in INR' },
          category: { type: 'string', enum: CATEGORY_NAMES },
          note: { type: 'string', description: 'Short English description, e.g. "Lunch"' },
        },
        required: ['amount', 'category', 'note'],
      },
    },
    reminders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'Short imperative English task' },
          due: { type: ['string', 'null'], description: 'ISO 8601 with UTC offset, or null' },
        },
        required: ['task', 'due'],
      },
    },
    reply: { type: 'string', description: 'What the app says out loud. Max 2 short sentences.' },
  },
  required: ['understood', 'expenses', 'reminders', 'reply'],
};

// Never trust model output blindly.
export function sanitize(j) {
  const o = j && typeof j === 'object' ? j : {};
  const expenses = (Array.isArray(o.expenses) ? o.expenses : [])
    .map((e) => ({
      amount: Number(e?.amount),
      category: CATEGORY_NAMES.includes(e?.category) ? e.category : 'Other',
      note: String(e?.note || 'Expense').slice(0, 120),
    }))
    .filter((e) => Number.isFinite(e.amount) && e.amount > 0 && e.amount < 10_000_000);
  const reminders = (Array.isArray(o.reminders) ? o.reminders : [])
    .map((r) => ({
      task: String(r?.task || '').slice(0, 200),
      due: r?.due && !Number.isNaN(Date.parse(r.due)) ? new Date(r.due).toISOString() : null,
    }))
    .filter((r) => r.task);
  return {
    expenses,
    reminders,
    reply: typeof o.reply === 'string' ? o.reply.slice(0, 400) : '',
    understood: typeof o.understood === 'string' ? o.understood.slice(0, 300) : '',
    language: typeof o.language === 'string' ? o.language.slice(0, 40) : '',
  };
}
